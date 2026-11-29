// U4: contexto de autenticação (o provider fica em AuthProvider.tsx).
import { createContext, useContext } from "react";
import type { UsuarioLogado } from "./sessao";

export interface ApiAuth {
  usuario: UsuarioLogado | null;
  /** Depois do POST /auth/login: guarda os dados públicos e libera as rotas do perfil. */
  entrar: (usuario: UsuarioLogado) => void;
  /** Sai: revoga a sessão no servidor e volta às rotas públicas (o roteador leva ao login). */
  sair: () => void;
}

export const ContextoAuth = createContext<ApiAuth | null>(null);

export function useAuth(): ApiAuth {
  const api = useContext(ContextoAuth);
  if (!api) throw new Error("useAuth precisa estar dentro de <AuthProvider>.");
  return api;
}
