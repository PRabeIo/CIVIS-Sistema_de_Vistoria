import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarQueryClient } from "../../../services/consultas";
import { ToastProvider } from "../../../ui";
import HistoricoVistoriador from "./HistoricoVistoriador";

afterEach(() => vi.unstubAllGlobals());

const item = (id: number) => ({
  idvistoria: id,
  tipo: "entrega",
  datahorafim: "2026-11-20T15:00:00Z",
  nomecliente: "Ana",
  descricao: "Apto",
  bloco: "A",
  numero: String(100 + id),
  nomeempreendimento: "Residencial Sol",
  relatorio_url: id === 1 ? "/vistorias/1/relatorio" : null,
});

function montar(total: number, itens = [item(1), item(2)]) {
  const consultas: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = new URL(url, "http://x");
      consultas.push(u.searchParams);
      return { ok: true, status: 200, json: async () => ({ itens, total, pagina: Number(u.searchParams.get("pagina")), porPagina: 20 }) };
    }),
  );
  render(
    <ToastProvider>
      <QueryClientProvider client={criarQueryClient()}>
        <MemoryRouter>
          <HistoricoVistoriador />
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
  return consultas;
}

describe("U10: histórico do vistoriador", () => {
  it("lista as finalizadas com relatório e detalhe; pagina e busca no backend", async () => {
    const consultas = montar(45);
    expect(await screen.findByText("45 vistorias finalizadas")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Detalhes" })[0]).toHaveAttribute("href", "/vistorias/1");
    expect(screen.getAllByRole("link", { name: "Relatório" })).toHaveLength(1);
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    await waitFor(() => expect(consultas.at(-1)?.get("pagina")).toBe("2"));

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "Ana" } });
    await waitFor(() => expect(consultas.at(-1)?.get("busca")).toBe("Ana"));
    expect(consultas.at(-1)?.get("pagina")).toBe("1"); // buscar volta para a primeira página
  });

  it("sem vistorias finalizadas, explica", async () => {
    montar(0, []);
    expect(await screen.findByText("Você ainda não finalizou nenhuma vistoria.")).toBeInTheDocument();
  });
});
