// U2: guardas de rota. ProtectedRoute exige login; RoleRoute exige um dos papéis.
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import type { TipoUsuario } from "../auth/sessao";
import { ROTAS } from "../rotas";

/** Sem usuário logado → login (guardando de onde veio). */
export function ProtectedRoute() {
  const { usuario } = useAuth();
  const location = useLocation();
  if (!usuario) return <Navigate to={ROTAS.login} replace state={{ de: location.pathname }} />;
  return <Outlet />;
}

/** Logado, mas de outro papel → home do próprio papel. */
export function RoleRoute({ papeis }: { papeis: TipoUsuario[] }) {
  const { usuario } = useAuth();
  if (!usuario || !papeis.includes(usuario.tipo)) return <Navigate to={ROTAS.home} replace />;
  return <Outlet />;
}
