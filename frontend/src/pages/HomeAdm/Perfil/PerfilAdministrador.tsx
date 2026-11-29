import { ROTAS } from "../../../rotas";
import { PerfilVisao } from "../../components/PerfilVisao/PerfilVisao";

export default function PerfilAdministrador() {
  return <PerfilVisao tipo="funcionario" editarEm={ROTAS.admin.editarPerfil} cargoPadrao="Administrador" />;
}
