import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarQueryClient } from "../../services/consultas";
import { STATUS, ToastProvider } from "../../ui";
import HomeVistoriador from "./HomeVistoriador";

afterEach(() => vi.unstubAllGlobals());

/** Data local daqui a `dias` dias, às `hora`h. */
const em = (dias: number, hora: number) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
};
const v = (idvistoria: number, status: string, dataagendada: string | null, extra: object = {}) => ({
  idvistoria,
  status,
  tipo: "entrega",
  dataagendada,
  idvistoriador: 1,
  nomeempreendimento: `Emp ${idvistoria}`,
  bloco: "A",
  numero: String(idvistoria),
  rua: "Rua das Flores",
  cidade: "Vitória",
  ...extra,
});

function montar() {
  const minhas = [
    v(1, STATUS.agendada, em(0, 15)),
    v(2, STATUS.agendada, em(0, 9)),
    v(3, STATUS.agendada, em(2, 10)),
    v(4, STATUS.agendada, em(-1, 10)),
    v(5, STATUS.emAndamento, em(0, 8)),
    v(6, STATUS.emRevisao, em(-3, 8)),
    v(7, STATUS.finalizada, em(-10, 8)),
  ];
  const disponiveis = [v(8, STATUS.agendada, em(0, 11), { idvistoriador: null })];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (url.includes("/disponiveis") ? disponiveis : minhas) })),
  );
  render(
    <ToastProvider>
      <QueryClientProvider client={criarQueryClient()}>
        <MemoryRouter>
          <HomeVistoriador />
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
}

const grupo = (nome: string) => within(screen.getByRole("region", { name: nome }));
const titulos = (nome: string) => grupo(nome).getAllByRole("listitem").map((li) => within(li).getByText(/^Emp \d/).textContent);

describe("U9: agenda do vistoriador", () => {
  it("separa em andamento, atrasadas, hoje (por horário, com as sem vistoriador) e próximas; finalizadas saem", async () => {
    montar();
    await screen.findByRole("region", { name: "Hoje" });
    expect(titulos("Hoje")).toEqual(["Emp 2 · Bloco A, nº 2", "Emp 8 · Bloco A, nº 8", "Emp 1 · Bloco A, nº 1"]);
    expect(grupo("Hoje").getByText("· sem vistoriador")).toBeInTheDocument();
    expect(grupo("Hoje").getAllByText("Rua das Flores · Vitória")).toHaveLength(3);
    expect(titulos("Atrasadas")).toEqual(["Emp 4 · Bloco A, nº 4"]);
    expect(titulos("Próximas")).toEqual(["Emp 3 · Bloco A, nº 3"]);
    expect(titulos("Em andamento")).toEqual(["Emp 6 · Bloco A, nº 6", "Emp 5 · Bloco A, nº 5"]);
    expect(screen.queryByText(/^Emp 7/)).not.toBeInTheDocument();

    expect(grupo("Em andamento").getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/vistoriador/coleta/5");
    expect(grupo("Em andamento").getByRole("link", { name: "Corrigir" })).toHaveAttribute("href", "/vistoriador/coleta/6");
    expect(grupo("Hoje").getAllByRole("link", { name: "Abrir" })[0]).toHaveAttribute("href", "/vistorias/2");
  });

  it("busca por rua, empreendimento ou número", async () => {
    montar();
    fireEvent.change(await screen.findByLabelText("Buscar"), { target: { value: "emp 3" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Hoje" })).toHaveTextContent("Nenhuma visita marcada para hoje.");
  });
});
