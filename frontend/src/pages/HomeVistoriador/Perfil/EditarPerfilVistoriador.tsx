import { ROTAS } from "../../../rotas";
import { FormularioPerfil } from "../../components/FormularioPerfil/FormularioPerfil";
import AssinaturaCard from "./AssinaturaCard";

// B12: o vistoriador tem também o card da assinatura impressa no relatório.
export default function EditarPerfilVistoriador() {
  return (
    <FormularioPerfil
      tipo="funcionario"
      voltarPara={ROTAS.vistoriador.perfil}
      extra={(perfil) => <AssinaturaCard temAssinatura={perfil.tem_assinatura} />}
    />
  );
}
