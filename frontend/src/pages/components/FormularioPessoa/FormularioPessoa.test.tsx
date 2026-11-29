import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../../ui";
import { FormularioPessoa } from "./FormularioPessoa";

afterEach(() => vi.unstubAllGlobals());

function montar(tipo: "cliente" | "funcionario" = "cliente") {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/novo"]}>
        <Routes>
          <Route path="/novo" element={<FormularioPessoa tipo={tipo} />} />
          <Route path="/clientes" element={<p>lista de clientes</p>} />
          <Route path="/funcionarios" element={<p>lista de funcionários</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const digitar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

function preencher() {
  digitar("Nome completo", "Ana Souza");
  digitar("CPF", "52998224725");
  digitar("E-mail", "ANA@civis.test");
  digitar("Telefone (opcional)", "85999998888");
  digitar("Senha", "Senha123");
  digitar("Confirmar senha", "Senha123");
}

describe("U5: formulário de pessoa (react-hook-form + zod)", () => {
  it("máscara de CPF e telefone enquanto digita", () => {
    montar();
    digitar("CPF", "52998224725");
    digitar("Telefone (opcional)", "85999998888");
    expect(screen.getByLabelText("CPF")).toHaveValue("529.982.247-25");
    expect(screen.getByLabelText("Telefone (opcional)")).toHaveValue("(85) 99999-8888");
  });

  it("envio vazio mostra o erro em cada campo e não chama a API", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar Cliente" }));
    expect(await screen.findByText("Nome é obrigatório.")).toBeInTheDocument();
    expect(screen.getByText("CPF é obrigatório.")).toBeInTheDocument();
    expect(screen.getByLabelText("CPF")).toHaveAttribute("aria-invalid", "true");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("válido: envia só dígitos, sem a confirmação, e volta para a lista", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({}) });
    vi.stubGlobal("fetch", fetch);
    montar();
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar Cliente" }));
    expect(await screen.findByText("lista de clientes")).toBeInTheDocument();
    const corpo = JSON.parse(fetch.mock.calls[0][1].body);
    expect(corpo).toEqual({ nome: "Ana Souza", cpf: "52998224725", email: "ana@civis.test", telefone: "85999998888", senha: "Senha123" });
  });

  it("erro de campo vindo da API aparece no campo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ erro: { codigo: "CONFLITO", mensagem: "E-mail já cadastrado.", campos: { email: "E-mail já cadastrado." } } }),
      }),
    );
    montar();
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar Cliente" }));
    expect(await screen.findByText("E-mail já cadastrado.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true"));
  });

  it("edição: carrega os dados com máscara e salva com PUT, mantendo a senha em branco", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ nome: "Diego Rocha", cpf: "39053344705", email: "diego@civis.test", telefone: "85988887777", cargo: "Vistoriador" }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal("fetch", fetch);
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={["/editar"]}>
          <Routes>
            <Route path="/editar" element={<FormularioPessoa tipo="funcionario" id="9" />} />
            <Route path="/funcionarios" element={<p>lista de funcionários</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("CPF")).toHaveValue("390.533.447-05"));
    expect(screen.getByLabelText("Cargo")).toHaveValue("Vistoriador");
    expect(screen.getByText("Deixe em branco para manter a senha atual.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("lista de funcionários")).toBeInTheDocument();
    const [url, opcoes] = fetch.mock.calls[1];
    expect(url).toMatch(/\/funcionarios\/9$/);
    expect(opcoes.method).toBe("PUT");
    expect(JSON.parse(opcoes.body)).toMatchObject({ cpf: "39053344705", senha: "", cargo: "Vistoriador" });
  });

  it("edição: senha nova precisa seguir a política e bater com a confirmação", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ nome: "Ana", cpf: "52998224725", email: "a@b.co" }) }),
    );
    render(
      <ToastProvider>
        <MemoryRouter>
          <FormularioPessoa tipo="cliente" id="1" />
        </MemoryRouter>
      </ToastProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Nome completo")).toHaveValue("Ana"));
    digitar("Senha", "curta");
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText(/pelo menos 8 caracteres/)).toBeInTheDocument();
  });

  it("funcionário exige o cargo", async () => {
    vi.stubGlobal("fetch", vi.fn());
    montar("funcionario");
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar Funcionário" }));
    expect(await screen.findByText("Selecione o cargo.")).toBeInTheDocument();
  });
});
