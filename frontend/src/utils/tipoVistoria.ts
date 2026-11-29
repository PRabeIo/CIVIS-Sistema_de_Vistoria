// F4: tipos de vistoria (mesma lista de TIPOS_VISTORIA no backend).
export type TipoVistoria = "entrega" | "periodica" | "saida";

export const TIPOS_VISTORIA: { valor: TipoVistoria; rotulo: string }[] = [
  { valor: "entrega", rotulo: "Entrega das chaves" },
  { valor: "periodica", rotulo: "Periódica" },
  { valor: "saida", rotulo: "Saída" },
];

/** Tipos que o cliente pode solicitar (a de entrega nasce com o cadastro do imóvel). */
export const TIPOS_SOLICITAVEIS = TIPOS_VISTORIA.filter((t) => t.valor !== "entrega");

export const rotuloTipo = (tipo?: string | null): string => TIPOS_VISTORIA.find((t) => t.valor === tipo)?.rotulo || tipo || "-";

/** Status em que a vistoria acabou: só então o imóvel aceita uma nova. */
export const STATUS_FINAIS = ["Vistoria Finalizada", "Vistoria Cancelada"];
