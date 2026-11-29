import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarQueryClient } from "../../../../services/consultas";
import { ToastProvider } from "../../../../ui";
import CadastrarImovel from "./CadastrarImovel";

afterEach(() => vi.unstubAllGlobals());

const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });

function montar() {
  return render(
    <ToastProvider>
      <QueryClientProvider client={criarQueryClient()}>
        <MemoryRouter initialEntries={["/cadastrar-imovel?empreendimentoid=3"]}>
          <Routes>
            <Route path="/cadastrar-imovel" element={<CadastrarImovel />} />
            <Route path="/imoveis" element={<p>lista de imóveis</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
}

describe("U5: cadastrar imóvel", () => {
  it("exige cliente, descrição e número; envia com o empreendimento da URL", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(resposta([{ idcliente: 5, nome: "Ana", cpf: "52998224725" }]))
      .mockResolvedValueOnce(resposta({}, 201));
    vi.stubGlobal("fetch", fetch);
    montar();
    expect(await screen.findByRole("option", { name: "Ana - 529.982.247-25" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Criar Imóvel" }));
    expect(await screen.findByText("Selecione o cliente.")).toBeInTheDocument();
    expect(screen.getByText("Descrição é obrigatório.")).toBeInTheDocument();
    expect(screen.getByText("Número é obrigatório.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Apto 2 quartos" } });
    fireEvent.change(screen.getByLabelText("Número"), { target: { value: "101" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar Imóvel" }));

    expect(await screen.findByText("lista de imóveis")).toBeInTheDocument();
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      idcliente: 5,
      descricao: "Apto 2 quartos",
      bloco: "",
      numero: "101",
      idempreendimento: 3,
    });
  });
});
