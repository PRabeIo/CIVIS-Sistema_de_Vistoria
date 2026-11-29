// U1/T2: status da vistoria (mesma lista do backend, domain/vistoriaStatus.ts) e a cor de cada um.
export const STATUS = {
  aguardandoAgendamento: "Aguardando Agendamento da Vistoria",
  agendada: "Vistoria Agendada",
  emAndamento: "Em Andamento",
  aguardandoValidacao: "Aguardando Validação",
  emRevisao: "Em Revisão",
  emAnaliseAdmin: "Em Análise do Admin",
  validada: "Vistoria Validada",
  finalizada: "Vistoria Finalizada",
  cancelada: "Vistoria Cancelada",
} as const;

export type StatusVistoria = (typeof STATUS)[keyof typeof STATUS];
export type TomStatus = "sucesso" | "alerta" | "perigo" | "info" | "neutro";

/** Cor por status: azul = em curso, âmbar = espera alguém agir, verde = concluída, vermelho = problema. */
const TOM: Record<StatusVistoria, TomStatus> = {
  [STATUS.aguardandoAgendamento]: "alerta",
  [STATUS.agendada]: "info",
  [STATUS.emAndamento]: "info",
  [STATUS.aguardandoValidacao]: "alerta",
  [STATUS.emRevisao]: "alerta",
  [STATUS.emAnaliseAdmin]: "perigo",
  [STATUS.validada]: "sucesso",
  [STATUS.finalizada]: "sucesso",
  [STATUS.cancelada]: "neutro",
};

export function tomDoStatus(status: string | null | undefined): TomStatus {
  return TOM[(status ?? "").trim() as StatusVistoria] ?? "neutro";
}
