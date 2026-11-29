// U6: painel do administrador — indicadores e lista de vistorias com filtros, busca e paginação no banco.
import type { z } from 'zod';
import db from '../config/db';
import { STATUS } from '../domain/vistoriaStatus';
import type { filtrosVistorias } from '../validacao/schemas';

/** "Hoje" e as datas dos filtros são do fuso da operação, não do servidor nem de Greenwich. */
const FUSO = process.env.APP_TIMEZONE || 'America/Sao_Paulo';

export interface Indicadores {
  aguardandoAgendamento: number;
  agendadasHoje: number;
  agendadasSemana: number;
  emAndamento: number;
  aguardandoValidacao: number;
  rejeitadas: number;
  emAnaliseAdmin: number;
}

export async function indicadores(): Promise<Indicadores> {
  const [linha] = await db<Indicadores[]>`
    WITH v AS (
      SELECT status, (dataagendada AT TIME ZONE ${FUSO})::date AS dia,
             (now() AT TIME ZONE ${FUSO})::date AS hoje
      FROM vistoria
    )
    SELECT
      count(*) FILTER (WHERE status = ${STATUS.aguardandoAgendamento})::int AS "aguardandoAgendamento",
      count(*) FILTER (WHERE status = ${STATUS.agendada} AND dia = hoje)::int AS "agendadasHoje",
      count(*) FILTER (WHERE status = ${STATUS.agendada} AND dia BETWEEN hoje AND hoje + 6)::int AS "agendadasSemana",
      count(*) FILTER (WHERE status = ${STATUS.emAndamento})::int AS "emAndamento",
      count(*) FILTER (WHERE status = ${STATUS.aguardandoValidacao})::int AS "aguardandoValidacao",
      count(*) FILTER (WHERE status IN (${STATUS.emRevisao}, ${STATUS.emAnaliseAdmin}))::int AS "rejeitadas",
      count(*) FILTER (WHERE status = ${STATUS.emAnaliseAdmin})::int AS "emAnaliseAdmin"
    FROM v
  `;
  return linha;
}

export type Filtros = z.output<typeof filtrosVistorias>;

export interface ItemVistoria {
  idvistoria: number;
  status: string;
  tipo: string;
  dataagendada: string | null;
  datahorafim: string | null;
  nomecliente: string | null;
  descricao: string | null;
  bloco: string | null;
  numero: string | null;
  nomeempreendimento: string | null;
  idvistoriador: number | null;
  nomevistoriador: string | null;
  relatorio_url: string | null;
}

export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

/** Escapa % e _ para a busca ser literal no ILIKE. */
const literal = (t: string) => `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function listarVistorias(f: Filtros): Promise<Pagina<ItemVistoria>> {
  const vazio = db``;
  const dia = db`(v.dataagendada AT TIME ZONE ${FUSO})::date`;
  const busca = f.busca ? literal(f.busca) : null;
  const buscaId = f.busca && /^\d{1,9}$/.test(f.busca) ? Number(f.busca) : null;

  const linhas = await db<(ItemVistoria & { total: number })[]>`
    SELECT
      v.idvistoria, v.status, v.tipo, v.dataagendada, v.datahorafim, v.idvistoriador,
      CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url,
      c.nome AS nomecliente,
      i.descricao, i.bloco, i.numero,
      e.nome AS nomeempreendimento,
      fu.nome AS nomevistoriador,
      count(*) OVER ()::int AS total
    FROM vistoria v
    LEFT JOIN cliente c ON c.idcliente = v.idcliente
    LEFT JOIN imovel i ON i.idimovel = v.idimovel
    LEFT JOIN empreendimento e ON e.idempreendimento = i.idempreendimento
    LEFT JOIN funcionario fu ON fu.id = v.idvistoriador
    WHERE TRUE
      ${f.status ? db`AND v.status = ${f.status}` : vazio}
      ${f.idempreendimento ? db`AND i.idempreendimento = ${f.idempreendimento}` : vazio}
      ${f.vistoriador === 'pool' ? db`AND v.idvistoriador IS NULL` : f.vistoriador ? db`AND v.idvistoriador = ${f.vistoriador}` : vazio}
      ${f.de ? db`AND ${dia} >= ${f.de}` : vazio}
      ${f.ate ? db`AND ${dia} <= ${f.ate}` : vazio}
      ${
        busca
          ? db`AND (c.nome ILIKE ${busca} OR e.nome ILIKE ${busca} OR i.descricao ILIKE ${busca}
                 OR i.bloco ILIKE ${busca} OR i.numero ILIKE ${busca} OR fu.nome ILIKE ${busca}
                 ${buscaId ? db`OR v.idvistoria = ${buscaId}` : vazio})`
          : vazio
      }
    ORDER BY v.dataagendada DESC NULLS LAST, v.idvistoria DESC
    LIMIT ${f.porPagina} OFFSET ${(f.pagina - 1) * f.porPagina}
  `;

  // página além do fim: a contagem não vem nas linhas, então busca só o total
  let total = linhas[0]?.total ?? 0;
  if (!linhas.length && f.pagina > 1) total = (await listarVistorias({ ...f, pagina: 1, porPagina: 1 })).total;

  return {
    itens: linhas.map(({ total: _t, ...item }) => item),
    total,
    pagina: f.pagina,
    porPagina: f.porPagina,
  };
}
