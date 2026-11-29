// U4: único lugar que lê/grava o usuário logado no navegador.
// A sessão em si está no cookie httpOnly (S5); aqui ficam só os dados públicos (tipo, id, cargo),
// usados para montar menu e rotas antes da primeira chamada à API.

export type TipoUsuario = "admin" | "cliente" | "vistoriador";

export interface UsuarioLogado {
  tipo: TipoUsuario;
  id: number;
  cargo: string | null;
}

const CHAVE = "usuario";
const CHAVE_EXPIROU = "civis:sessaoExpirada";
const TIPOS: readonly string[] = ["admin", "cliente", "vistoriador"];

function armazenamento(tipo: "local" | "session"): Storage | null {
  try {
    return tipo === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null; // navegação privada com storage bloqueado
  }
}

/** Usuário salvo no login, ou null se não houver ou estiver corrompido. Aceita o formato legado (`type`). */
export function lerUsuario(): UsuarioLogado | null {
  const bruto = armazenamento("local")?.getItem(CHAVE);
  if (!bruto) return null;
  try {
    const u = JSON.parse(bruto) as Record<string, unknown>;
    const tipo = (u?.tipo ?? u?.type) as string | undefined;
    if (!tipo || !TIPOS.includes(tipo)) return null;
    return { tipo: tipo as TipoUsuario, id: Number(u.id) || 0, cargo: (u.cargo as string | null) ?? null };
  } catch {
    limparUsuario();
    return null;
  }
}

export function salvarUsuario(u: UsuarioLogado): void {
  armazenamento("local")?.setItem(CHAVE, JSON.stringify({ tipo: u.tipo, id: u.id, cargo: u.cargo ?? null }));
}

export function limparUsuario(): void {
  const ls = armazenamento("local");
  ls?.removeItem(CHAVE);
  ls?.removeItem("token"); // resquício de versões antigas
}

/** Marca que a sessão caiu, para a tela de login avisar depois do redirecionamento (recarrega a página). */
export function marcarSessaoExpirada(): void {
  armazenamento("session")?.setItem(CHAVE_EXPIROU, "1");
}

/** true uma única vez depois de `marcarSessaoExpirada()`. */
export function consumirSessaoExpirada(): boolean {
  const ss = armazenamento("session");
  if (ss?.getItem(CHAVE_EXPIROU) !== "1") return false;
  ss.removeItem(CHAVE_EXPIROU);
  return true;
}
