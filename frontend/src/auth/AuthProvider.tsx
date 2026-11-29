// U4: AuthProvider no lugar das leituras soltas de localStorage em cada tela.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { logoutNoServidor } from "../services/api";
import { lerUsuario, limparUsuario, salvarUsuario, type UsuarioLogado } from "./sessao";
import { ContextoAuth, type ApiAuth } from "./useAuth";

export function AuthProvider({ children }: { children: ReactNode }) {
  // lido na inicialização: num useEffect, a 1ª renderização (deslogada) mandaria para /login ao recarregar
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(lerUsuario);

  const entrar = useCallback((u: UsuarioLogado) => {
    salvarUsuario(u);
    setUsuario(u);
  }, []);

  const sair = useCallback(() => {
    limparUsuario();
    setUsuario(null);
    void logoutNoServidor();
  }, []);

  // logout em outra aba: esta também sai
  useEffect(() => {
    const aoMudar = (e: StorageEvent) => {
      if (e.key === "usuario" || e.key === null) setUsuario(lerUsuario());
    };
    window.addEventListener("storage", aoMudar);
    return () => window.removeEventListener("storage", aoMudar);
  }, []);

  const api = useMemo<ApiAuth>(() => ({ usuario, entrar, sair }), [usuario, entrar, sair]);
  return <ContextoAuth.Provider value={api}>{children}</ContextoAuth.Provider>;
}
