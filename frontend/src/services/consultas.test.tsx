import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../ui";
import { chaves, criarQueryClient, useAtualizarLista, useClientes } from "./consultas";

afterEach(() => vi.unstubAllGlobals());

function resposta(status: number, corpo: unknown) {
  return { ok: status < 400, status, json: async () => corpo };
}

function montar(ui: ReactNode) {
  const qc = criarQueryClient();
  qc.setDefaultOptions({ queries: { ...qc.getDefaultOptions().queries, retry: false } });
  return render(
    <ToastProvider>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </ToastProvider>,
  );
}

let atualizar: (chave: readonly string[]) => Promise<void> = async () => {};
function ListaClientes() {
  const { dados, isLoading } = useClientes();
  const atualizarLista = useAtualizarLista();
  atualizar = atualizarLista;
  if (isLoading) return <p>Carregando…</p>;
  return (
    <ul>
      {dados.map((c: { idcliente: number; nome: string }) => (
        <li key={c.idcliente}>{c.nome}</li>
      ))}
    </ul>
  );
}

describe("U4: listas com TanStack Query", () => {
  it("mostra carregando e depois a lista", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(200, [{ idcliente: 1, nome: "Ana" }])));
    montar(<ListaClientes />);
    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    expect(await screen.findByText("Ana")).toBeInTheDocument();
  });

  it("erro de carregamento vira toast com a mensagem da tela", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(500, { erro: { mensagem: "falhou" } })));
    montar(<ListaClientes />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os clientes.");
  });

  it("resposta que não é lista vira lista vazia", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(200, { inesperado: true })));
    montar(<ListaClientes />);
    await waitFor(() => expect(screen.queryByText("Carregando…")).not.toBeInTheDocument());
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("depois de excluir, atualizar a lista busca de novo", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(resposta(200, [{ idcliente: 1, nome: "Ana" }, { idcliente: 2, nome: "Bruno" }]))
      .mockResolvedValueOnce(resposta(200, [{ idcliente: 2, nome: "Bruno" }]));
    vi.stubGlobal("fetch", fetch);
    montar(<ListaClientes />);
    expect(await screen.findByText("Ana")).toBeInTheDocument();

    await act(() => atualizar(chaves.clientes));
    await waitFor(() => expect(screen.queryByText("Ana")).not.toBeInTheDocument());
    expect(screen.getByText("Bruno")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
