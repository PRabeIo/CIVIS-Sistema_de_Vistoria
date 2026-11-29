// T3: convertido para TypeScript.
import db from '../config/db';
import { emTransacao } from '../config/transacao';
import { AppError } from '../domain/erros';

export interface Empreendimento {
  idempreendimento: number;
  nome: string;
  construtora: string | null;
  estado: string | null;
  cidade: string | null;
  cep: string | null;
  rua: string | null;
  anexos: string | null;
  excluido_em: Date | null;
}

/** Campos enviados no cadastro/edição (null ou ausente = não informado). */
export type DadosEmpreendimento = { [K in 'nome' | 'construtora' | 'estado' | 'cidade' | 'cep' | 'rua' | 'anexos']?: string | null };
type Id = number | string;

export async function criar({ nome, construtora, estado, cidade, cep, rua, anexos }: DadosEmpreendimento) {
  const [empreendimento] = await db<Empreendimento[]>`
    INSERT INTO empreendimento (nome, construtora, estado, cidade, cep, rua, anexos)
    VALUES (${nome ?? null}, ${construtora ?? null}, ${estado ?? null}, ${cidade ?? null}, ${cep ?? null}, ${rua ?? null}, ${anexos ?? null})
    RETURNING *
  `;
  return empreendimento;
}

export async function listar() {
  const empreendimentos = await db<Empreendimento[]>`
    SELECT * FROM empreendimento WHERE excluido_em IS NULL ORDER BY idempreendimento DESC
  `;
  return empreendimentos;
}

export async function buscarPorId(id: Id): Promise<Empreendimento | undefined> {
  const [empreendimento] = await db<Empreendimento[]>`
    SELECT * FROM empreendimento WHERE idempreendimento = ${id} AND excluido_em IS NULL
  `;
  return empreendimento; // pode vir undefined
}

export async function listarImoveisDoEmpreendimento(idEmpreendimento: Id) {
  const imoveis = await db`
    SELECT
      i.*,
      -- D4: calculada (vistorias finalizadas do imóvel)
      (SELECT count(*)::int FROM vistoria vf
        WHERE vf.idimovel = i.idimovel AND vf.status = 'Vistoria Finalizada') AS vistoriasrealizadas,

      v.idvistoria       AS idvistoria_atual,
      v.status           AS status_vistoria,
      v.observacoes      AS observacoes_vistoria,
      v.dataagendada     AS dataagendada_vistoria,
      v.datahorainicio   AS datahorainicio_vistoria,
      v.datahorafim      AS datahorafim_vistoria

    FROM imovel i
    LEFT JOIN LATERAL (
      SELECT idvistoria, status, observacoes, dataagendada, datahorainicio, datahorafim
      FROM vistoria
      WHERE idimovel = i.idimovel
      ORDER BY idvistoria DESC
      LIMIT 1
    ) v ON true

    WHERE i.idempreendimento = ${idEmpreendimento} AND i.excluido_em IS NULL
    ORDER BY i.idimovel DESC
  `;

  return imoveis;
}

export async function atualizar(id: Id, { nome, construtora, estado, cidade, cep, rua, anexos }: DadosEmpreendimento) {
  const existente = await buscarPorId(id);
  if (!existente) return null;

  await db`
    UPDATE empreendimento SET
      nome = ${nome ?? existente.nome},
      construtora = ${construtora ?? existente.construtora},
      estado = ${estado ?? existente.estado},
      cidade = ${cidade ?? existente.cidade},
      cep = ${cep ?? existente.cep},
      rua = ${rua ?? existente.rua},
      anexos = ${anexos ?? existente.anexos}
    WHERE idempreendimento = ${id}
  `;

  return true;
}

/** D2: exclusão lógica; 409 se ainda há imóveis ativos no empreendimento. */
export async function deletar(id: Id): Promise<boolean> {
  return emTransacao(async (tx) => {
    const [emp] = await tx`
      SELECT idempreendimento FROM empreendimento
      WHERE idempreendimento = ${id} AND excluido_em IS NULL
      FOR UPDATE`;
    if (!emp) return false;
    const [imovel] = await tx`
      SELECT 1 FROM imovel WHERE idempreendimento = ${id} AND excluido_em IS NULL LIMIT 1`;
    if (imovel) {
      throw new AppError(
        409,
        'EMPREENDIMENTO_COM_IMOVEIS',
        'Este empreendimento ainda tem imóveis. Exclua os imóveis antes de excluir o empreendimento.',
      );
    }
    await tx`UPDATE empreendimento SET excluido_em = now() WHERE idempreendimento = ${id}`;
    return true;
  });
}

