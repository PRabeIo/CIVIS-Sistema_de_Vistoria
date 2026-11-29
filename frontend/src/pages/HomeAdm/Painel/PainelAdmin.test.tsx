import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarQueryClient } from "../../../services/consultas";
import { STATUS, ToastProvider } from "../../../ui";
import PainelAdmin from "./PainelAdmin";

afterEach(() => vi.unstubAllGlobals());

const indicadores = {
  aguardandoAgendamento: 4,
  agendadasHoje: 2,
  agendadasSemana: 5,
  emAndamento: 1,
  aguardandoValidacao: 3,
  rejeitadas: 3,
  emAnaliseAdmin: 1,
};
const vistoria = (id: number, status: string = STATUS.agendada) => ({
  idvistoria: id,
  status,
  tipo: "entrega",
  dataagendada: "2026-12-01T12:00:00Z",
  nomecliente: `Cliente ${id}`,
  descricao: "Apto",
  bloco: "A",
  numero: String(100 + id),
  nomeempreendimento: "Residencial Sol",
  nomevistoriador: id % 2 ? "Vera" : null,
});

/** fetch falso que responde por endereço e guarda as consultas da lista. */
function api(total = 2) {
  const consultas: URLSearchParams[] = [];
  const fetch = vi.fn(async (url: string) => {
    const u = new URL(url, "http://x");
    const corpo = u.pathname.endsWith("/vistorias/painel")
      ? indicadores
      : u.pathname.endsWith("/vistorias")
        ? (consultas.push(u.searchParams), { itens: [vistoria(1), vistoria(2, STATUS.emAnaliseAdmin)], total, pagina: Number(u.searchParams.get("pagina")), porPagina: 20 })
        : u.pathname.endsWith("/empreendimentos")
          ? [{ idempreendimento: 3, nome: "Residencial Sol" }]
          : [{ idvistoriador: 8, nome: "Vera" }];
    return { ok: true, status: 200, json: async () => corpo };
  });
  vi.stubGlobal("fetch", fetch);
  return consultas;
}

function montar(entrada = "/home") {
  return render(
    <ToastProvider>
      <QueryClientProvider client={criarQueryClient()}>
        <MemoryRouter initialEntries={[entrada]}>
          <Routes>
            <Route path="/home" element={<PainelAdmin />} />
            <Route path="/vistoria-detalhes/:id" element={<p>detalhe</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
}

describe("U6: painel do administrador", () => {
  it("mostra indicadores, aviso de análise e a lista com status e vistoriador", async () => {
    api();
    montar();
    expect(await screen.findByRole("button", { name: /4\s*Aguardando agendamento/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2\s*Rejeitadas \(em revisão\)/ })).toBeInTheDocument(); // 3 rejeitadas - 1 em análise
    expect(screen.getByText(/1 vistoria espera sua análise/)).toBeInTheDocument();
    expect(await screen.findByText("Cliente 1")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Sem vistoriador" })).toBeInTheDocument();
    expect(screen.getByText("2 vistorias")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Detalhes" })[0]).toHaveAttribute("href", "/vistoria-detalhes/1");
  });

  it("clicar num indicador filtra a lista; limpar volta a tudo", async () => {
    const consultas = api();
    montar();
    fireEvent.click(await screen.findByRole("button", { name: /Esperam sua análise/ }));
    await waitFor(() => expect(consultas.at(-1)?.get("status")).toBe(STATUS.emAnaliseAdmin));
    expect(screen.getByRole("button", { name: /Esperam sua análise/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Status")).toHaveValue(STATUS.emAnaliseAdmin);

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    await waitFor(() => expect(consultas.at(-1)?.has("status")).toBe(false));
  });

  it("filtros da URL vão para a API; busca espera parar de digitar", async () => {
    const consultas = api();
    montar("/home?vistoriador=pool&idempreendimento=3");
    await screen.findByText("Cliente 1");
    expect(consultas[0].get("vistoriador")).toBe("pool");
    expect(consultas[0].get("idempreendimento")).toBe("3");
    expect(await screen.findByRole("option", { name: "Vera" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "Bloco A" } });
    expect(consultas.at(-1)?.has("busca")).toBe(false);
    await waitFor(() => expect(consultas.at(-1)?.get("busca")).toBe("Bloco A"));
    expect(consultas.at(-1)?.get("vistoriador")).toBe("pool");
  });

  it("pagina no backend", async () => {
    const consultas = api(45);
    montar();
    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    await waitFor(() => expect(consultas.at(-1)?.get("pagina")).toBe("2"));
    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
  });
});
