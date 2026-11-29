// U5: mesmo formulário do cadastro (react-hook-form + zod), em modo de edição.
// A senha é opcional: em branco, continua a atual; preenchida, o admin redefine.
import { useParams } from "react-router-dom";
import { FormularioPessoa } from "../../../components/FormularioPessoa/FormularioPessoa";

export default function EditarFuncionario() {
  const { id } = useParams();
  return <FormularioPessoa tipo="funcionario" id={id} />;
}
