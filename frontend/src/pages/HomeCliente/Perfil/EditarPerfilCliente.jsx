import { ROTAS } from "../../../rotas";
import { FormularioPerfil } from "../../components/FormularioPerfil/FormularioPerfil";

export default function EditarPerfilCliente() {
  return <FormularioPerfil tipo="cliente" voltarPara={ROTAS.cliente.perfil} />;
}
