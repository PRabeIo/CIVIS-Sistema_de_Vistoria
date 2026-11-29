import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarQueryClient } from "../../services/consultas";
import { STATUS, ToastProvider } from "../../ui";
import HomeCliente from "./HomeCliente";

afterEach(() => vi.unstubAllGlobals());

const imovel = (idimovel: number, numero: string, extra: object) => ({
  idimovel,
  descricao: "Apto",
  bloco: "A",
  numero,
  nomeempreendimento: idimovel === 3 ? "Vila Verde" : "Residencial Sol",
  ...extra,
});

const IMOVEIS = [
  imovel(1, "101", { idvistoria_atual: 10, status_vistoria: STATUS.aguardandoAgendamento, tipo_vistoria: "entrega" }),
  imovel(2, "102", { idvistoria_atual: 11, status_vistoria: STATUS.aguardandoValidacao, tipo_vistoria: "entrega" }),
  imovel(3, "301", {
    idvistoria_atual: 12,
    status_vistoria: STATUS.finalizada,
    tipo_vistoria: "periodica",
    datahorafim: "2026-11-20T15:00:00Z",
    relatorio_url: "/vistorias/12/relatorio",
  }),
];
const VISTORIAS = [
  { idvistoria: 12, idimovel: 3, status: STATUS.finalizada, tipo: "periodica" },
  { idvistoria: 5, idimovel: 3, status: STATUS.finalizada, tipo: "entrega", datahorafim: "2025-01-10T12:00:00Z" },
];

function montar(imoveis: object[] = IMOVEIS, vistorias: object[] = VISTORIAS) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.includes("/imoveis/me") ? imoveis : vistorias),
    })),
  );
  return render(
    <ToastProvider>
      <QueryClientProvider client={criarQueryClient()}>
        <MemoryRouter>
          <HomeCliente />
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
}

const card = (titulo: string) => screen.getByRole("heading", { name: titulo }).closest("article") as HTMLElement;

describe("U8: área do cliente", () => {
  it("cada card mostra o próximo passo conforme o status", async () => {
    montar();
    expect(await screen.findByText("1 vistoria para agendar e 1 relatório para validar. Use o botão no card do imóvel.")).toBeInTheDocument();

    const agendar = within(card("Residencial Sol · Bloco A, nº 101")).getByRole("link", { name: "Agendar vistoria" });
    expect(agendar).toHaveAttribute("href", "/agendar-vistoria?vistoria=10");
    const validar = within(card("Residencial Sol · Bloco A, nº 102")).getByRole("link", { name: "Validar relatório" });
    expect(validar).toHaveAttribute("href", "/vistorias/11");
    const concluida = card("Vila Verde · Bloco A, nº 301");
    expect(within(concluida).getByRole("link", { name: "Ver relatório" }).getAttribute("href")).toMatch(/\/vistorias\/12\/relatorio$/);
    expect(within(concluida).getByRole("link", { name: "Ver detalhes" })).toHaveAttribute("href", "/vistorias/12");
  });

  it("histórico: vistorias anteriores do imóvel, sem repetir a atual", async () => {
    montar();
    const concluida = await screen.findByRole("heading", { name: "Vila Verde · Bloco A, nº 301" });
    const historico = within(concluida.closest("article") as HTMLElement);
    expect(await historico.findByText("1 vistoria anterior")).toBeInTheDocument();
    expect(historico.getByRole("link", { name: /Entrega das chaves/ })).toHaveAttribute("href", "/vistorias/5");
    expect(within(card("Residencial Sol · Bloco A, nº 101")).queryByText(/anterior/)).not.toBeInTheDocument();
  });

  it("busca filtra os cards (sem acento e sem maiúsculas)", async () => {
    montar();
    fireEvent.change(await screen.findByLabelText("Buscar imóvel"), { target: { value: "vila VERDE" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Buscar imóvel"), { target: { value: "nada" } });
    expect(screen.getByText("Nenhum imóvel encontrado para “nada”.")).toBeInTheDocument();
  });

  it("sem imóveis: boas-vindas e nenhuma paginação", async () => {
    montar([], []);
    expect(await screen.findByText("Seu cadastro está pronto")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "2" })).not.toBeInTheDocument();
  });
});
