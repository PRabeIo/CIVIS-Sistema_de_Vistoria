import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthProvider";
import { limparUsuario, salvarUsuario } from "../../auth/sessao";
import { ROTAS_ANTIGAS_VISTORIA } from "../../rotas";
import { STATUS, ToastProvider } from "../../ui";
import VistoriaPage, { RedirecionarVistoria } from "./VistoriaPage";

afterEach(() => {
  vi.unstubAllGlobals();
  limparUsuario();
});

const base = {
  idvistoria: 7,
  tipo: "entrega",
  nomeempreendimento: "Residencial Sol",
  descricao: "Apto 2 quartos",
  bloco: "A",
  numero: "101",
  rua: "Rua A",
  cidade: "Vitória",
  estado: "ES",
  cep: "29010000",
  nomecliente: "Ana",
  cpfcliente: "52998224725",
  nomevistoriador: "Vera",
  dataagendada: "2026-12-01T12:00:00Z",
  geracao: null,
};

/** fetch falso: detalhe (com `estados` em sequência a cada recarga), histórico, versões e ações. */
function api(...estados: object[]) {
  let i = 0;
  const fetch = vi.fn(async (url: string, opcoes?: RequestInit) => {
    const caminho = new URL(url, "http://x").pathname;
    let corpo: unknown = [];
    if (opcoes?.method === "PUT") corpo = { status: STATUS.emRevisao };
    else if (/\/vistorias\/7$/.test(caminho)) corpo = { ...base, ...estados[Math.min(i++, estados.length - 1)] };
    return { ok: true, status: 200, json: async () => corpo };
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const puts = (fetch: ReturnType<typeof api>) =>
  fetch.mock.calls
    .filter(([, o]) => o?.method === "PUT")
    .map(([url, o]) => [new URL(url, "http://x").pathname.replace(/^.*(?=\/vistorias\/)/, ""), o?.body]);

function montar(tipo: "cliente" | "vistoriador" | "admin", entrada = "/vistorias/7") {
  salvarUsuario({ tipo, id: 1, cargo: null });
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[entrada]}>
          <Routes>
            <Route path="/vistorias/:id" element={<VistoriaPage />} />
            {ROTAS_ANTIGAS_VISTORIA.map((r) => (
              <Route key={r} path={r} element={<RedirecionarVistoria />} />
            ))}
            <Route path="/vistoriador/iniciar-vistoria-detalhes/:id" element={<p>dados gerais</p>} />
            <Route path="/agendar-vistoria" element={<p>tela de agendar</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe("U7: detalhe único da vistoria", () => {
  it("mostra dados, status e o próximo passo; sem ações liberadas não há botões de ação", async () => {
    api({ status: STATUS.agendada, acoes: [] });
    montar("cliente");
    expect(await screen.findByRole("heading", { name: "Residencial Sol" })).toBeInTheDocument();
    expect(screen.getByText("Vistoria nº 7 · Entrega das chaves")).toBeInTheDocument();
    expect(screen.getByText("Apto 2 quartos · Bloco A, nº 101")).toBeInTheDocument();
    expect(screen.getByText("O vistoriador faz a visita na data marcada.")).toBeInTheDocument();
    expect(screen.getByText("Ana (CPF 529.982.247-25)")).toBeInTheDocument();
    expect(screen.getByText("Rua A · Vitória/ES · CEP 29010-000")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Próximo passo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar vistoria" })).not.toBeInTheDocument();
  });

  it("cliente: agendar leva ao formulário já com a vistoria; pedir correção exige motivo", async () => {
    const fetch = api({ status: STATUS.aguardandoValidacao, acoes: ["validar", "rejeitar"] }, { status: STATUS.emRevisao, acoes: [] });
    montar("cliente");
    fireEvent.click(await screen.findByRole("button", { name: "Pedir correção" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar para correção" }));
    expect(await screen.findByText("Conte o que precisa ser corrigido.")).toBeInTheDocument();
    expect(puts(fetch)).toEqual([]);

    fireEvent.change(screen.getByLabelText("O que precisa ser corrigido?"), { target: { value: "Falta a foto da varanda" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar para correção" }));
    await waitFor(() => expect(puts(fetch)).toEqual([["/vistorias/7/rejeitar", JSON.stringify({ motivo: "Falta a foto da varanda" })]]));
    expect(await screen.findByText("O vistoriador corrige o relatório.")).toBeInTheDocument(); // recarregou
  });

  it("cliente: o link de agendar carrega a vistoria escolhida", async () => {
    api({ status: STATUS.aguardandoAgendamento, acoes: ["agendar"] });
    montar("cliente");
    expect(await screen.findByRole("link", { name: "Agendar vistoria" })).toHaveAttribute("href", "/agendar-vistoria?vistoria=7");
  });

  it("vistoriador: iniciar chama a API e abre a coleta de dados", async () => {
    const fetch = api({ status: STATUS.agendada, acoes: ["iniciar"] });
    montar("vistoriador");
    fireEvent.click(await screen.findByRole("button", { name: "Iniciar vistoria" }));
    expect(await screen.findByText("dados gerais")).toBeInTheDocument();
    expect(puts(fetch)).toEqual([["/vistorias/7/iniciar", undefined]]);
  });

  it("admin: cancelar pede motivo e só aparece se a ação estiver liberada", async () => {
    const fetch = api({ status: STATUS.agendada, acoes: ["cancelar"] }, { status: STATUS.cancelada, acoes: [] });
    montar("admin");
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar vistoria" }));
    const dialogo = screen.getByRole("alertdialog");
    fireEvent.click(screen.getAllByRole("button", { name: "Cancelar vistoria" }).at(-1)!);
    expect(await screen.findByText("Informe o motivo do cancelamento.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Motivo (fica no histórico e vai no e-mail)"), { target: { value: "Imóvel vendido" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Cancelar vistoria" }).at(-1)!);
    await waitFor(() => expect(dialogo).not.toBeInTheDocument());
    expect(puts(fetch)).toEqual([["/vistorias/7/cancelar", JSON.stringify({ motivo: "Imóvel vendido" })]]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Cancelar vistoria" })).not.toBeInTheDocument());
  });

  it("endereços antigos (links de e-mails) abrem o detalhe novo", async () => {
    api({ status: STATUS.agendada, acoes: [] });
    montar("vistoriador", "/vistoriador/vistoria/7");
    expect(await screen.findByRole("heading", { name: "Residencial Sol" })).toBeInTheDocument();
  });
});
