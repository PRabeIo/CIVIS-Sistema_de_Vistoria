// R2: situação da geração do relatório (que roda em segundo plano no servidor).
const ATIVO = ["pendente", "processando"];

/** A geração ainda está na fila ou rodando? */
export const geracaoAtiva = (geracao) => ATIVO.includes(geracao?.status);
