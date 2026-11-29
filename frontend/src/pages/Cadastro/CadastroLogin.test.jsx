import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../ui";
import CadastroLogin from "./CadastroLogin";

afterEach(() => vi.unstubAllGlobals());

function montar() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/cadastro-login"]}>
        <Routes>
          <Route path="/cadastro-login" element={<CadastroLogin />} />
          <Route path="/login" element={<p>tela de login</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const digitar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

function preencher() {
  digitar("Nome", "Bruno Lima");
  digitar("CPF", "15350946056");
  digitar("Email", "Bruno@civis.test");
  digitar("Senha", "Senha123");
  digitar("Confirme a senha", "Senha123");
}

describe("U5/S11: cadastro público", () => {
  it("sem aceitar os termos, o erro aparece no aceite e nada é enviado", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    montar();
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    expect(await screen.findByText(/aceitar os termos/)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("CPF já cadastrado (F8): a mensagem da API aparece no campo CPF", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          erro: { codigo: "CONFLITO", mensagem: "CPF já cadastrado.", campos: { cpf: "Este CPF já tem conta. Use \"Esqueci minha senha\"." } },
        }),
      }),
    );
    montar();
    preencher();
    fireEvent.click(screen.getByLabelText(/Li e aceito/));
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    expect(await screen.findByText(/Este CPF já tem conta/)).toBeInTheDocument();
    expect(screen.getByLabelText("CPF")).toHaveAttribute("aria-invalid", "true");
  });

  it("válido: envia dígitos e o aceite e vai para o login", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({}) });
    vi.stubGlobal("fetch", fetch);
    montar();
    preencher();
    fireEvent.click(screen.getByLabelText(/Li e aceito/));
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    expect(await screen.findByText("tela de login")).toBeInTheDocument();
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      nome: "Bruno Lima",
      cpf: "15350946056",
      email: "bruno@civis.test",
      telefone: "",
      senha: "Senha123",
      aceiteTermos: true,
    });
  });
});
