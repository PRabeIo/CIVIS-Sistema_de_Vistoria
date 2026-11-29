// U9: coleta em campo pelo vistoriador. Os dados vão sendo salvos no servidor enquanto ele preenche
// (antes ficavam só no localStorage do celular e se perdiam ao trocar de aparelho ou limpar o navegador)
// e cada foto é enviada assim que tirada, em vez de todas juntas no fim.
import { randomUUID } from 'crypto';
import db from '../config/db';
import { emTransacao } from '../config/transacao';
import { logger } from '../config/logger';
import { AppError } from '../domain/erros';
import { verificarTransicao, type Ator, type StatusVistoria } from '../domain/vistoriaStatus';
import { carregarComodos, salvarDados, type Comodos, type DadosGerais } from './relatorio.service';
import * as storage from './storage.service';

export const MAX_FOTOS_POR_COMODO = 10;
const EXTENSAO: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

interface Situacao {
  status: StatusVistoria;
  idvistoriador: number | null;
  condicoesclimaticas: string | null;
  imprevistos: string | null;
  observacoes: string | null;
}

async function situacao(idvistoria: number, ator: Ator): Promise<Situacao & { editavel: boolean }> {
  const [v] = await db<Situacao[]>`
    SELECT status, idvistoriador, condicoesclimaticas, imprevistos, observacoes FROM vistoria WHERE idvistoria = ${idvistoria}`;
  // só o vistoriador da vistoria vê e mexe na coleta
  if (!v || Number(v.idvistoriador) !== ator.sub) throw new AppError(404, 'NAO_ENCONTRADO', 'Vistoria não encontrada ou sem permissão.');
  // dá para editar enquanto dá para gerar o relatório: Em Andamento ou Em Revisão (F1/F2)
  return { ...v, editavel: verificarTransicao('gerarRelatorio', { ...v, idcliente: null }, ator).ok };
}

async function exigirEditavel(idvistoria: number, ator: Ator) {
  const s = await situacao(idvistoria, ator);
  if (!s.editavel) {
    throw new AppError(409, 'COLETA_FECHADA', `A coleta só pode ser alterada com a vistoria Em Andamento ou Em Revisão (agora: "${s.status}").`);
  }
}

export interface Coleta {
  editavel: boolean;
  status: StatusVistoria;
  dadosGerais: DadosGerais;
  comodos: Comodos;
  fotos: { id: number; comodo: string }[];
}

export async function carregar(idvistoria: number, ator: Ator): Promise<Coleta> {
  const s = await situacao(idvistoria, ator);
  const fotos = await db<{ id: number; comodo: string }[]>`
    SELECT id::int, comodo FROM vistoria_foto WHERE idvistoria = ${idvistoria} ORDER BY id`;
  return {
    editavel: s.editavel,
    status: s.status,
    dadosGerais: {
      condicoesclimaticas: s.condicoesclimaticas ?? '',
      imprevistos: s.imprevistos ?? '',
      observacoes: s.observacoes ?? '',
    },
    comodos: await carregarComodos(idvistoria),
    fotos,
  };
}

/** Salvamento automático: substitui os cômodos e os dados gerais (as fotos não mudam). */
export async function salvarRascunho(idvistoria: number, ator: Ator, dados: { comodos: Comodos; dadosGerais: DadosGerais }) {
  await exigirEditavel(idvistoria, ator);
  await emTransacao((tx) => salvarDados(tx, idvistoria, dados.comodos, dados.dadosGerais, {}));
  return { salvoEm: new Date().toISOString() };
}

export async function adicionarFoto(idvistoria: number, ator: Ator, comodo: string, arquivo: { buffer: Buffer; mimetype: string }) {
  await exigirEditavel(idvistoria, ator);
  const [{ n }] = await db<{ n: number }[]>`
    SELECT count(*)::int AS n FROM vistoria_foto WHERE idvistoria = ${idvistoria} AND comodo = ${comodo}`;
  if (n >= MAX_FOTOS_POR_COMODO) {
    throw new AppError(409, 'LIMITE_FOTOS', `Cada cômodo aceita até ${MAX_FOTOS_POR_COMODO} fotos. Remova uma para enviar outra.`);
  }
  const chave = `fotos/vistoria-${idvistoria}/${randomUUID()}.${EXTENSAO[arquivo.mimetype] || 'bin'}`;
  try {
    await storage.salvar(chave, arquivo.buffer, arquivo.mimetype);
  } catch (err) {
    logger.error({ err, idvistoria }, 'falha ao salvar foto da coleta');
    throw new AppError(502, 'STORAGE_INDISPONIVEL', 'Não foi possível salvar a foto agora. Tente novamente em instantes.');
  }
  const [foto] = await db<{ id: number; comodo: string }[]>`
    INSERT INTO vistoria_foto (idvistoria, comodo, storage_chave, tipo)
    VALUES (${idvistoria}, ${comodo}, ${chave}, ${arquivo.mimetype})
    RETURNING id::int, comodo`;
  return foto;
}

export async function removerFoto(idvistoria: number, ator: Ator, idfoto: number) {
  await exigirEditavel(idvistoria, ator);
  const [foto] = await db<{ storage_chave: string }[]>`
    DELETE FROM vistoria_foto WHERE id = ${idfoto} AND idvistoria = ${idvistoria} RETURNING storage_chave`;
  if (!foto) throw new AppError(404, 'NAO_ENCONTRADO', 'Foto não encontrada.');
  // o registro já saiu; se o storage falhar, o arquivo fica órfão (sem link para ele) e vai para o log
  await storage.remover(foto.storage_chave).catch((err) => logger.error({ err, idvistoria }, 'falha ao apagar foto do storage'));
  return { ok: true };
}

/** Chave da foto para entregar (o controller confere antes se a pessoa pode ver a vistoria). */
export async function chaveDaFoto(idvistoria: number, idfoto: number): Promise<{ chave: string; tipo: string } | undefined> {
  const [f] = await db<{ chave: string; tipo: string }[]>`
    SELECT storage_chave AS chave, tipo FROM vistoria_foto WHERE id = ${idfoto} AND idvistoria = ${idvistoria}`;
  return f;
}
