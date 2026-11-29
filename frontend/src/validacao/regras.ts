// U5: as mesmas regras de backend/src/validacao/comum.ts e schemas.ts, para mostrar o erro no campo
// antes de enviar. O backend continua validando (a fonte da verdade é ele); se mudar uma regra lá,
// mude aqui também — os testes de regras.test.ts cobrem os mesmos casos dos testes do backend.
import { z } from "zod";
import { digitos } from "../utils/mascaras";

export const SENHA_MIN = 8;

/** Valida CPF pelos dígitos verificadores (mesma conta do backend). */
export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (base: string) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(cpf.slice(0, 9)) === Number(cpf[9]) && dv(cpf.slice(0, 10)) === Number(cpf[10]);
}

export const texto = (rotulo: string, max = 150) =>
  z
    .string()
    .trim()
    .min(1, { error: `${rotulo} é obrigatório.` })
    .max(max, { error: `${rotulo} deve ter no máximo ${max} caracteres.` });

export const cpf = z
  .string()
  .min(1, { error: "CPF é obrigatório." })
  .transform(digitos)
  .refine(cpfValido, { error: "CPF inválido." });

export const email = z
  .string()
  .trim()
  .min(1, { error: "E-mail é obrigatório." })
  .toLowerCase()
  .pipe(z.email({ error: "E-mail inválido. Ex.: nome@email.com" }).max(150, { error: "E-mail muito longo." }));

/** Telefone opcional: vazio passa; preenchido precisa ter DDD + número. */
export const telefoneOpcional = z
  .string()
  .transform(digitos)
  .refine((v) => v === "" || v.length === 10 || v.length === 11, { error: "Telefone inválido. Use DDD + número." });

export const senha = z
  .string()
  .min(SENHA_MIN, { error: `A senha deve ter pelo menos ${SENHA_MIN} caracteres.` })
  .max(72, { error: "A senha deve ter no máximo 72 caracteres." })
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), { error: "A senha deve conter letras e números." });

export const cep = z
  .string()
  .transform(digitos)
  .refine((v) => v.length === 8, { error: "CEP inválido." });

/** Nome, CPF, e-mail, telefone e senha com confirmação (cadastro de cliente e de funcionário). */
const pessoaComSenha = z.object({
  nome: texto("Nome", 100),
  cpf,
  email,
  telefone: telefoneOpcional,
  senha,
  confirmarSenha: z.string(),
});

const senhasIguais = <T extends { senha: string; confirmarSenha: string }>(dados: T, ctx: z.RefinementCtx) => {
  if (dados.senha !== dados.confirmarSenha) {
    ctx.addIssue({ code: "custom", path: ["confirmarSenha"], message: "As senhas não coincidem." });
  }
};

/** POST /clientes (admin) — espelha clienteCriacaoAdmin do backend + confirmação de senha. */
export const clienteCriacao = pessoaComSenha.superRefine(senhasIguais);

export const CARGOS = ["Administrador", "Vistoriador"] as const;

/** POST /funcionarios — espelha funcionarioCriacao do backend + confirmação de senha. */
export const funcionarioCriacao = pessoaComSenha
  .extend({ cargo: z.enum(CARGOS, { error: "Selecione o cargo." }) })
  .superRefine(senhasIguais);

/** Cadastro público (S11): exige aceitar os termos — espelha clienteCadastro do backend. */
export const clienteCadastro = pessoaComSenha
  .extend({ aceiteTermos: z.literal(true, { error: "É preciso aceitar os termos de uso e a política de privacidade." }) })
  .superRefine(senhasIguais);

/** Edição pelo admin: senha em branco mantém a atual; preenchida, redefine (clienteAtualizacaoAdmin/funcionarioAtualizacao). */
const pessoaEdicao = pessoaComSenha.extend({ senha: z.union([z.literal(""), senha]) });

export const clienteEdicao = pessoaEdicao.superRefine(senhasIguais);
export const funcionarioEdicao = pessoaEdicao
  .extend({ cargo: z.enum(CARGOS, { error: "Selecione o cargo." }) })
  .superRefine(senhasIguais);

/** POST /imoveis — espelha imovelCriacao do backend (o empreendimento vem da URL). */
export const imovelCriacao = z.object({
  idcliente: z.string().min(1, { error: "Selecione o cliente." }),
  descricao: texto("Descrição", 500),
  bloco: z.string().trim().max(50, { error: "Bloco deve ter no máximo 50 caracteres." }),
  numero: texto("Número", 20),
});

/** PATCH /clientes/me e /funcionarios/me — espelha meuPerfilAtualizacao (telefone opcional). */
export const perfilProprio = z.object({ nome: texto("Nome", 100), cpf, email, telefone: telefoneOpcional });

/** PUT /.../me/senha — espelha trocaSenha do backend + confirmação. */
export const trocaSenha = z
  .object({
    senhaAtual: z.string().min(1, { error: "Informe a senha atual." }),
    senhaNova: senha,
    confirmarSenha: z.string(),
  })
  .superRefine((d, ctx) => {
    if (d.senhaNova !== d.confirmarSenha) {
      ctx.addIssue({ code: "custom", path: ["confirmarSenha"], message: "As senhas não coincidem." });
    }
  });

/** PUT /imoveis/:id — espelha imovelAtualizacao (cliente e empreendimento não mudam nesta tela). */
export const imovelEdicao = imovelCriacao.omit({ idcliente: true });

/** CEP opcional: vazio passa; preenchido precisa ter 8 dígitos. */
const cepOpcional = z
  .string()
  .transform(digitos)
  .refine((v) => v === "" || v.length === 8, { error: "CEP inválido." });

/**
 * POST /empreendimentos — espelha empreendimentoCriacao do backend. Estado, cidade e rua são
 * opcionais na API, mas a tela exige (o endereço aparece no relatório).
 */
export const empreendimentoCriacao = z.object({
  nome: texto("Nome", 100),
  construtora: z.string().trim().max(100, { error: "Construtora deve ter no máximo 100 caracteres." }),
  estado: z.string().min(1, { error: "Selecione o estado." }),
  cidade: z.string().min(1, { error: "Selecione a cidade." }),
  cep: cepOpcional,
  rua: texto("Rua", 150),
});

export type ClienteCadastro = z.input<typeof clienteCadastro>;
export type ClienteCriacao = z.input<typeof clienteCriacao>;
export type FuncionarioCriacao = z.input<typeof funcionarioCriacao>;
