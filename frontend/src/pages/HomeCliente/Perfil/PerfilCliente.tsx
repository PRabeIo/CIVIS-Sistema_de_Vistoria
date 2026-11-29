import { ROTAS } from "../../../rotas";
import { PerfilVisao } from "../../components/PerfilVisao/PerfilVisao";
import MeusDadosCard from "./MeusDadosCard";

export default function PerfilCliente() {
  return (
    <PerfilVisao tipo="cliente" editarEm={ROTAS.cliente.editarPerfil}>
      <MeusDadosCard />
    </PerfilVisao>
  );
}
