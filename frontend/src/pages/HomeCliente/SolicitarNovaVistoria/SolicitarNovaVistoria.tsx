// U5: formulário compartilhado com o agendamento (react-hook-form + zod). F3: só antes do início.
import { FormularioAgendamento } from "../../components/FormularioAgendamento/FormularioAgendamento";

export default function SolicitarNovaVistoria() {
  return <FormularioAgendamento modo="reagendar" />;
}
