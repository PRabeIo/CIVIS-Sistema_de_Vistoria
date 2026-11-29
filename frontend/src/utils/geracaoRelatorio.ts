// R2: situação da geração do relatório (que roda em segundo plano no servidor).
export interface Geracao {
  status?: "pendente" | "processando" | "concluido" | "erro" | string;
  tipo?: "gerar" | "regerar" | string;
  erro?: string | null;
}

const ATIVO = ["pendente", "processando"];

/** A geração ainda está na fila ou rodando? */
export const geracaoAtiva = (geracao?: Geracao | null): boolean => ATIVO.includes(geracao?.status ?? "");
