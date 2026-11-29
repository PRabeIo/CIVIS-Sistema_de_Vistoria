import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarQueryClient } from "../../../../services/consultas";
import { ToastProvider } from "../../../../ui";
import CadastrarEmpreendimento from "./CadastrarEmpreendimento";

afterEach(() => vi.unstubAllGlobals());

const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const digitar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

function montar() {
  return render(
    <ToastProvider>
      <QueryClientProvider client={criarQueryClient()}>
        <MemoryRouter initialEntries={["/novo"]}>
          <Routes>
            <Route path="/novo" element={<CadastrarEmpreendimento />} />
            <Route path="/empreendimentos" element={<p>lista de empreendimentos</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
}

describe("U5: cadastrar empreendimento", () => {
  it("envio vazio mostra o erro em cada campo obrigatório", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Criar Empreendimento" }));
    expect(await screen.findByText("Nome é obrigatório.")).toBeInTheDocument();
    expect(screen.getByText("Selecione o estado.")).toBeInTheDocument();
    expect(screen.getByText("Selecione a cidade.")).toBeInTheDocument();
    expect(screen.getByText("Rua é obrigatório.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("CEP completo preenche estado, cidade e rua; envia como FormData", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(resposta({ logradouro: "Rua A", bairro: "Centro", localidade: "Vitória", uf: "ES" }))
      .mockResolvedValueOnce(resposta({}, 201));
    vi.stubGlobal("fetch", fetch);
    montar();

    digitar("Nome", "Residencial Sol");
    digitar("CEP (opcional)", "29010000");
    expect(screen.getByLabelText("CEP (opcional)")).toHaveValue("29010-000");
    await waitFor(() => expect(screen.getByLabelText("Cidade")).toHaveValue("Vitória"));
    expect(screen.getByLabelText("Estado")).toHaveValue("ES");
    expect(screen.getByLabelText("Rua")).toHaveValue("Rua A, Centro");

    fireEvent.click(screen.getByRole("button", { name: "Criar Empreendimento" }));
    expect(await screen.findByText("lista de empreendimentos")).toBeInTheDocument();
    const corpo = fetch.mock.calls[1][1].body;
    expect(Object.fromEntries(corpo.entries())).toEqual({
      nome: "Residencial Sol",
      estado: "ES",
      cidade: "Vitória",
      cep: "29010000",
      rua: "Rua A, Centro",
    });
  });

  it("trocar o estado à mão limpa a cidade", async () => {
    vi.stubGlobal("fetch", vi.fn());
    montar();
    digitar("Estado", "ES");
    digitar("Cidade", "Vitória");
    digitar("Estado", "SP");
    expect(screen.getByLabelText("Cidade")).toHaveValue("");
  });
});
