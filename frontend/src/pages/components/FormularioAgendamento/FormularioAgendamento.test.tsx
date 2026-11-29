import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../../ui";
import { FormularioAgendamento } from "./FormularioAgendamento";

afterEach(() => vi.unstubAllGlobals());

function montar(modo: "agendar" | "reagendar", entrada = "/form") {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[entrada]}>
        <Routes>
          <Route path="/form" element={<FormularioAgendamento modo={modo} />} />
          <Route path="/home" element={<p>home</p>} />
          <Route path="/vistorias/:id" element={<p>detalhe da vistoria</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const resposta = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const digitar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe("U5: agendar e reagendar", () => {
  it("agendar: lista as vistorias, valida e envia data e hora", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(resposta([{ idvistoria: 7, nomeempreendimento: "Residencial", bloco: "A", numero: "101", tipo: "entrega" }]))
      .mockResolvedValueOnce(resposta({}));
    vi.stubGlobal("fetch", fetch);
    montar("agendar");
    expect(await screen.findByRole("option", { name: /Residencial - Bloco A, Nº 101/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Agendar" }));
    expect(await screen.findByText("Selecione a vistoria.")).toBeInTheDocument();

    digitar("Imóvel", "7");
    digitar("Data", "2099-01-10");
    digitar("Hora", "09:30");
    fireEvent.click(screen.getByRole("button", { name: "Agendar" }));
    expect(await screen.findByText("home")).toBeInTheDocument();
    const [url, opcoes] = fetch.mock.calls[1];
    expect(url).toMatch(/\/vistorias\/7\/agendar$/);
    expect(JSON.parse(opcoes.body)).toEqual({ dataagendada: "2099-01-10", horaagendada: "09:30" });
  });

  it("reagendar: só vistorias agendadas e motivo obrigatório", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        resposta([
          { idvistoria: 1, nomeempreendimento: "Agendada", status: "Vistoria Agendada" },
          { idvistoria: 2, nomeempreendimento: "Em andamento", status: "Em Andamento" },
        ]),
      ),
    );
    montar("reagendar");
    expect(await screen.findByRole("option", { name: /Agendada/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Em andamento/ })).not.toBeInTheDocument();

    digitar("Vistoria", "1");
    digitar("Data", "2099-01-10");
    digitar("Hora", "09:30");
    fireEvent.click(screen.getByRole("button", { name: "Reagendar" }));
    expect(await screen.findByText("Conte o motivo da mudança.")).toBeInTheDocument();
  });

  it("sem vistorias, explica e desliga o botão", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta([])));
    montar("agendar");
    expect(await screen.findByText("Nenhuma vistoria aguardando agendamento.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agendar" })).toBeDisabled();
  });

  it("U7: vindo do detalhe (?vistoria=7), já escolhe a vistoria e volta para ela", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(resposta([{ idvistoria: 3, nomeempreendimento: "Outro" }, { idvistoria: 7, nomeempreendimento: "Residencial" }]))
      .mockResolvedValueOnce(resposta({}));
    vi.stubGlobal("fetch", fetch);
    montar("agendar", "/form?vistoria=7");
    await waitFor(() => expect(screen.getByLabelText("Imóvel")).toHaveValue("7"));
    digitar("Data", "2099-01-10");
    digitar("Hora", "09:30");
    fireEvent.click(screen.getByRole("button", { name: "Agendar" }));
    expect(await screen.findByText("detalhe da vistoria")).toBeInTheDocument();
    expect(fetch.mock.calls[1][0]).toMatch(/\/vistorias\/7\/agendar$/);
  });
});
