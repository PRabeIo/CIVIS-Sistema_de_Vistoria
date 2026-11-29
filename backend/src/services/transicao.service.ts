// F1 + D5: aplica a máquina de estados no banco e grava o evento de auditoria na mesma transação.
// Toda mudança de status da vistoria passa por `transicionar`; o gatilho da migration 0007 recusa
// qualquer UPDATE de status que não venha daqui.
import db from '../config/db';
import { emTransacao, type Executor } from '../config/transacao';
import { aposAcao } from './notificacao.service';
import { AppError } from '../domain/erros';
import {
  STATUS,
  STATUS_FINAIS,
  TRANSICOES,
  verificarTransicao,
  type AcaoEvento,
  type AcaoVistoria,
  type Ator,
  type StatusVistoria,
  type TipoVistoria,
} from '../domain/vistoriaStatus';

export type VistoriaRow = Record<string, unknown> & {
  idvistoria: number;
  idcliente: number;
  idvistoriador: number | null;
  status: StatusVistoria;
};

const NAO_ENCONTRADA = 'Vistoria não encontrada ou sem permissão.';
const MOTIVO_MAX = 1000;

export interface OpcoesTransicao {
  idvistoria: number;
  acao: AcaoVistoria;
  ator: Ator;
  motivo?: string | null;
  /**
   * Outras colunas a gravar junto com o status. Pode ser uma função da linha atual (travada),
   * para regras como "mantém o vistoriador se já houver".
   */
  campos?: Record<string, unknown> | ((atual: VistoriaRow) => Record<string, unknown>);
  /**
   * Regra extra conferida dentro da transação, com a vistoria já travada e a transição aprovada
   * (ex.: F5, conflito de horário do vistoriador). Recebe a linha atual e as colunas que vão mudar.
   */
  conferir?: (tx: Executor, atual: VistoriaRow, novos: Record<string, unknown>) => Promise<void>;
  /** Trabalho extra na mesma transação, depois da mudança (ex.: R1, gravar a versão do relatório). */
  depois?: (tx: Executor, nova: VistoriaRow) => Promise<void>;
}

/** Libera a mudança de status nesta transação (o gatilho da migration 0007 confere). */
async function liberarMudancaDeStatus(tx: Executor): Promise<void> {
  await tx`SELECT set_config('civis.transicao', 'on', true)`;
}

export async function registrarEvento(
  ex: Executor,
  e: {
    idvistoria: number;
    acao: AcaoEvento;
    de: string | null;
    para: string;
    ator?: Ator | null;
    motivo?: string | null;
  },
): Promise<void> {
  await ex`
    INSERT INTO vistoria_evento (idvistoria, acao, status_de, status_para, usuario_id, papel, motivo)
    VALUES (${e.idvistoria}, ${e.acao}, ${e.de}, ${e.para}, ${e.ator?.sub ?? null}, ${e.ator?.papel ?? null},
            ${e.motivo ?? null})
  `;
}

function normalizarMotivo(acao: AcaoVistoria, motivo: string | null | undefined): string | null {
  const regra = TRANSICOES[acao];
  const m = typeof motivo === 'string' ? motivo.trim() : '';
  if (regra.motivo === 'obrigatorio' && !m) {
    throw new AppError(400, 'VALIDACAO', `Informe o motivo para ${regra.rotulo} a vistoria.`, { motivo: 'Obrigatório.' });
  }
  if (m.length > MOTIVO_MAX) {
    throw new AppError(400, 'VALIDACAO', `O motivo deve ter no máximo ${MOTIVO_MAX} caracteres.`, { motivo: 'Muito longo.' });
  }
  return regra.motivo === 'nao' ? null : m || null;
}

/**
 * Executa a ação: trava a vistoria, confere papel/responsável/status pela máquina de estados,
 * atualiza o status (e os `campos`) e grava o evento. Erros:
 * 404 se não existe ou o ator não é o responsável · 403 se o papel não pode · 409 se o status não permite.
 */
export async function transicionar(opts: OpcoesTransicao): Promise<VistoriaRow> {
  const regra = TRANSICOES[opts.acao];
  const motivo = normalizarMotivo(opts.acao, opts.motivo);

  const nova = await emTransacao(async (tx) => {
    const [atual] = await tx<VistoriaRow[]>`
      SELECT * FROM vistoria WHERE idvistoria = ${opts.idvistoria} FOR UPDATE
    `;
    if (!atual) throw new AppError(404, 'NAO_ENCONTRADO', NAO_ENCONTRADA);

    const r = verificarTransicao(opts.acao, atual, opts.ator);
    if (!r.ok) {
      if (r.erro === 'PAPEL') {
        throw new AppError(403, 'PROIBIDO', `Seu perfil não pode ${regra.rotulo} vistorias.`);
      }
      if (r.erro === 'RESPONSAVEL') throw new AppError(404, 'NAO_ENCONTRADO', NAO_ENCONTRADA);
      throw new AppError(
        409,
        'TRANSICAO_INVALIDA',
        `Não é possível ${regra.rotulo} uma vistoria com status "${atual.status}".`,
      );
    }

    const extras = typeof opts.campos === 'function' ? opts.campos(atual) : (opts.campos ?? {});
    if (opts.conferir) await opts.conferir(tx, atual, extras);
    await liberarMudancaDeStatus(tx);
    const [nova] = await tx<VistoriaRow[]>`
      UPDATE vistoria SET ${tx({ ...extras, status: r.para })}
      WHERE idvistoria = ${opts.idvistoria}
      RETURNING *
    `;
    await registrarEvento(tx, {
      idvistoria: opts.idvistoria,
      acao: opts.acao,
      de: atual.status,
      para: r.para,
      ator: opts.ator,
      motivo,
    });
    if (opts.depois) await opts.depois(tx, nova);
    return nova;
  });
  // E2: e-mails da ação, depois do commit e fora da requisição
  aposAcao(opts.acao, opts.idvistoria, motivo, opts.ator.sub);
  return nova;
}

/**
 * D2: cancela as vistorias do imóvel que ainda não começaram (usado ao excluir o imóvel),
 * com evento `cancelar` no histórico. Roda dentro da transação de quem chama.
 */
export async function cancelarNaoIniciadas(
  tx: Executor,
  idimovel: number,
  ator: Ator | null,
  motivo: string,
): Promise<number> {
  const pendentes = await tx<VistoriaRow[]>`
    SELECT * FROM vistoria
    WHERE idimovel = ${idimovel} AND status IN (${STATUS.aguardandoAgendamento}, ${STATUS.agendada})
    FOR UPDATE`;
  if (pendentes.length === 0) return 0;
  await liberarMudancaDeStatus(tx);
  for (const v of pendentes) {
    await tx`UPDATE vistoria SET status = ${STATUS.cancelada} WHERE idvistoria = ${v.idvistoria}`;
    await registrarEvento(tx, { idvistoria: v.idvistoria, acao: 'cancelar', de: v.status, para: STATUS.cancelada, ator, motivo });
  }
  return pendentes.length;
}

/**
 * Cria uma vistoria (status "Aguardando Agendamento") com o evento de criação.
 * F4: `tipo` (entrega, periódica, saída) e motivo opcional, que vai para o histórico.
 * Recusa (409 VISTORIA_EM_ABERTO) se o imóvel já tem vistoria em aberto; o índice único da
 * migration 0009 garante a regra também com requisições simultâneas.
 */
export async function criarVistoria(
  ex: Executor,
  dados: { idimovel: number; idcliente: number; tipo?: TipoVistoria; motivo?: string | null },
  ator: Ator | null,
): Promise<VistoriaRow> {
  const [aberta] = await ex`
    SELECT idvistoria FROM vistoria
    WHERE idimovel = ${dados.idimovel} AND status <> ALL(${STATUS_FINAIS as string[]})
    LIMIT 1
  `;
  if (aberta) {
    throw new AppError(
      409,
      'VISTORIA_EM_ABERTO',
      `Este imóvel já tem uma vistoria em aberto (#${aberta.idvistoria}). Conclua ou cancele antes de criar outra.`,
    );
  }
  const [v] = await ex<VistoriaRow[]>`
    INSERT INTO vistoria (idimovel, idcliente, status, tipo)
    VALUES (${dados.idimovel}, ${dados.idcliente}, ${STATUS.aguardandoAgendamento}, ${dados.tipo ?? 'entrega'})
    RETURNING *
  `;
  await registrarEvento(ex, {
    idvistoria: v.idvistoria,
    acao: 'criar',
    de: null,
    para: v.status,
    ator,
    motivo: dados.motivo?.trim() || null,
  });
  return v;
}

export interface EventoVistoria {
  id: number;
  acao: string;
  status_de: string | null;
  status_para: string;
  papel: string | null;
  nome: string | null;
  motivo: string | null;
  criado_em: Date;
}

/** Linha do tempo da vistoria, da mais antiga para a mais recente, com o nome de quem agiu. */
export async function listarEventos(idvistoria: number): Promise<EventoVistoria[]> {
  return db<EventoVistoria[]>`
    SELECT e.id, e.acao, e.status_de, e.status_para, e.papel, e.motivo, e.criado_em,
           COALESCE(f.nome, c.nome) AS nome
    FROM vistoria_evento e
    LEFT JOIN funcionario f ON f.id = e.usuario_id
    LEFT JOIN cliente c ON c.idcliente = e.usuario_id
    WHERE e.idvistoria = ${idvistoria}
    ORDER BY e.criado_em, e.id
  `;
}
