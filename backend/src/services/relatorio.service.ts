// Relatório da vistoria.
// D3: o formulário do vistoriador (cômodos, estados, observações) fica em `vistoria_comodo` e as fotos
// no storage privado (`vistoria_foto`). O PDF é derivado desses dados e pode ser regerado.
// R1: cada PDF é uma versão em `relatorio` (hash SHA-256); `vistoria.relatorio_arquivo` aponta a atual.
// D4: condições climáticas, imprevistos e observações gerais entram no relatório.
import { createHash, randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import db from '../config/db';
import { logger } from '../config/logger';
import { emTransacao, type Executor } from '../config/transacao';
import { AppError } from '../domain/erros';
import { sanitizarTextoParaIA } from '../domain/textoIA';
import { STATUS, verificarTransicao, type Ator, type StatusVistoria } from '../domain/vistoriaStatus';
import { gerarRelatorioIA } from './relatorioAI.service';
import * as storage from './storage.service';
import { registrarEvento, transicionar } from './transicao.service';

const CAMPOS = [
  { key: 'Estrutura', label: 'Estrutura' },
  { key: 'Pintura', label: 'Pintura' },
  { key: 'InstalacaoEletrica', label: 'Instalação Elétrica' },
  { key: 'InstalacaoHidraulica', label: 'Instalação Hidráulica' },
  { key: 'Piso', label: 'Piso' },
  { key: 'Telhado', label: 'Telhado' },
] as const;

const COMODO_LABEL: Record<string, string> = {
  quartos: 'Quartos',
  banheiros: 'Banheiros',
  sala: 'Sala',
  cozinha: 'Cozinha',
  varanda: 'Varanda',
};

export const COMODOS = Object.keys(COMODO_LABEL);

/** Status em que o admin pode regerar o PDF (há relatório e o vistoriador não está corrigindo). */
const STATUS_REGERAVEIS: readonly StatusVistoria[] = [
  STATUS.aguardandoValidacao,
  STATUS.validada,
  STATUS.finalizada,
  STATUS.emAnaliseAdmin,
];

/** Dados de um cômodo no formato do formulário (`Quantidade`, um campo por item, `observacoes`). */
type DadosComodo = Record<string, unknown> & { Quantidade?: unknown; observacoes?: unknown };
export type Comodos = Record<string, DadosComodo | undefined>;
export interface DadosGerais {
  condicoesclimaticas?: string;
  imprevistos?: string;
  observacoes?: string;
}
interface Foto {
  buffer: Buffer;
  mimetype: string;
}
interface ArquivoEnviado extends Foto {
  fieldname: string;
}
// TODO(ts): tipar o JSON devolvido pela IA (relatorioAI.service ainda é JS)
type RelatorioIA = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface Detalhes {
  status: StatusVistoria;
  idvistoriador: number | null;
  datahorainicio: Date | null;
  assinatura: Buffer | null;
  cep: string | null;
  nomeempreendimento: string | null;
  bloco: string | null;
  numero: string | null;
  nomevistoriador: string | null;
  condicoesclimaticas: string | null;
  imprevistos: string | null;
  observacoes: string | null;
}

function estadoParaSeveridade(estado: unknown): number | null {
  const s = String(estado || '').trim().toLowerCase();
  if (s === 'péssimo' || s === 'pessimo') return 3;
  if (s === 'ruim') return 2;
  if (s === 'razoável' || s === 'razoavel') return 1;
  if (s === 'bom' || s === 'excelente') return 0;
  return null;
}

function calcularSeveridadeComodo(dados: DadosComodo | undefined): number | null {
  let pior = 0;
  let temAlgum = false;
  for (const { key } of CAMPOS) {
    const sev = estadoParaSeveridade(dados?.[key]);
    if (sev === null) continue;
    temAlgum = true;
    if (sev > pior) pior = sev;
  }
  return temAlgum ? pior : null;
}

function filtrarComodosAtivos(comodos: Comodos): Record<string, DadosComodo> {
  const out: Record<string, DadosComodo> = {};
  for (const [k, v] of Object.entries(comodos || {})) {
    const qtd = String(v?.Quantidade ?? '').trim();
    if (v && qtd !== '' && qtd !== '0') out[k] = v;
  }
  return out;
}

/* --------- fallback simples se a IA falhar --------- */
function gerarTextoRelatorioSimples(comodosAtivos: Record<string, DadosComodo>, qtdFotos: Record<string, number>): string {
  let texto = '';
  for (const [nomeComodo, dados] of Object.entries(comodosAtivos)) {
    const label = COMODO_LABEL[nomeComodo] || nomeComodo;
    texto += `\nCÔMODO: ${label.toUpperCase()}\n`;
    texto += `• Quantidade: ${String(dados?.Quantidade ?? '').trim() || '-'}\n`;
    for (const { key, label: campoLabel } of CAMPOS) {
      const val = String(dados?.[key] || '').trim();
      if (val) texto += `• ${campoLabel}: ${val}.\n`;
    }
    const obs = String(dados?.observacoes || '').trim();
    if (obs) texto += `• Observações: ${obs}\n`;
    if (qtdFotos[nomeComodo]) texto += `• Registro fotográfico: ${qtdFotos[nomeComodo]} anexo(s).\n`;
    texto += '\n';
  }
  texto += `
CONCLUSÃO TÉCNICA:

Com base nas informações registradas durante a vistoria, o imóvel apresenta as condições descritas acima.
Recomenda-se a correção dos pontos observados e, quando necessário, avaliação por profissional habilitado.

Este relatório reflete o estado do imóvel no momento da vistoria.
`.trim();
  return texto;
}

/* --------- render do JSON da IA no PDF (omite seções vazias) --------- */
function escreverSecao(doc: PDFKit.PDFDocument, titulo: string, texto: unknown): void {
  const t = texto && String(texto).trim() ? String(texto).trim() : '';
  if (!t) return;
  doc.moveDown();
  doc.fontSize(13).text(titulo, { underline: true });
  doc.moveDown(0.5);
  doc.fontSize(11).text(t);
}

const textos = (itens: unknown): string[] =>
  Array.isArray(itens) ? itens.map((x) => String(x || '').trim()).filter(Boolean) : [];

function escreverLista(doc: PDFKit.PDFDocument, titulo: string, itens: unknown): void {
  const arr = textos(itens);
  if (arr.length === 0) return;
  doc.moveDown();
  doc.fontSize(13).text(titulo, { underline: true });
  doc.moveDown(0.5);
  doc.fontSize(11);
  for (const it of arr) doc.text(`• ${it}`);
}

function renderizarRelatorioIAPdf(doc: PDFKit.PDFDocument, rel: RelatorioIA): void {
  escreverSecao(doc, 'Resumo Executivo', rel.resumo_executivo);
  escreverSecao(doc, 'Introdução', rel.introducao);
  escreverSecao(doc, 'Metodologia', rel.metodologia);

  const lista: RelatorioIA[] = Array.isArray(rel.achados_por_comodo) ? rel.achados_por_comodo : [];
  if (lista.length > 0) {
    doc.addPage();
    doc.fontSize(13).text('Achados por Cômodo', { underline: true });
    doc.moveDown();
    for (const c of lista) {
      const nome = c?.comodo ? String(c.comodo).trim() : '';
      const qtd = c?.quantidade ? String(c.quantidade).trim() : '';
      const sev = Number.isFinite(c?.severidade) ? String(c.severidade) : '';
      if (nome) doc.fontSize(12).text(`Cômodo: ${nome}`);
      if (qtd) doc.fontSize(11).text(`Quantidade: ${qtd}`);
      if (sev) doc.fontSize(11).text(`Severidade: ${sev}`);
      doc.moveDown(0.25);

      const desc = c?.descricao_tecnica ? String(c.descricao_tecnica).trim() : '';
      if (desc) {
        doc.fontSize(11).text(desc);
        doc.moveDown(0.25);
      }
      for (const [rotulo, campo] of [
        ['Pontos de atenção:', 'pontos_atencao'],
        ['Recomendações:', 'recomendacoes'],
      ] as const) {
        const itens = textos(c?.[campo]);
        if (itens.length === 0) continue;
        doc.fontSize(11).text(rotulo);
        for (const p of itens) doc.text(`• ${p}`);
        doc.moveDown(0.25);
      }
      const refImg = c?.referencia_imagens ? String(c.referencia_imagens).trim() : '';
      if (refImg) {
        doc.fontSize(11).text(`Registro fotográfico: ${refImg}`);
        doc.moveDown(0.25);
      }
      doc.moveDown();
    }
  }

  escreverLista(doc, 'Não Conformidades', rel.nao_conformidades);
  escreverLista(doc, 'Recomendações Gerais', rel.recomendacoes_gerais);
  escreverSecao(doc, 'Conclusão', rel.conclusao);
  escreverSecao(doc, 'Observações', rel.observacoes);
}

// ---------------------------------------------------------------------------------------------
// D3: dados persistidos
// ---------------------------------------------------------------------------------------------

async function buscarDetalhes(idvistoria: number): Promise<Detalhes | undefined> {
  const [d] = await db<Detalhes[]>`
    SELECT v.status, v.idvistoriador, v.datahorainicio, v.condicoesclimaticas, v.imprevistos, v.observacoes,
           f.assinatura, f.nome AS nomevistoriador,
           e.cep, e.nome AS nomeempreendimento, i.bloco, i.numero
    FROM vistoria v
    JOIN imovel i ON v.idimovel = i.idimovel
    JOIN empreendimento e ON i.idempreendimento = e.idempreendimento
    LEFT JOIN funcionario f ON v.idvistoriador = f.id
    WHERE v.idvistoria = ${idvistoria}
  `;
  return d;
}

const EXTENSAO: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

/**
 * Envia as fotos novas ao storage (antes da transação: o storage não participa dela).
 * Devolve, por cômodo, as chaves gravadas.
 */
async function enviarFotos(idvistoria: number, arquivos: ArquivoEnviado[]): Promise<Record<string, { chave: string; tipo: string }[]>> {
  const porComodo: Record<string, { chave: string; tipo: string }[]> = {};
  for (const file of arquivos) {
    const comodo = file.fieldname?.match(/^anexos_(.+)$/)?.[1];
    if (!comodo || !COMODOS.includes(comodo)) continue;
    const chave = `fotos/vistoria-${idvistoria}/${randomUUID()}.${EXTENSAO[file.mimetype] || 'bin'}`;
    try {
      await storage.salvar(chave, file.buffer, file.mimetype);
    } catch (err) {
      logger.error({ err, idvistoria }, 'falha ao salvar foto da vistoria');
      throw new AppError(502, 'STORAGE_INDISPONIVEL', 'Não foi possível salvar as fotos agora. Tente novamente em instantes.');
    }
    (porComodo[comodo] ??= []).push({ chave, tipo: file.mimetype });
  }
  return porComodo;
}

/**
 * Grava o formulário: substitui os cômodos e os dados gerais enviados; as fotos de um cômodo só são
 * substituídas quando o envio traz fotos novas para ele (na revisão, não é preciso reenviar todas).
 */
export async function salvarDados(
  tx: Executor,
  idvistoria: number,
  comodos: Comodos,
  dadosGerais: DadosGerais,
  fotosNovas: Record<string, { chave: string; tipo: string }[]>,
): Promise<void> {
  await tx`DELETE FROM vistoria_comodo WHERE idvistoria = ${idvistoria}`;
  for (const [comodo, dados] of Object.entries(comodos)) {
    if (!dados || !COMODOS.includes(comodo)) continue;
    const estados: Record<string, string> = {};
    for (const { key } of CAMPOS) {
      const v = String(dados[key] ?? '').trim();
      if (v) estados[key] = v;
    }
    const obs = String(dados.observacoes ?? '').trim();
    await tx`
      INSERT INTO vistoria_comodo (idvistoria, comodo, quantidade, estados, observacoes)
      VALUES (${idvistoria}, ${comodo}, ${Number(dados.Quantidade) || 0}, ${tx.json(estados)}, ${obs || null})
    `;
  }

  for (const [comodo, fotos] of Object.entries(fotosNovas)) {
    await tx`DELETE FROM vistoria_foto WHERE idvistoria = ${idvistoria} AND comodo = ${comodo}`;
    for (const f of fotos) {
      await tx`INSERT INTO vistoria_foto (idvistoria, comodo, storage_chave, tipo)
               VALUES (${idvistoria}, ${comodo}, ${f.chave}, ${f.tipo})`;
    }
  }

  await tx`
    UPDATE vistoria SET
      condicoesclimaticas = ${dadosGerais.condicoesclimaticas ?? null},
      imprevistos = ${dadosGerais.imprevistos ?? null},
      observacoes = ${dadosGerais.observacoes ?? null}
    WHERE idvistoria = ${idvistoria}
  `;
}

/** Lê do banco o formulário no mesmo formato que o vistoriador envia. */
export async function carregarComodos(idvistoria: number): Promise<Comodos> {
  const linhas = await db<{ comodo: string; quantidade: number; estados: Record<string, string>; observacoes: string | null }[]>`
    SELECT comodo, quantidade, estados, observacoes FROM vistoria_comodo WHERE idvistoria = ${idvistoria}
  `;
  const out: Comodos = {};
  for (const l of linhas) {
    out[l.comodo] = { Quantidade: String(l.quantidade), ...l.estados, observacoes: l.observacoes ?? '' };
  }
  return out;
}

async function carregarFotos(idvistoria: number): Promise<Record<string, Foto[]>> {
  const linhas = await db<{ comodo: string; storage_chave: string; tipo: string }[]>`
    SELECT comodo, storage_chave, tipo FROM vistoria_foto WHERE idvistoria = ${idvistoria} ORDER BY id
  `;
  const out: Record<string, Foto[]> = {};
  for (const l of linhas) {
    const buffer = await storage.ler(l.storage_chave);
    if (buffer) (out[l.comodo] ??= []).push({ buffer, mimetype: l.tipo });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------------------------

async function montarPdf(
  d: Detalhes,
  comodosAtivos: Record<string, DadosComodo>,
  fotos: Record<string, Foto[]>,
  relatorioIA: RelatorioIA | null,
): Promise<Buffer> {
  // B12: a data do relatório é a do início da vistoria (não a da geração do PDF).
  const data = d.datahorainicio ? new Date(d.datahorainicio) : new Date();
  const fundoPath = path.join(__dirname, '..', 'assets', 'vistoria.png');

  const doc = new PDFDocument();
  const partes: Buffer[] = [];
  doc.on('data', (parte: Buffer) => partes.push(parte));
  const pronto = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
  });

  const desenharFundo = () => {
    if (fs.existsSync(fundoPath)) doc.image(fundoPath, 0, 0, { width: doc.page.width, height: doc.page.height });
  };
  desenharFundo();
  doc.on('pageAdded', desenharFundo);

  doc.moveDown(2);
  doc.fontSize(16).text('Relatório Técnico de Vistoria', { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`Data: ${data.toLocaleDateString('pt-BR')}`);
  doc.text(`Hora: ${data.toLocaleTimeString('pt-BR')}`);
  doc.text(`Local: ${d.nomeempreendimento} - Bloco ${d.bloco ?? '-'} Nº ${d.numero ?? '-'}`);
  doc.text(`Vistoriador: ${d.nomevistoriador ?? '-'}`);
  if (d.condicoesclimaticas) doc.text(`Condições climáticas: ${d.condicoesclimaticas}`);
  doc.moveDown();

  const qtdFotos = Object.fromEntries(Object.entries(fotos).map(([k, v]) => [k, v.length]));
  if (relatorioIA) renderizarRelatorioIAPdf(doc, relatorioIA);
  else doc.fontSize(11).text(gerarTextoRelatorioSimples(comodosAtivos, qtdFotos));

  // D4: texto do vistoriador sobre a visita (o original, não a versão limpa para a IA)
  escreverSecao(doc, 'Imprevistos durante a vistoria', d.imprevistos);
  escreverSecao(doc, 'Observações gerais do vistoriador', d.observacoes);

  for (const [comodo, imagens] of Object.entries(fotos)) {
    doc.addPage();
    doc.fontSize(14).text(`Imagens - ${COMODO_LABEL[comodo] || comodo}`, { align: 'center' });
    doc.moveDown();
    for (const img of imagens) {
      try {
        doc.image(img.buffer, { fit: [450, 300], align: 'center' });
        doc.moveDown();
      } catch {
        // imagem inválida/corrompida: ignora e segue com as demais
      }
    }
  }

  doc.addPage();
  // B12: assinatura opcional do vistoriador (cadastrada no perfil); sem ela, só o nome.
  if (d.assinatura) {
    try {
      doc.image(d.assinatura, { width: 120 });
    } catch {
      // imagem inválida: segue só com o nome
    }
  }
  doc.text(d.nomevistoriador ?? '');
  doc.text('Responsável Técnico');
  doc.end();
  return pronto;
}

/** Monta o PDF a partir do que está no banco/storage (IA com fallback). */
async function gerarPdfDosDados(idvistoria: number, d: Detalhes): Promise<{ pdf: Buffer; geradoPorIA: boolean }> {
  const comodosAtivos = filtrarComodosAtivos(await carregarComodos(idvistoria));
  const fotos = await carregarFotos(idvistoria);

  // S12: só a IA recebe a versão limpa do texto livre. S11: nenhum dado pessoal vai para a IA.
  const curto = (v: unknown) => sanitizarTextoParaIA(v, 150);
  const data = d.datahorainicio ? new Date(d.datahorainicio) : new Date();
  const comodosParaIA: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(comodosAtivos)) {
    comodosParaIA[k] = {
      comodo: COMODO_LABEL[k] || k,
      quantidade: String(v?.Quantidade ?? '').trim(),
      estados: Object.fromEntries(CAMPOS.map(({ key }) => [key, v?.[key] || null])),
      observacoes: sanitizarTextoParaIA(v?.observacoes),
      severidade: calcularSeveridadeComodo(v),
      fotos: { qtd: fotos[k]?.length || 0 },
    };
  }
  const contextIA = {
    dataVistoria: data.toLocaleDateString('pt-BR'),
    horaVistoria: data.toLocaleTimeString('pt-BR'),
    local: {
      empreendimento: curto(d.nomeempreendimento),
      cep: curto(d.cep),
      bloco: curto(d.bloco),
      numero: curto(d.numero),
    },
    condicoesClimaticas: curto(d.condicoesclimaticas),
    imprevistos: sanitizarTextoParaIA(d.imprevistos),
    observacoesGerais: sanitizarTextoParaIA(d.observacoes),
    comodos: comodosParaIA,
  };

  let relatorioIA: RelatorioIA | null = null;
  try {
    relatorioIA = await gerarRelatorioIA(contextIA);
  } catch (e) {
    // R4/risco 5: registra quando o fallback é usado
    logger.warn({ err: e, idvistoria }, 'IA indisponível: relatório com o texto padrão (fallback)');
  }
  return { pdf: await montarPdf(d, comodosAtivos, fotos, relatorioIA), geradoPorIA: Boolean(relatorioIA) };
}

/** S2: PDF só no storage privado, chave com UUID. B11: storage fora do ar → 502. */
async function enviarPdf(idvistoria: number, pdf: Buffer): Promise<string> {
  const chave = `relatorios/vistoria-${idvistoria}/${randomUUID()}.pdf`;
  try {
    await storage.salvar(chave, pdf, 'application/pdf');
  } catch (err) {
    logger.error({ err, idvistoria }, 'falha ao salvar o PDF da vistoria');
    throw new AppError(502, 'STORAGE_INDISPONIVEL', 'Não foi possível salvar o relatório agora. Tente novamente em instantes.');
  }
  return chave;
}

/** R1: grava a versão nova (número seguinte, hash) — dentro da transação que travou a vistoria. */
async function registrarVersao(
  tx: Executor,
  idvistoria: number,
  v: { chave: string; pdf: Buffer; geradoPorIA: boolean; ator: Ator },
): Promise<number> {
  const [{ versao }] = await tx<{ versao: number }[]>`
    SELECT COALESCE(MAX(versao), 0) + 1 AS versao FROM relatorio WHERE idvistoria = ${idvistoria}`;
  const sha256 = createHash('sha256').update(v.pdf).digest('hex');
  await tx`
    INSERT INTO relatorio (idvistoria, versao, storage_chave, sha256, gerado_por_ia, gerado_por)
    VALUES (${idvistoria}, ${versao}, ${v.chave}, ${sha256}, ${v.geradoPorIA}, ${v.ator.sub})
  `;
  return versao;
}

// ---------------------------------------------------------------------------------------------
// Casos de uso
// ---------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------
// R2: fila de geração (tabela relatorio_job). A requisição grava os dados e enfileira; o worker
// monta o PDF (IA + storage) e conclui. Um job ativo por vistoria (índice único parcial).
// ---------------------------------------------------------------------------------------------

export type StatusJob = 'pendente' | 'processando' | 'concluido' | 'erro';
interface Job {
  id: number;
  idvistoria: number;
  tipo: 'gerar' | 'regerar';
  status: StatusJob;
  ator_id: number | null;
  ator_papel: Ator['papel'];
}

/** Job parado em "processando" há mais que isto (processo caiu no meio) volta para a fila. */
const JOB_TRAVADO_MIN = 10;
const ERRO_GENERICO = 'Não foi possível gerar o relatório agora. Tente enviar de novo em instantes.';

async function enfileirar(idvistoria: number, tipo: Job['tipo'], ator: Ator): Promise<{ id: number; status: StatusJob }> {
  try {
    const [job] = await db<{ id: number; status: StatusJob }[]>`
      INSERT INTO relatorio_job (idvistoria, tipo, ator_id, ator_papel)
      VALUES (${idvistoria}, ${tipo}, ${ator.sub}, ${ator.papel})
      RETURNING id, status
    `;
    dispararWorker();
    return job;
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new AppError(409, 'RELATORIO_EM_GERACAO', 'O relatório desta vistoria já está sendo gerado. Aguarde terminar.');
    }
    throw err;
  }
}

/** Situação da geração mais recente (para a tela acompanhar). */
export async function situacaoGeracao(
  idvistoria: number,
): Promise<{ id: number; tipo: string; status: StatusJob; erro: string | null; criado_em: Date; concluido_em: Date | null } | null> {
  const [j] = await db<{ id: number; tipo: string; status: StatusJob; erro: string | null; criado_em: Date; concluido_em: Date | null }[]>`
    SELECT id, tipo, status, erro, criado_em, concluido_em FROM relatorio_job
    WHERE idvistoria = ${idvistoria} ORDER BY id DESC LIMIT 1`;
  return j ?? null;
}

/** Monta o PDF e conclui a transição (job "gerar"). */
async function concluirGeracao(id: number, ator: Ator): Promise<void> {
  const d = await buscarDetalhes(id);
  if (!d) throw new AppError(404, 'NAO_ENCONTRADO', 'Vistoria não encontrada.');
  if (!verificarTransicao('gerarRelatorio', { ...d, idcliente: null }, ator).ok) {
    throw new AppError(409, 'TRANSICAO_INVALIDA', `A vistoria mudou para "${d.status}" antes de o relatório ficar pronto.`);
  }
  const { pdf, geradoPorIA } = await gerarPdfDosDados(id, d);
  const chave = await enviarPdf(id, pdf);
  await transicionar({
    idvistoria: id,
    acao: 'gerarRelatorio',
    ator,
    campos: { relatorio_arquivo: chave },
    depois: async (tx) => {
      await registrarVersao(tx, id, { chave, pdf, geradoPorIA, ator });
    },
  });
}

/** Nova versão a partir dos dados gravados (job "regerar"); o status não muda. */
async function concluirRegeracao(idvistoria: number, ator: Ator): Promise<void> {
  const d = await buscarDetalhes(idvistoria);
  if (!d) throw new AppError(404, 'NAO_ENCONTRADO', 'Vistoria não encontrada.');
  const { pdf, geradoPorIA } = await gerarPdfDosDados(idvistoria, d);
  const chave = await enviarPdf(idvistoria, pdf);

  await emTransacao(async (tx) => {
    const [atual] = await tx<{ status: string }[]>`
      SELECT status FROM vistoria WHERE idvistoria = ${idvistoria} FOR UPDATE`;
    if (!STATUS_REGERAVEIS.includes(atual.status as StatusVistoria)) {
      throw new AppError(409, 'TRANSICAO_INVALIDA', `A vistoria mudou para "${atual.status}" durante a geração.`);
    }
    const versao = await registrarVersao(tx, idvistoria, { chave, pdf, geradoPorIA, ator });
    await tx`UPDATE vistoria SET relatorio_arquivo = ${chave} WHERE idvistoria = ${idvistoria}`;
    await registrarEvento(tx, {
      idvistoria,
      acao: 'regerarRelatorio',
      de: atual.status,
      para: atual.status,
      ator,
      motivo: `Versão ${versao} do relatório.`,
    });
  });
}

/** Pega o próximo job pendente (ou travado) sem disputar com outros processos. */
async function pegarJob(): Promise<Job | undefined> {
  const [job] = await db<Job[]>`
    UPDATE relatorio_job SET status = 'processando', iniciado_em = now(), tentativas = tentativas + 1
    WHERE id = (
      SELECT id FROM relatorio_job
      WHERE status = 'pendente'
         OR (status = 'processando' AND iniciado_em < now() - ${`${JOB_TRAVADO_MIN} minutes`}::interval)
      ORDER BY id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, idvistoria, tipo, status, ator_id, ator_papel
  `;
  return job;
}

async function processarJob(job: Job): Promise<void> {
  const ator: Ator = { sub: Number(job.ator_id), papel: job.ator_papel };
  try {
    if (job.tipo === 'gerar') await concluirGeracao(job.idvistoria, ator);
    else await concluirRegeracao(job.idvistoria, ator);
    await db`UPDATE relatorio_job SET status = 'concluido', concluido_em = now(), erro = NULL WHERE id = ${job.id}`;
  } catch (err) {
    // mensagem de negócio vai para a tela; o resto só para o log (B11: a vistoria fica como estava)
    const msg = err instanceof AppError ? err.message : ERRO_GENERICO;
    if (!(err instanceof AppError) || err.status >= 500) {
      logger.error({ err, job: job.id, idvistoria: job.idvistoria }, 'job de relatório falhou');
    }
    await db`UPDATE relatorio_job SET status = 'erro', concluido_em = now(), erro = ${msg} WHERE id = ${job.id}`;
  }
}

let rodando: Promise<number> | null = null;

/** Processa a fila até esvaziar. Uma execução por processo de cada vez; devolve quantos jobs tratou. */
export function processarFila(): Promise<number> {
  if (rodando) return rodando;
  rodando = (async () => {
    let n = 0;
    for (let job = await pegarJob(); job; job = await pegarJob()) {
      await processarJob(job);
      n++;
    }
    return n;
  })().finally(() => {
    rodando = null;
  });
  return rodando;
}

/** Acorda o worker logo após um pedido (sem esperar o próximo ciclo do intervalo). */
function dispararWorker(): void {
  setImmediate(() => {
    processarFila().catch((err) => logger.error({ err }, 'falha no worker de relatórios'));
  });
}

// ---------------------------------------------------------------------------------------------
// Casos de uso
// ---------------------------------------------------------------------------------------------

/**
 * POST /relatorio/gerar (vistoriador): grava o formulário e as fotos (D3) e enfileira a geração (R2).
 * Responde na hora; o worker monta o PDF, salva a versão (R1) e muda para Aguardando Validação (F1).
 */
export async function gerar({
  idVistoria,
  comodos,
  dadosGerais = {},
  arquivos,
  idVistoriadorToken,
}: {
  idVistoria: number;
  comodos: Comodos;
  dadosGerais?: DadosGerais;
  arquivos: ArquivoEnviado[];
  idVistoriadorToken: number;
}) {
  const ator: Ator = { sub: Number(idVistoriadorToken), papel: 'vistoriador' };
  const id = Number(idVistoria);

  const d = await buscarDetalhes(id);
  if (!d || Number(d.idvistoriador) !== ator.sub) {
    throw new AppError(404, 'NAO_ENCONTRADO', 'Vistoria não encontrada ou sem permissão.');
  }
  // F1: confere antes de gastar storage; o worker confere de novo (com trava) ao concluir.
  if (!verificarTransicao('gerarRelatorio', { ...d, idcliente: null }, ator).ok) {
    throw new AppError(409, 'TRANSICAO_INVALIDA', `Não é possível gerar o relatório de uma vistoria com status "${d.status}".`);
  }
  const ativa = await situacaoGeracao(id);
  if (ativa && (ativa.status === 'pendente' || ativa.status === 'processando')) {
    throw new AppError(409, 'RELATORIO_EM_GERACAO', 'O relatório desta vistoria já está sendo gerado. Aguarde terminar.');
  }

  const fotosNovas = await enviarFotos(id, arquivos || []);
  await emTransacao((tx) => salvarDados(tx, id, comodos, dadosGerais, fotosNovas));
  const job = await enfileirar(id, 'gerar', ator);

  return {
    mensagem: 'Dados recebidos. O relatório está sendo gerado.',
    geracao: job,
    // caminho na API (exige sessão e permissão): GET /api/vistorias/:id/relatorio
    url: `/vistorias/${id}/relatorio`,
  };
}

/**
 * U9: POST /vistorias/:id/coleta/enviar (vistoriador). Os dados e as fotos já estão no servidor
 * (rascunho salvo durante a coleta); só confere e enfileira a geração do PDF.
 */
export async function gerarDaColeta(idvistoria: number, ator: Ator) {
  const d = await buscarDetalhes(idvistoria);
  if (!d || Number(d.idvistoriador) !== ator.sub) {
    throw new AppError(404, 'NAO_ENCONTRADO', 'Vistoria não encontrada ou sem permissão.');
  }
  if (!verificarTransicao('gerarRelatorio', { ...d, idcliente: null }, ator).ok) {
    throw new AppError(409, 'TRANSICAO_INVALIDA', `Não é possível gerar o relatório de uma vistoria com status "${d.status}".`);
  }
  const ativa = await situacaoGeracao(idvistoria);
  if (ativa && (ativa.status === 'pendente' || ativa.status === 'processando')) {
    throw new AppError(409, 'RELATORIO_EM_GERACAO', 'O relatório desta vistoria já está sendo gerado. Aguarde terminar.');
  }
  const [{ n }] = await db<{ n: number }[]>`SELECT count(*)::int AS n FROM vistoria_comodo WHERE idvistoria = ${idvistoria} AND quantidade > 0`;
  if (!n) throw new AppError(400, 'COLETA_VAZIA', 'Preencha pelo menos um cômodo antes de enviar.');

  return { mensagem: 'O relatório está sendo gerado.', geracao: await enfileirar(idvistoria, 'gerar', ator) };
}

/**
 * POST /vistorias/:id/relatorio/regerar (admin, D3): nova versão do PDF a partir dos dados gravados,
 * sem o vistoriador reenviar o formulário. R2: enfileira e responde na hora.
 */
export async function regerar(idvistoria: number, ator: Ator) {
  const d = await buscarDetalhes(idvistoria);
  if (!d) throw new AppError(404, 'NAO_ENCONTRADO', 'Vistoria não encontrada.');
  if (!STATUS_REGERAVEIS.includes(d.status)) {
    throw new AppError(409, 'TRANSICAO_INVALIDA', `Não é possível regerar o relatório de uma vistoria com status "${d.status}".`);
  }
  const [temDados] = await db`SELECT 1 FROM vistoria_comodo WHERE idvistoria = ${idvistoria} LIMIT 1`;
  if (!temDados) {
    throw new AppError(409, 'SEM_DADOS', 'Esta vistoria não tem os dados do formulário gravados; o relatório não pode ser regerado.');
  }
  return { mensagem: 'Nova versão em geração.', geracao: await enfileirar(idvistoria, 'regerar', ator) };
}

export interface VersaoRelatorio {
  versao: number;
  sha256: string | null;
  gerado_por_ia: boolean;
  gerado_em: Date;
  atual: boolean;
}

/** R1: versões do relatório, da mais recente para a mais antiga. */
export async function listarVersoes(idvistoria: number): Promise<VersaoRelatorio[]> {
  return db<VersaoRelatorio[]>`
    SELECT r.versao, r.sha256, r.gerado_por_ia, r.gerado_em, (r.storage_chave = v.relatorio_arquivo) AS atual
    FROM relatorio r
    JOIN vistoria v ON v.idvistoria = r.idvistoria
    WHERE r.idvistoria = ${idvistoria}
    ORDER BY r.versao DESC
  `;
}

/** R1: chave no storage de uma versão (ou `undefined`). */
export async function chaveDaVersao(idvistoria: number, versao: number): Promise<string | undefined> {
  const [r] = await db<{ storage_chave: string }[]>`
    SELECT storage_chave FROM relatorio WHERE idvistoria = ${idvistoria} AND versao = ${versao}`;
  return r?.storage_chave;
}
