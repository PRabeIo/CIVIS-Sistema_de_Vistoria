// U5: o formulário (react-hook-form + zod, mesmas regras do backend) é compartilhado com o de funcionário.
import { FormularioPessoa } from "../../../components/FormularioPessoa/FormularioPessoa";

export default function CadastrarCliente() {
  return <FormularioPessoa tipo="cliente" />;
}
