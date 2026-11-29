// U3: API imperativa no lugar de `alert()`/`confirm()`/`prompt("SIM")`.
//   avisar.sucesso("Salvo!")            → toast verde
//   avisar.erro(err.message)            → toast vermelho
//   if (!(await confirmar("Excluir?"))) return;
//   await confirmar({ titulo: "Excluir cliente?", digitarParaConfirmar: nome, perigoso: true })
// O <AvisosHost> (avisosHost.tsx, montado pelo ToastProvider) liga as funções aos toasts e ao ConfirmDialog.
import type { TipoToast } from "./useToast";

export interface OpcoesConfirmacao {
  titulo: string;
  mensagem?: string;
  textoConfirmar?: string;
  perigoso?: boolean;
  digitarParaConfirmar?: string;
}

export type Mostrar = (mensagem: string, tipo: TipoToast) => void;
export type Pedir = (opcoes: OpcoesConfirmacao) => Promise<boolean>;

let mostrarToast: Mostrar | null = null;
let pedirConfirmacao: Pedir | null = null;

function mostrar(mensagem: unknown, tipo: TipoToast) {
  const texto = String(mensagem ?? "");
  if (mostrarToast) mostrarToast(texto, tipo);
  else console.warn(`[aviso ${tipo}] ${texto}`); // fora do provider (ex.: testes isolados)
}

export const avisar = {
  sucesso: (mensagem: unknown) => mostrar(mensagem, "sucesso"),
  erro: (mensagem: unknown) => mostrar(mensagem, "erro"),
  info: (mensagem: unknown) => mostrar(mensagem, "info"),
};

/** Abre o ConfirmDialog e resolve `true` se a pessoa confirmar. Sem provider, resolve `false`. */
export function confirmar(opcoes: string | OpcoesConfirmacao): Promise<boolean> {
  const o = typeof opcoes === "string" ? { titulo: opcoes } : opcoes;
  if (!pedirConfirmacao) return Promise.resolve(false);
  return pedirConfirmacao(o);
}

/** Usado só pelo AvisosHost: liga (ou desliga, com null) as funções acima à tela. */
export function registrarAvisos(m: Mostrar | null, p: Pedir | null) {
  mostrarToast = m;
  pedirConfirmacao = p;
}
