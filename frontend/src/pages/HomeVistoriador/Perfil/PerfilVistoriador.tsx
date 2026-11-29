import { ROTAS } from "../../../rotas";
import { PerfilVisao } from "../../components/PerfilVisao/PerfilVisao";

export default function PerfilVistoriador() {
  return <PerfilVisao tipo="funcionario" editarEm={ROTAS.vistoriador.editarPerfil} />;
}
