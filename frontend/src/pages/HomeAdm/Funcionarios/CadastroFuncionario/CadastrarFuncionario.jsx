// U5: o formulário (react-hook-form + zod, mesmas regras do backend) é compartilhado com o de cliente.
import { FormularioPessoa } from "../../../components/FormularioPessoa/FormularioPessoa";

export default function CadastrarFuncionario() {
  return <FormularioPessoa tipo="funcionario" />;
}
