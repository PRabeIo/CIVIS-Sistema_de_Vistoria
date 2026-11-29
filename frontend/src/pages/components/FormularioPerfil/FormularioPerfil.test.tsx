import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../../auth/AuthProvider";
import { ToastProvider } from "../../../ui";
import { FormularioPerfil } from "./FormularioPerfil";

afterEach(() => vi.unstubAllGlobals());

const resposta = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const digitar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const perfil = { nome: "Ana", cpf: "52998224725", email: "ana@civis.test", telefone: "85999998888", cargo: "Vistoriador" };

function montar(tipo: "cliente" | "funcionario" = "cliente", extra?: () => ReactNode) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={["/editar"]}>
          <Routes>
            <Route path="/editar" element={<FormularioPerfil tipo={tipo} voltarPara="/perfil" extra={extra} />} />
            <Route path="/perfil" element={<p>tela do perfil</p>} />
            <Route path="/login" element={<p>tela de login</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe("U5: edição do próprio perfil", () => {
  it("carrega os dados formatados, valida no campo e envia só os dígitos", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(resposta(perfil)).mockResolvedValueOnce(resposta({}));
    vi.stubGlobal("fetch", fetch);
    montar();
    expect(await screen.findByDisplayValue("529.982.247-25")).toBeInTheDocument();
    expect(screen.getByLabelText("Telefone (opcional)")).toHaveValue("(85) 99999-8888");
    expect(screen.getByRole("button", { name: "Salvar Perfil" })).toBeDisabled(); // nada mudou

    digitar("E-mail", "ana@");
    fireEvent.click(screen.getByRole("button", { name: "Salvar Perfil" }));
    expect(await screen.findByText("E-mail inválido. Ex.: nome@email.com")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);

    digitar("E-mail", "Ana.Nova@civis.test");
    fireEvent.click(screen.getByRole("button", { name: "Salvar Perfil" }));
    expect(await screen.findByText("tela do perfil")).toBeInTheDocument();
    const [url, opcoes] = fetch.mock.calls[1];
    expect(url).toMatch(/\/clientes\/me$/);
    expect(opcoes.method).toBe("PATCH");
    expect(JSON.parse(opcoes.body)).toEqual({ nome: "Ana", cpf: "52998224725", email: "ana.nova@civis.test", telefone: "85999998888" });
  });

  it("funcionário: usa /funcionarios/me, mostra o cargo e os cards extras", async () => {
    const fetch = vi.fn().mockResolvedValue(resposta(perfil));
    vi.stubGlobal("fetch", fetch);
    montar("funcionario", () => <p>card da assinatura</p>);
    expect(await screen.findByDisplayValue("Vistoriador")).toBeDisabled();
    expect(screen.getByText("card da assinatura")).toBeInTheDocument();
    expect(fetch.mock.calls[0][0]).toMatch(/\/funcionarios\/me$/);
  });

  it("senha: confirmação diferente e senha atual errada aparecem no campo", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(resposta(perfil))
      .mockResolvedValueOnce(resposta({ erro: { codigo: "SENHA_INCORRETA", mensagem: "Senha atual incorreta." } }, 400));
    vi.stubGlobal("fetch", fetch);
    montar();
    await screen.findByDisplayValue("529.982.247-25");

    digitar("Senha atual", "errada");
    digitar("Nova senha", "Nova12345");
    digitar("Confirmar nova senha", "Outra12345");
    fireEvent.click(screen.getByRole("button", { name: "Alterar Senha" }));
    expect(await screen.findByText("As senhas não coincidem.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);

    digitar("Confirmar nova senha", "Nova12345");
    fireEvent.click(screen.getByRole("button", { name: "Alterar Senha" }));
    expect(await screen.findByText("Senha atual incorreta.")).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ senhaAtual: "errada", senhaNova: "Nova12345" }));
  });
});
