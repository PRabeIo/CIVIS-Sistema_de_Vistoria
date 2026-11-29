import { describe, expect, it } from "vitest";
import { clienteCadastro, clienteCriacao, cpfValido, empreendimentoCriacao, funcionarioCriacao, perfilProprio, trocaSenha } from "./regras";

const base = {
  nome: "Ana Souza",
  cpf: "529.982.247-25",
  email: " Ana@Civis.Test ",
  telefone: "(85) 99999-8888",
  senha: "Senha123",
  confirmarSenha: "Senha123",
};

type Resultado = { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } };
const erros = (r: Resultado) => Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.join("."), i.message]));

describe("U5: mesmas regras do backend", () => {
  it("CPF pelos dígitos verificadores (mesmos casos do backend)", () => {
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("04700238054")).toBe(true);
    expect(cpfValido("52998224724")).toBe(false);
    expect(cpfValido("11111111111")).toBe(false);
    expect(cpfValido("123")).toBe(false);
  });

  it("válido: devolve só dígitos e e-mail normalizado", () => {
    const r = clienteCriacao.parse(base);
    expect(r).toMatchObject({ cpf: "52998224725", telefone: "85999998888", email: "ana@civis.test" });
  });

  it("mostra o erro de cada campo", () => {
    const r = clienteCriacao.safeParse({ ...base, nome: " ", cpf: "111.111.111-11", email: "x@", senha: "abcdefgh", telefone: "123" });
    expect(erros(r)).toMatchObject({
      nome: "Nome é obrigatório.",
      cpf: "CPF inválido.",
      email: expect.stringContaining("E-mail inválido"),
      senha: "A senha deve conter letras e números.",
      telefone: "Telefone inválido. Use DDD + número.",
    });
  });

  it("confirmação de senha diferente cai no campo de confirmação", () => {
    expect(erros(clienteCriacao.safeParse({ ...base, confirmarSenha: "Outra123" }))).toEqual({
      confirmarSenha: "As senhas não coincidem.",
    });
  });

  it("telefone é opcional; cargo e aceite são exigidos onde o backend exige", () => {
    expect(clienteCriacao.safeParse({ ...base, telefone: "" }).success).toBe(true);
    expect(erros(funcionarioCriacao.safeParse(base))).toHaveProperty("cargo");
    expect(funcionarioCriacao.safeParse({ ...base, cargo: "Vistoriador" }).success).toBe(true);
    expect(erros(clienteCadastro.safeParse(base))).toHaveProperty("aceiteTermos");
  });

  it("perfil próprio: telefone opcional, só dígitos; troca de senha confere a confirmação", () => {
    expect(perfilProprio.parse({ nome: "Ana", cpf: "529.982.247-25", email: "A@B.com", telefone: "" })).toEqual({
      nome: "Ana",
      cpf: "52998224725",
      email: "a@b.com",
      telefone: "",
    });
    expect(erros(trocaSenha.safeParse({ senhaAtual: "", senhaNova: "Curta1", confirmarSenha: "x" }))).toEqual({
      senhaAtual: "Informe a senha atual.",
      senhaNova: "A senha deve ter pelo menos 8 caracteres.",
      confirmarSenha: "As senhas não coincidem.",
    });
  });

  it("empreendimento: CEP vazio passa, incompleto não; endereço exigido pela tela", () => {
    const ok = { nome: "Sol", construtora: "", estado: "ES", cidade: "Vitória", cep: "", rua: "Rua A" };
    expect(empreendimentoCriacao.safeParse(ok).success).toBe(true);
    expect(erros(empreendimentoCriacao.safeParse({ ...ok, cep: "2901" }))).toEqual({ cep: "CEP inválido." });
    expect(Object.keys(erros(empreendimentoCriacao.safeParse({ ...ok, estado: "", cidade: "", rua: "" })))).toEqual(["estado", "cidade", "rua"]);
  });
});
