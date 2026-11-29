// U5: mesmo formulário do cadastro (react-hook-form + zod), em modo de edição.
// A senha é opcional: em branco, continua a atual; preenchida, o admin redefine.
import { useParams } from "react-router-dom";
import { FormularioPessoa } from "../../../components/FormularioPessoa/FormularioPessoa";

export default function EditarCliente() {
  const { id } = useParams();
  return <FormularioPessoa tipo="cliente" id={id} />;
}
