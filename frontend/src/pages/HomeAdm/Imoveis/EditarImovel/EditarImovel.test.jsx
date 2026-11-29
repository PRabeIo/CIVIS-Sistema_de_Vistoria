import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../../../ui";
import EditarImovel from "./EditarImovel";

vi.mock("./VistoriasDoImovel", () => ({ default: () => <p>vistorias do imóvel</p> }));
afterEach(() => vi.unstubAllGlobals());

const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const imovel = { idimovel: 9, idempreendimento: 3, nomeempreendimento: "Residencial", nomecliente: "Ana", descricao: "Apto", bloco: "A", numero: "101" };

function montar() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/editar-imovel/9"]}>
        <Routes>
          <Route path="/editar-imovel/:id" element={<EditarImovel />} />
          <Route path="/imoveis" element={<p>lista de imóveis</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe("U5: editar imóvel", () => {
  it("carrega, exige descrição e número no campo e envia o PUT", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(resposta(imovel)).mockResolvedValueOnce(resposta({}));
    vi.stubGlobal("fetch", fetch);
    montar();
    expect(await screen.findByDisplayValue("Apto")).toBeInTheDocument();
    expect(screen.getByLabelText("Cliente")).toHaveValue("Ana");

    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: " " } });
    fireEvent.change(screen.getByLabelText("Número da unidade"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Atualizar Imóvel" }));
    expect(await screen.findByText("Descrição é obrigatório.")).toBeInTheDocument();
    expect(screen.getByText("Número é obrigatório.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Apto reformado" } });
    fireEvent.change(screen.getByLabelText("Número da unidade"), { target: { value: "102" } });
    fireEvent.click(screen.getByRole("button", { name: "Atualizar Imóvel" }));
    expect(await screen.findByText("lista de imóveis")).toBeInTheDocument();
    const [url, opcoes] = fetch.mock.calls[1];
    expect(url).toMatch(/\/imoveis\/9$/);
    expect(JSON.parse(opcoes.body)).toEqual({ descricao: "Apto reformado", bloco: "A", numero: "102" });
  });
});
