const { mascararCpf } = require("../domain/lgpd");
const { AppError } = require("../domain/erros");
const { STATUS, TIPOS_SOLICITAVEIS_PELO_CLIENTE } = require("../domain/vistoriaStatus");
const { transicionar, listarEventos, criarVistoria } = require("./transicao.service");
const { emTransacao } = require("../config/transacao");
const { aposAcao } = require("./notificacao.service");
const db = require('../config/db');

/**
 * F4: nova vistoria para um imóvel que já existe (periódica, de saída...).
 * Admin cria para qualquer imóvel e de qualquer tipo; o cliente solicita só para os próprios imóveis
 * e só os tipos de `TIPOS_SOLICITAVEIS_PELO_CLIENTE`. Uma vistoria em aberto por imóvel (409).
 * @param {any} ator @param {{ idimovel: number, tipo: any, motivo?: string }} dados
 */
async function novaParaImovel(ator, { idimovel, tipo, motivo }) {
  if (ator.papel === "cliente" && !TIPOS_SOLICITAVEIS_PELO_CLIENTE.includes(tipo)) {
    throw new AppError(400, "VALIDACAO", "Escolha vistoria periódica ou de saída.", { tipo: "Inválido." });
  }
  const nova = await emTransacao(async (tx) => {
    // trava o imóvel: duas solicitações simultâneas não criam duas vistorias
    const [imovel] = await tx`SELECT idimovel, idcliente FROM imovel WHERE idimovel = ${idimovel} FOR UPDATE`;
    if (!imovel || (ator.papel === "cliente" && Number(imovel.idcliente) !== Number(ator.sub))) {
      throw new AppError(404, "NAO_ENCONTRADO", "Imóvel não encontrado.");
    }
    return criarVistoria(tx, { idimovel: imovel.idimovel, idcliente: imovel.idcliente, tipo, motivo }, ator);
  });
  // E2: avisa o cliente (quando foi o admin que criou)
  if (ator.papel !== "cliente") aposAcao("criar", nova.idvistoria, null, ator.sub);
  return nova;
}

/** F4: todas as vistorias de um imóvel (admin), da mais recente para a mais antiga. */
async function listarDoImovel(idimovel) {
  return db`
    SELECT v.idvistoria, v.tipo, v.status, v.dataagendada, v.datahorainicio, v.datahorafim, v.idvistoriador,
           f.nome AS nomevistoriador,
           CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url
    FROM vistoria v
    LEFT JOIN funcionario f ON f.id = v.idvistoriador
    WHERE v.idimovel = ${idimovel}
    ORDER BY v.idvistoria DESC
  `;
}

/** Admin: todas as vistorias com cliente, imóvel, empreendimento e vistoriador (B7). */
async function listarTodas() {
  return db`
    SELECT
      v.idvistoria, v.idcliente, v.idimovel, v.idvistoriador, v.status, v.tipo,
      v.dataagendada, v.datahorainicio, v.datahorafim,
      CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url,
      c.nome AS nomecliente,
      i.descricao, i.bloco, i.numero,
      e.nome AS nomeempreendimento,
      f.nome AS nomevistoriador
    FROM vistoria v
    LEFT JOIN cliente c ON c.idcliente = v.idcliente
    LEFT JOIN imovel i ON i.idimovel = v.idimovel
    LEFT JOIN empreendimento e ON e.idempreendimento = i.idempreendimento
    LEFT JOIN funcionario f ON f.id = v.idvistoriador
    ORDER BY COALESCE(v.dataagendada, v.datahorainicio) DESC NULLS LAST, v.idvistoria DESC
  `;
}

async function buscarPorId(idvistoria) {
  const id = Number(idvistoria);
  if (Number.isNaN(id)) {
    const err = new Error("ID inválido.");
    err.statusCode = 400;
    throw err;
  }

  const [vistoria] = await db`
    SELECT 
      v.*,
      CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url,

      -- F2: motivo da última rejeição / pedido de revisão (o vistoriador vê o que corrigir)
      (SELECT e.motivo FROM vistoria_evento e
        WHERE e.idvistoria = v.idvistoria AND e.acao IN ('rejeitar', 'pedirRevisao')
        ORDER BY e.id DESC LIMIT 1) AS motivo_revisao,

      -- dados do imóvel
      i.observacoes,
      i.descricao,
      i.bloco,
      i.numero,
      (SELECT count(*)::int FROM vistoria vf
        WHERE vf.idimovel = i.idimovel AND vf.status = 'Vistoria Finalizada') AS vistoriasrealizadas,

      -- dados do empreendimento
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS anexos,
      e.nome AS nomeempreendimento,
      e.cidade,
      e.estado,
      e.cep,
      e.rua,

      -- dados do cliente
      c.nome AS nomecliente,
      c.cpf AS cpfcliente,

      -- nome do vistoriador (vem de funcionario)
      f.nome AS nomevistoriador

    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    JOIN cliente c ON i.idcliente = c.idcliente
    JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    LEFT JOIN funcionario f ON v.idvistoriador = f.id

    WHERE v.idvistoria = ${id}
    LIMIT 1
  `;

  return vistoria;
}


async function buscarPorIdComAcesso(idvistoria, usuario) {
  const vistoria = await buscarPorId(idvistoria);
  if (!vistoria) return null;

  // Admin vê tudo
  if (usuario?.papel === "admin") return vistoria;

  // Cliente só vê as dele
  if (usuario?.papel === "cliente") {
    return Number(vistoria.idcliente) === Number(usuario.sub) ? vistoria : null;
  }

  // Vistoriador (S11: vê o CPF do cliente mascarado)
  if (usuario?.papel === "vistoriador") {
    vistoria.cpfcliente = mascararCpf(vistoria.cpfcliente);
    // se já for dele
    if (Number(vistoria.idvistoriador) === Number(usuario.sub)) return vistoria;

    // se estiver disponível (sem vistoriador)
    if (
      vistoria.idvistoriador == null &&
      vistoria.status === STATUS.agendada
    ) {
      return vistoria;
    }
    return null;
  }
  return null;
}

/**
 * NOVO - Cliente lista TODAS as vistorias dele
 */
async function listarMinhas(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) {
    const err = new Error('ID inválido.');
    err.statusCode = 400;
    throw err;
  }

  return db`
    SELECT
      v.*,
      CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url,
      i.descricao, i.bloco, i.numero,
      e.nome AS nomeempreendimento
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE v.idcliente = ${id}
    ORDER BY v.idvistoria DESC
  `;
}

/**
 * NOVO - Vistoriador lista vistorias atribuídas a ele
 */
async function listarMinhasVistoriador(idvistoriador) {
  const idv = Number(idvistoriador);
  if (Number.isNaN(idv)) {
    const err = new Error('ID inválido.');
    err.statusCode = 400;
    throw err;
  }
  return db`
    SELECT
      v.idvistoria,
      v.status,
      v.tipo,
      v.dataagendada,
      v.datahorainicio,
      v.datahorafim,
      v.idvistoriador,
      i.idimovel,
      i.descricao,
      i.bloco,
      i.numero,
      e.nome AS nomeempreendimento,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS imagemempreendimento,
      c.nome AS nomecliente
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    LEFT JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    JOIN cliente c ON v.idcliente = c.idcliente
    WHERE v.idvistoriador = ${idv}
    ORDER BY v.idvistoria DESC
  `;
}

/** F5: duas vistorias do mesmo vistoriador precisam de pelo menos este intervalo entre os horários. */
const INTERVALO_MINIMO_HORAS = 2;
/** Namespace do advisory lock da agenda do vistoriador (F5). */
const LOCK_AGENDA_VISTORIADOR = 5005;

/**
 * F5: recusa (409) se o vistoriador já tem outra vistoria ativa a menos de 2 h do horário.
 * Trava por vistoriador (advisory lock da transação) para duas atribuições simultâneas não passarem juntas.
 * @param {any} tx @param {number} idvistoria @param {number | null} idvistoriador @param {Date | null} data
 */
async function conferirConflitoDeHorario(tx, idvistoria, idvistoriador, data) {
  if (idvistoriador == null || data == null) return;
  await tx`SELECT pg_advisory_xact_lock(${LOCK_AGENDA_VISTORIADOR}::int, ${Number(idvistoriador)}::int)`;
  const [conflito] = await tx`
    SELECT v.idvistoria, v.dataagendada
    FROM vistoria v
    WHERE v.idvistoriador = ${idvistoriador}
      AND v.idvistoria <> ${idvistoria}
      AND v.status IN (${STATUS.agendada}, ${STATUS.emAndamento})
      AND v.dataagendada IS NOT NULL
      AND abs(extract(epoch FROM (v.dataagendada - ${data}::timestamptz))) < ${INTERVALO_MINIMO_HORAS * 3600}
    LIMIT 1
  `;
  if (conflito) {
    throw new AppError(
      409,
      "CONFLITO_DE_HORARIO",
      `O vistoriador já tem a vistoria #${conflito.idvistoria} a menos de ${INTERVALO_MINIMO_HORAS} h deste horário.`,
    );
  }
}

/** Confere que o id é de um vistoriador ativo (400 se não for). */
async function garantirVistoriadorAtivo(idvistoriador) {
  const [f] = await db`
    SELECT 1 FROM usuario WHERE id = ${idvistoriador} AND papel = 'vistoriador' AND ativo`;
  if (!f) throw new AppError(400, "VALIDACAO", "Vistoriador inválido ou inativo.", { idvistoriador: "Inválido." });
}

/** Conflito de horário com os valores que ficarão gravados (novos ou atuais). */
const conferirHorario = (tx, atual, novos) =>
  conferirConflitoDeHorario(
    tx,
    atual.idvistoria,
    "idvistoriador" in novos ? novos.idvistoriador : atual.idvistoriador,
    "dataagendada" in novos ? novos.dataagendada : atual.dataagendada,
  );

/** Monta o timestamp do agendamento (fuso -03:00) e exige data futura. */
function dataDoAgendamento({ dataagendada, horaagendada }) {
  const hora = String(horaagendada).length === 5 ? `${horaagendada}:00` : String(horaagendada);
  const ts = `${dataagendada}T${hora}-03:00`;
  const dt = new Date(ts);
  if (Number.isNaN(dt.getTime())) throw new AppError(400, "VALIDACAO", "Data/hora inválida.");
  if (dt.getTime() <= Date.now()) throw new AppError(400, "VALIDACAO", "Escolha uma data e hora no futuro.");
  return dt;
}

/** F1: cliente dono agenda (Aguardando Agendamento → Agendada). */
async function agendar(idvistoria, ator, dados) {
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "agendar",
    ator,
    campos: { dataagendada: dataDoAgendamento(dados) },
    conferir: conferirHorario,
  });
}

/**
 * Admin corrige dados da vistoria. F1: o status NÃO muda por aqui (só pelas ações da máquina de estados).
 */
async function atualizar(idvistoria, payload) {
  const id = Number(idvistoria);
  const [atual] = await db`SELECT * FROM vistoria WHERE idvistoria = ${id}`;
  if (!atual) return null;

  const { dataagendada, datahorainicio, datahorafim, condicoesclimaticas, imprevistos, observacoes, observacoesgerais } =
    payload;

  await db`
    UPDATE vistoria SET
      dataagendada = ${dataagendada ?? atual.dataagendada},
      datahorainicio = ${datahorainicio ?? atual.datahorainicio},
      datahorafim = ${datahorafim ?? atual.datahorafim},
      condicoesclimaticas = ${condicoesclimaticas ?? atual.condicoesclimaticas},
      imprevistos = ${imprevistos ?? atual.imprevistos},
      observacoes = ${observacoes ?? observacoesgerais ?? atual.observacoes}
    WHERE idvistoria = ${id}
  `;
  return true;
}

async function deletar(idvistoria) {
  const id = Number(idvistoria);
  if (Number.isNaN(id)) {
    const err = new Error('ID inválido.');
    err.statusCode = 400;
    throw err;
  }

  const deletados = await db`
    DELETE FROM vistoria
    WHERE idvistoria = ${id}
    RETURNING *
  `;

  return deletados.length > 0;
}

/**
 * F1: vistoriador inicia (Agendada → Em Andamento). Se a vistoria estava no pool, ele a assume.
 * Chamar de novo numa vistoria que já é dele e está em andamento só devolve a vistoria (sem novo evento).
 */
async function iniciar(idvistoria, ator) {
  const id = Number(idvistoria);
  const [atual] = await db`SELECT * FROM vistoria WHERE idvistoria = ${id}`;
  if (atual && atual.status === STATUS.emAndamento && Number(atual.idvistoriador) === Number(ator.sub)) {
    return atual;
  }
  return transicionar({
    idvistoria: id,
    acao: "iniciar",
    ator,
    campos: (v) => ({
      idvistoriador: v.idvistoriador ?? ator.sub,
      datahorainicio: v.datahorainicio ?? new Date(),
    }),
  });
}

/**
 * Cliente - pendentes agendamento
 */
async function pendentesAgendamentoCliente(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) {
    const err = new Error('ID inválido.');
    err.statusCode = 400;
    throw err;
  }

  return db`
    SELECT v.*, CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url, i.descricao, i.bloco, i.numero, e.nome AS nomeempreendimento
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE v.idcliente = ${id}
      AND v.status = 'Aguardando Agendamento da Vistoria'
  `;
}

async function pendentesValidacaoCliente(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) {
    const err = new Error('ID inválido.');
    err.statusCode = 400;
    throw err;
  }

  return db`
    SELECT v.idvistoria, v.tipo, CASE WHEN v.relatorio_arquivo IS NOT NULL THEN '/vistorias/' || v.idvistoria || '/relatorio' END AS relatorio_url, v.status,
      i.idimovel, i.descricao, i.bloco, i.numero,
      e.nome AS nomeempreendimento, e.anexos AS imagemempreendimento
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE v.idcliente = ${id}
      AND v.status = 'Aguardando Validação'
  `;
}


async function aguardandoValidacaoCliente(idcliente) {
  const id = Number(idcliente);
  if (Number.isNaN(id)) {
    const err = new Error('ID inválido.');
    err.statusCode = 400;
    throw err;
  }

  return db`
    SELECT
      v.idvistoria,
      v.idimovel,
      v.tipo,
      i.descricao,
      i.bloco,
      i.numero,
      e.nome AS nomeempreendimento
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE v.idcliente = ${id}
      AND v.status = 'Aguardando Validação'
    ORDER BY v.idvistoria DESC
  `;
}

/** F1: cliente dono valida o relatório (Aguardando Validação → Validada). */
async function validar(idvistoria, ator) {
  return transicionar({ idvistoria: Number(idvistoria), acao: "validar", ator });
}

/** F3: cliente dono, vistoriador da vistoria ou admin muda a data antes do início (Agendada → Agendada). */
async function reagendar(idvistoria, ator, dados) {
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "reagendar",
    ator,
    motivo: dados.motivo,
    // E2: data nova → o lembrete de 24 h vale de novo
    campos: { dataagendada: dataDoAgendamento(dados), lembrete_enviado_em: null },
    conferir: conferirHorario,
  });
}

/**
 * F2: cliente rejeita com motivo. Volta para "Em Revisão" (o vistoriador corrige e reenvia) até
 * MAX_REVISOES vezes; a rejeição seguinte vai para "Em Análise do Admin".
 */
async function rejeitar(idvistoria, ator, motivo) {
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "rejeitar",
    ator,
    motivo,
    campos: (v) => ({ revisoes: (v.revisoes ?? 0) + 1 }),
  });
}

/**
 * F2: admin manda de volta para revisão; pode trocar o vistoriador (`idvistoriador`).
 * @param {number} idvistoria @param {any} ator @param {{ motivo?: string, idvistoriador?: number }} dados
 */
async function pedirRevisao(idvistoria, ator, { motivo, idvistoriador }) {
  if (idvistoriador) await garantirVistoriadorAtivo(idvistoriador);
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "pedirRevisao",
    ator,
    motivo,
    campos: idvistoriador ? { idvistoriador } : {},
  });
}

/**
 * F5 (DEC-2): admin atribui ou troca o vistoriador antes do início; `null` devolve a vistoria ao pool.
 * Conflito de horário (mesmo vistoriador, menos de 2 h) → 409.
 * @param {number} idvistoria @param {any} ator @param {{ idvistoriador: number | null, motivo?: string }} dados
 */
async function atribuir(idvistoria, ator, { idvistoriador, motivo }) {
  if (idvistoriador != null) await garantirVistoriadorAtivo(idvistoriador);
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "atribuir",
    ator,
    motivo,
    campos: { idvistoriador },
    conferir: async (tx, atual, novos) => {
      if (Number(atual.idvistoriador ?? 0) === Number(idvistoriador ?? 0)) {
        throw new AppError(
          409,
          "SEM_MUDANCA",
          idvistoriador == null ? "A vistoria já está sem vistoriador." : "Este vistoriador já está atribuído.",
        );
      }
      await conferirHorario(tx, atual, novos);
    },
  });
}

/** F2: admin encerra com parecer (Em Análise do Admin → Finalizada). */
async function encerrar(idvistoria, ator, motivo) {
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "encerrar",
    ator,
    motivo,
    campos: (v) => ({ datahorafim: v.datahorafim ?? new Date() }),
  });
}

/** F1: vistoriador da vistoria finaliza (Validada → Finalizada). */
async function finalizar(idvistoria, ator) {
  return transicionar({
    idvistoria: Number(idvistoria),
    acao: "finalizar",
    ator,
    campos: (v) => ({ datahorafim: v.datahorafim ?? new Date() }),
  });
}

/** F1/F7: admin cancela antes do início, com motivo (→ Vistoria Cancelada). */
async function cancelar(idvistoria, ator, motivo) {
  return transicionar({ idvistoria: Number(idvistoria), acao: "cancelar", ator, motivo });
}

/** D5: linha do tempo, para quem pode ver a vistoria. */
async function eventos(idvistoria, usuario) {
  const v = await buscarPorIdComAcesso(idvistoria, usuario);
  return v ? listarEventos(Number(idvistoria)) : null;
}

// Vistorias disponíveis para qualquer vistoriador assumir
async function listarDisponiveisVistoriador() {
  return db`
    SELECT
      v.idvistoria,
      v.status,
      v.tipo,
      v.dataagendada,
      v.datahorainicio,
      v.datahorafim,
      v.idvistoriador,
      i.idimovel,
      i.descricao,
      i.bloco,
      i.numero,
      e.nome AS nomeempreendimento,
      CASE
        WHEN e.anexos IS NULL OR e.anexos = '' THEN NULL
        ELSE ('empreendimentos/' || e.anexos)
      END AS imagemempreendimento
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    LEFT JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    WHERE v.status = 'Vistoria Agendada'
      AND v.idvistoriador IS NULL
    ORDER BY v.dataagendada ASC NULLS LAST, v.idvistoria DESC
  `;
}

module.exports = {
  novaParaImovel,
  listarDoImovel,
  listarTodas,
  buscarPorId,
  buscarPorIdComAcesso,

  listarMinhas,
  listarMinhasVistoriador,
  listarDisponiveisVistoriador,

  agendar,
  atualizar,
  deletar,
  iniciar,

  pendentesAgendamentoCliente,
  pendentesValidacaoCliente,
  validar,
  aguardandoValidacaoCliente,

  reagendar,
  rejeitar,
  finalizar,
  cancelar,
  pedirRevisao,
  encerrar,
  atribuir,
  eventos,
};
