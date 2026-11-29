import { ROTAS } from "../../../rotas";
import { FormularioPerfil } from "../../components/FormularioPerfil/FormularioPerfil";

export default function EditarPerfilAdministrador() {
  return <FormularioPerfil tipo="funcionario" voltarPara={ROTAS.admin.perfil} />;
}
