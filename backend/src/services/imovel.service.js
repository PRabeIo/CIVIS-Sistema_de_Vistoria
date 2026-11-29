const db = require('../config/db');
const { AppError } = require('../domain/erros');
const { criarVistoria, cancelarNaoIniciadas } = require('./transicao.service');
const { aposAcao } = require('./notificacao.service');

function badRequest(msg) {
  const err = new Error(msg);
  err.statusCode = 400;
  return err;
}


/**
 * Cria um imóvel e imediatamente cria uma vistoria vinculada a ele
 * com status "Aguardando Agendamento da Vistoria".
 */
/** @param {any} dados @param {{ sub: number, papel: any } | null} [ator] quem criou (vai para o histórico) */
async function criarImovelComVistoria({ descricao, bloco, numero, idcliente, idempreendimento }, ator = null) {
  // F4: a vistoria criada junto com o imóvel é a de entrega
  if (!descricao || !numero || !idcliente || !idempreendimento) {
    throw badRequest('Campos obrigatórios faltando.');
  }

  const idClienteNum = Number(idcliente);
  const idEmpreendimentoNum = Number(idempreendimento);

  if (Number.isNaN(idClienteNum) || Number.isNaN(idEmpreendimentoNum)) {
    throw badRequest('IDs inválidos.');
  }

  const criado = await db.begin(async (tx) => {
    // D2: não cadastra imóvel em empreendimento ou para cliente excluído
    const [ok] = await tx`
      SELECT 1 FROM empreendimento e, usuario u
      WHERE e.idempreendimento = ${idEmpreendimentoNum} AND e.excluido_em IS NULL
        AND u.id = ${idClienteNum} AND u.papel = 'cliente' AND u.excluido_em IS NULL`;
    if (!ok) throw new AppError(400, 'VALIDACAO', 'Empreendimento ou cliente inválido.');

    const [novoImovel] = await tx`
      INSERT INTO imovel (
        descricao, bloco, numero, idcliente, idempreendimento
      )
      VALUES (
        ${descricao}, ${bloco ?? null}, ${numero}, ${idClienteNum}, ${idEmpreendimentoNum}
      )
      RETURNING *
    `;

    // D5: a criação já entra no histórico da vistoria
    const novaVistoria = await criarVistoria(tx, { idimovel: novoImovel.idimovel, idcliente: idClienteNum }, ator);

    return { imovel: novoImovel, vistoria: novaVistoria };
  });
  aposAcao('criar', criado.vistoria.idvistoria, null, ator?.sub ?? null); // E2
  return criado;
}

async function listarPorEmpreendimento(empreendimentoid) {
  const id = Number(empreendimentoid);
  if (Number.isNaN(id)) throw badRequest('ID inválido.');

  const imoveis = await db`
    SELECT *
    FROM imovel
    WHERE idempreendimento = ${id} AND excluido_em IS NULL
    ORDER BY idimovel DESC
  `;
  return imoveis;
}

async function listarOrfaosSemVistoria(empreendimentoid) {
  const id = Number(empreendimentoid);
  if (Number.isNaN(id)) throw badRequest('ID inválido.');

  const imoveis = await db`
    SELECT *
    FROM imovel i
    WHERE i.idempreendimento = ${id} AND i.excluido_em IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM vistoria v
        WHERE v.idimovel = i.idimovel
      )
    ORDER BY i.idimovel DESC
  `;

  return imoveis;
}

async function listarTodosComDados() {
  const imoveis = await db`
    SELECT 
      i.idimovel, i.descricao, i.bloco, i.numero,
      e.nome AS nomeempreendimento,
      v.dataagendada,
      v.idvistoria, v.status, v.tipo,
      (SELECT count(*)::int FROM vistoria vc WHERE vc.idimovel = i.idimovel) AS total_vistorias,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS anexos
    FROM imovel i
    LEFT JOIN (
      -- F4: a mais recente de cada imóvel
      SELECT DISTINCT ON (idimovel) *
      FROM vistoria
      ORDER BY idimovel, idvistoria DESC
    ) v ON i.idimovel = v.idimovel
    LEFT JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE i.excluido_em IS NULL
    ORDER BY i.idimovel DESC
  `;
  return imoveis;
}

async function listarVistoriasDosImoveisDoCliente(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) throw badRequest('ID inválido.');

  const vistorias = await db`
    SELECT 
      v.idvistoria, v.status, v.tipo, v.dataagendada, v.datahorafim,
      i.idimovel, i.descricao, i.bloco, i.numero,
      e.nome AS nomeempreendimento,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS anexos
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    LEFT JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE v.idcliente = ${id}
    ORDER BY v.dataagendada DESC NULLS LAST, v.idvistoria DESC
  `;

  return vistorias;
}

async function atualizarImovel(idimovel, { descricao, bloco, numero, idempreendimento }) {
  const id = Number(idimovel);
  if (Number.isNaN(id)) throw badRequest('ID do imóvel inválido.');

  const [imovelExistente] = await db`
    SELECT * FROM imovel WHERE idimovel = ${id} AND excluido_em IS NULL
  `;
  if (!imovelExistente) return null;

  const novoEmpreendimento =
    idempreendimento !== undefined && idempreendimento !== null
      ? Number(idempreendimento)
      : imovelExistente.idempreendimento;

  if (Number.isNaN(novoEmpreendimento)) throw badRequest('idempreendimento inválido.');

  const [atualizado] = await db`
    UPDATE imovel SET
      descricao = ${descricao ?? imovelExistente.descricao},
      bloco = ${bloco ?? imovelExistente.bloco},
      numero = ${numero ?? imovelExistente.numero},
      idempreendimento = ${novoEmpreendimento}
    WHERE idimovel = ${id}
    RETURNING *
  `;

  return atualizado;
}

async function listarDisponiveisParaAgendamento(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) throw badRequest('ID inválido.');

  const imoveis = await db`
    SELECT DISTINCT 
      v.idvistoria,
      i.idimovel, 
      i.descricao, 
      i.bloco, 
      i.numero,
      e.nome AS nomeempreendimento,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS imagemempreendimento
    FROM imovel i
    JOIN vistoria v ON i.idimovel = v.idimovel
    JOIN cliente c ON v.idcliente = c.idcliente
    LEFT JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE c.idcliente = ${id}
      AND v.status = 'Aguardando Agendamento da Vistoria'
    ORDER BY i.idimovel DESC
  `;

  return imoveis;
}

async function listarMeusImoveis(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) throw badRequest('ID inválido.');

  return db`
    SELECT
      i.idimovel,
      i.descricao,
      i.bloco,
      i.numero,
      i.observacoes,
      -- D4: calculada (vistorias finalizadas do imóvel)
      (SELECT count(*)::int FROM vistoria vf
        WHERE vf.idimovel = i.idimovel AND vf.status = 'Vistoria Finalizada') AS vistoriasrealizadas,

      e.idempreendimento,
      e.nome AS nomeempreendimento,
      e.cidade,
      e.estado,
      e.cep,
      e.rua,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS anexos_empreendimento,

      v.idvistoria AS idvistoria_atual,
      v.status AS status_vistoria,
      v.tipo AS tipo_vistoria,
      (SELECT count(*)::int FROM vistoria vc WHERE vc.idimovel = i.idimovel) AS total_vistorias,
      v.dataagendada,
      v.datahorainicio,
      v.datahorafim,
      CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url
    FROM imovel i
    LEFT JOIN empreendimento e ON e.idempreendimento = i.idempreendimento
    LEFT JOIN LATERAL (
      SELECT vv.*
      FROM vistoria vv
      WHERE vv.idimovel = i.idimovel
      ORDER BY vv.idvistoria DESC
      LIMIT 1
    ) v ON TRUE
    WHERE i.idcliente = ${id} AND i.excluido_em IS NULL
    ORDER BY i.idimovel DESC
  `;
}

async function buscarMeuImovelPorId(idcliente, idimovel) {
  const idc = Number(idcliente);
  const idi = Number(idimovel);

  if (Number.isNaN(idc) || Number.isNaN(idi)) throw badRequest('ID inválido.');

  const [row] = await db`
    SELECT
      i.*,
      e.nome AS nomeempreendimento,
      e.cidade,
      e.estado,
      e.cep,
      e.rua,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS anexos_empreendimento,

      v.idvistoria AS idvistoria_atual,
      v.status AS status_vistoria,
      v.tipo AS tipo_vistoria,
      (SELECT count(*)::int FROM vistoria vc WHERE vc.idimovel = i.idimovel) AS total_vistorias,
      v.dataagendada,
      v.datahorainicio,
      v.datahorafim,
      CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url,
      v.idvistoriador
    FROM imovel i
    LEFT JOIN empreendimento e ON e.idempreendimento = i.idempreendimento
    LEFT JOIN LATERAL (
      SELECT vv.*
      FROM vistoria vv
      WHERE vv.idimovel = i.idimovel
      ORDER BY vv.idvistoria DESC
      LIMIT 1
    ) v ON TRUE
    WHERE i.idimovel = ${idi}
      AND i.idcliente = ${idc}
      AND i.excluido_em IS NULL
    LIMIT 1
  `;

  return row;
}

/** Admin: um imóvel com o nome do empreendimento e do cliente. */
async function buscarPorId(idimovel) {
  const [row] = await db`
    SELECT i.*, e.nome AS nomeempreendimento, c.nome AS nomecliente
    FROM imovel i
    LEFT JOIN empreendimento e ON e.idempreendimento = i.idempreendimento
    LEFT JOIN cliente c ON c.idcliente = i.idcliente
    WHERE i.idimovel = ${idimovel} AND i.excluido_em IS NULL
  `;
  return row;
}

/**
 * B6 + D2: exclusão lógica do imóvel. As vistorias que ainda não começaram (aguardando agendamento ou
 * agendadas) são canceladas, com evento no histórico; se alguma já começou e não terminou, responde
 * 409 (conclua ou decida a vistoria antes). Vistorias antigas continuam visíveis no histórico.
 * @param {number} idimovel @param {{ sub: number, papel: any } | null} [ator]
 */
async function deletarImovel(idimovel, ator = null) {
  return db.begin(async (tx) => {
    const [imovel] = await tx`
      SELECT idimovel FROM imovel WHERE idimovel = ${idimovel} AND excluido_em IS NULL FOR UPDATE`;
    if (!imovel) return false;

    const [emCurso] = await tx`
      SELECT 1 FROM vistoria
      WHERE idimovel = ${idimovel}
        AND status NOT IN ('Aguardando Agendamento da Vistoria', 'Vistoria Agendada',
                           'Vistoria Finalizada', 'Vistoria Cancelada')
      LIMIT 1`;
    if (emCurso) {
      throw new AppError(
        409,
        'VISTORIA_EM_ABERTO',
        'Este imóvel tem vistoria em andamento. Conclua ou cancele a vistoria antes de excluir o imóvel.',
      );
    }

    await cancelarNaoIniciadas(tx, idimovel, ator, 'Imóvel excluído.');
    await tx`UPDATE imovel SET excluido_em = now() WHERE idimovel = ${idimovel}`;
    return true;
  });
}

module.exports = {
  buscarPorId,
  deletarImovel,
  criarImovelComVistoria,
  listarPorEmpreendimento,
  listarOrfaosSemVistoria,
  listarTodosComDados,
  listarVistoriasDosImoveisDoCliente,
  atualizarImovel,
  listarDisponiveisParaAgendamento,
  listarMeusImoveis,
  buscarMeuImovelPorId,
};
