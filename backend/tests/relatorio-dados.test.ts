// D3 (dados da vistoria persistidos, PDF regerável), D4 (dados gerais no relatório) e R1 (versões).
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { emTransacao } from '../src/config/transacao';
import { STATUS } from '../src/domain/vistoriaStatus';
import { processarFila } from '../src/services/relatorio.service';
import { diretorioStorage } from '../src/services/storage.service';
import { USUARIOS_SEED } from '../scripts/seed';
import { tokenDe } from './helpers/auth';
import { aguardarGeracao } from './helpers/relatorio';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

let admin: string;
let cliente: string;
let vistoriador: string;
let idCliente: number;
let idVistoriador: number;
let idEmpreendimento: number;

const COMODOS = {
  sala: { Quantidade: '1', Estrutura: 'Bom', Pintura: 'Ruim', observacoes: 'Mancha no teto' },
  quartos: { Quantidade: '2', Piso: 'Excelente' },
  varanda: { Quantidade: '0' },
};
const GERAIS = { condicoesclimaticas: 'Ensolarado', imprevistos: 'Portaria atrasou', observacoes: 'Visita tranquila' };

async function vistoriaEmAndamento(): Promise<number> {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
    VALUES ('Imóvel D3', '3', ${idCliente}, ${idEmpreendimento}) RETURNING idimovel`;
  const [{ idvistoria }] = await sql`
    INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status, datahorainicio)
    VALUES (${idCliente}, ${idimovel}, ${idVistoriador}, ${STATUS.emAndamento}, now()) RETURNING idvistoria`;
  return idvistoria;
}

function enviar(id: number, { comodos = COMODOS, gerais = GERAIS as object | null, fotos = 1 } = {}) {
  let req = request(app)
    .post('/api/relatorio/gerar')
    .set(bearer(vistoriador))
    .field('idVistoria', String(id))
    .field('comodos', JSON.stringify(comodos));
  if (gerais) req = req.field('dadosGerais', JSON.stringify(gerais));
  for (let i = 0; i < fotos; i++) req = req.attach('anexos_sala', PNG, { filename: `sala${i}.png`, contentType: 'image/png' });
  return req;
}

/** Envia o formulário e espera o worker (R2); devolve a resposta do envio e o status final do job. */
async function gerar(id: number, opcoes: Parameters<typeof enviar>[1] = {}) {
  const res = await enviar(id, opcoes);
  const job = res.status === 202 ? await aguardarGeracao(id) : undefined;
  return Object.assign(res, { job });
}

const ultimaVersao = async (id: number) =>
  (await sql`SELECT max(versao) AS v FROM relatorio WHERE idvistoria = ${id}`)[0].v as number;

const versoes = (id: number, token = admin) => request(app).get(`/api/vistorias/${id}/relatorios`).set(bearer(token));
async function regerar(id: number, token = admin) {
  const res = await request(app).post(`/api/vistorias/${id}/relatorio/regerar`).set(bearer(token));
  if (res.status === 202) await aguardarGeracao(id);
  return res;
}

beforeAll(async () => {
  [admin, cliente, vistoriador] = await Promise.all([tokenDe('admin'), tokenDe('cliente'), tokenDe('vistoriador')]);
  [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
  [{ id: idVistoriador }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.vistoriador.email}`;
  [{ idempreendimento: idEmpreendimento }] = await sql`SELECT idempreendimento FROM empreendimento LIMIT 1`;
});
afterAll(async () => {
  await sql.end();
});

describe('D3 + D4: o formulário fica gravado', () => {
  it('cômodos, fotos e dados gerais vão para o banco/storage; a versão 1 guarda o hash do PDF', async () => {
    const id = await vistoriaEmAndamento();
    const res = await gerar(id);
    expect(res.status).toBe(202);
    expect(res.job).toBe('concluido');
    expect(await ultimaVersao(id)).toBe(1);

    const comodos = await sql`
      SELECT comodo, quantidade, estados, observacoes FROM vistoria_comodo WHERE idvistoria = ${id} ORDER BY comodo`;
    expect(comodos).toEqual([
      { comodo: 'quartos', quantidade: 2, estados: { Piso: 'Excelente' }, observacoes: null },
      { comodo: 'sala', quantidade: 1, estados: { Estrutura: 'Bom', Pintura: 'Ruim' }, observacoes: 'Mancha no teto' },
      { comodo: 'varanda', quantidade: 0, estados: {}, observacoes: null },
    ]);

    const fotos = await sql`SELECT comodo, storage_chave, tipo FROM vistoria_foto WHERE idvistoria = ${id}`;
    expect(fotos).toHaveLength(1);
    expect(fotos[0].storage_chave).toMatch(new RegExp(`^fotos/vistoria-${id}/[0-9a-f-]{36}\\.png$`));
    expect(fs.readFileSync(path.join(diretorioStorage(), fotos[0].storage_chave))).toEqual(PNG);

    const [v] = await sql`SELECT condicoesclimaticas, imprevistos, observacoes, relatorio_arquivo FROM vistoria WHERE idvistoria = ${id}`;
    expect(v).toMatchObject({ condicoesclimaticas: 'Ensolarado', imprevistos: 'Portaria atrasou', observacoes: 'Visita tranquila' });

    const [r] = await sql`SELECT versao, storage_chave, sha256, gerado_por, gerado_por_ia FROM relatorio WHERE idvistoria = ${id}`;
    const pdf = fs.readFileSync(path.join(diretorioStorage(), r.storage_chave));
    expect(r).toMatchObject({ versao: 1, storage_chave: v.relatorio_arquivo, gerado_por: idVistoriador, gerado_por_ia: false });
    expect(r.sha256).toBe(createHash('sha256').update(pdf).digest('hex'));
  });

  it('dadosGerais com JSON inválido ou texto longo → 400', async () => {
    const id = await vistoriaEmAndamento();
    const invalido = await request(app)
      .post('/api/relatorio/gerar')
      .set(bearer(vistoriador))
      .field('idVistoria', String(id))
      .field('comodos', JSON.stringify(COMODOS))
      .field('dadosGerais', '{nao-json');
    expect(invalido.status).toBe(400);
    expect((await gerar(id, { gerais: { imprevistos: 'x'.repeat(2001) }, fotos: 0 })).status).toBe(400);
  });

  it('na revisão, reenviar sem fotos mantém as fotos já gravadas e gera a versão 2', async () => {
    const id = await vistoriaEmAndamento();
    expect((await gerar(id, { fotos: 2 })).job).toBe('concluido');
    const rej = await request(app).put(`/api/vistorias/${id}/rejeitar`).set(bearer(cliente)).send({ motivo: 'Faltou a cozinha' });
    expect(rej.body.status).toBe(STATUS.emRevisao);

    const comCozinha = { ...COMODOS, cozinha: { Quantidade: '1', Piso: 'Bom' } };
    const res = await gerar(id, { comodos: comCozinha, fotos: 0 });
    expect(res.job).toBe('concluido');
    expect(await ultimaVersao(id)).toBe(2);
    expect(await sql`SELECT 1 FROM vistoria_foto WHERE idvistoria = ${id}`).toHaveLength(2);
    expect(await sql`SELECT 1 FROM vistoria_comodo WHERE idvistoria = ${id} AND comodo = 'cozinha'`).toHaveLength(1);
  });
});

describe('R1: versões do relatório', () => {
  it('cliente vê a versão atual e as anteriores e baixa qualquer uma', async () => {
    const id = await vistoriaEmAndamento();
    await gerar(id);
    expect((await regerar(id)).status).toBe(202);

    const res = await versoes(id, cliente);
    expect(res.status).toBe(200);
    expect(res.body.map((v: { versao: number; atual: boolean }) => [v.versao, v.atual])).toEqual([
      [2, true],
      [1, false],
    ]);

    for (const q of ['', '?versao=1', '?versao=2']) {
      const pdf = await request(app).get(`/api/vistorias/${id}/relatorio${q}`).set(bearer(cliente)).buffer(true);
      expect(pdf.status, q).toBe(200);
      expect(String(pdf.body.slice(0, 4))).toBe('%PDF');
    }
    expect((await request(app).get(`/api/vistorias/${id}/relatorio?versao=9`).set(bearer(cliente))).status).toBe(404);
  });
});

describe('D3: regerar o relatório sem reenviar o formulário', () => {
  it('admin regera: nova versão, status igual, evento no histórico', async () => {
    const id = await vistoriaEmAndamento();
    await gerar(id);
    const [antes] = await sql`SELECT relatorio_arquivo FROM vistoria WHERE idvistoria = ${id}`;

    const res = await regerar(id);
    expect(res.status).toBe(202);
    expect(await ultimaVersao(id)).toBe(2);

    const [depois] = await sql`SELECT status, relatorio_arquivo FROM vistoria WHERE idvistoria = ${id}`;
    expect(depois.status).toBe(STATUS.aguardandoValidacao);
    expect(depois.relatorio_arquivo).not.toBe(antes.relatorio_arquivo);
    const [ev] = await sql`SELECT acao, status_de, status_para, papel, motivo FROM vistoria_evento
                           WHERE idvistoria = ${id} ORDER BY id DESC LIMIT 1`;
    expect(ev).toMatchObject({
      acao: 'regerarRelatorio',
      status_de: STATUS.aguardandoValidacao,
      status_para: STATUS.aguardandoValidacao,
      papel: 'admin',
      motivo: 'Versão 2 do relatório.',
    });
  });

  it('em andamento → 409; sem dados gravados → 409 SEM_DADOS; só admin (403)', async () => {
    const id = await vistoriaEmAndamento();
    expect((await regerar(id)).status).toBe(409);

    // vistoria com PDF anterior ao D3 (sem os dados do formulário)
    const antiga = await vistoriaEmAndamento();
    await emTransacao(async (tx) => {
      await tx`SELECT set_config('civis.transicao', 'on', true)`;
      await tx`UPDATE vistoria SET status = ${STATUS.aguardandoValidacao} WHERE idvistoria = ${antiga}`;
    });
    const res = await regerar(antiga);
    expect(res.status).toBe(409);
    expect(res.body.erro.codigo).toBe('SEM_DADOS');

    const comDados = await vistoriaEmAndamento();
    await gerar(comDados);
    expect((await regerar(comDados, vistoriador)).status).toBe(403);
    expect((await regerar(comDados, cliente)).status).toBe(403);
  });
});

describe('D4: vistorias realizadas é calculada', () => {
  it('conta as vistorias finalizadas do imóvel', async () => {
    const id = await vistoriaEmAndamento();
    await gerar(id);
    await request(app).put(`/api/vistorias/${id}/validar`).set(bearer(cliente));
    await request(app).put(`/api/vistorias/${id}/finalizar`).set(bearer(vistoriador));
    const [{ idimovel }] = await sql`SELECT idimovel FROM vistoria WHERE idvistoria = ${id}`;
    const res = await request(app).get(`/api/empreendimentos/${idEmpreendimento}/imoveis`).set(bearer(admin));
    const imovel = res.body.find((i: { idimovel: number }) => i.idimovel === idimovel);
    expect(imovel.vistoriasrealizadas).toBe(1);
  });
});

describe('R2: geração em segundo plano', () => {
  it('responde 202 na hora, a tela acompanha pela vistoria e o worker conclui', async () => {
    const id = await vistoriaEmAndamento();
    const inicio = Date.now();
    const res = await enviar(id);
    expect(Date.now() - inicio).toBeLessThan(1000);
    expect(res.status).toBe(202);
    expect(['pendente', 'processando', 'concluido']).toContain(res.body.geracao.status);

    expect(await aguardarGeracao(id)).toBe('concluido');
    const det = await request(app).get(`/api/vistorias/${id}`).set(bearer(vistoriador));
    expect(det.body.status).toBe(STATUS.aguardandoValidacao);
    expect(det.body.geracao).toMatchObject({ tipo: 'gerar', status: 'concluido', erro: null });
  });

  it('com geração em andamento, outro envio → 409 RELATORIO_EM_GERACAO', async () => {
    const id = await vistoriaEmAndamento();
    await sql`INSERT INTO relatorio_job (idvistoria, tipo, status, ator_id, ator_papel, iniciado_em)
              VALUES (${id}, 'gerar', 'processando', ${idVistoriador}, 'vistoriador', now())`;
    const res = await enviar(id, { fotos: 0 });
    expect(res.status).toBe(409);
    expect(res.body.erro.codigo).toBe('RELATORIO_EM_GERACAO');
  });

  it('job travado (processo caiu no meio) volta para a fila e é concluído', async () => {
    const id = await vistoriaEmAndamento();
    await gerar(id);
    await sql`INSERT INTO relatorio_job (idvistoria, tipo, status, ator_id, ator_papel, iniciado_em, tentativas)
              VALUES (${id}, 'regerar', 'processando', ${idVistoriador}, 'admin', now() - interval '11 minutes', 1)`;
    await processarFila();
    await aguardarGeracao(id);
    const [job] = await sql`SELECT status, tentativas FROM relatorio_job WHERE idvistoria = ${id} ORDER BY id DESC LIMIT 1`;
    expect(job).toMatchObject({ status: 'concluido', tentativas: 2 });
    expect(await ultimaVersao(id)).toBe(2);
  });

  it('se a vistoria mudou antes do worker, o job termina com erro e nada muda', async () => {
    const id = await vistoriaEmAndamento();
    await gerar(id); // agora "Aguardando Validação"
    await sql`INSERT INTO relatorio_job (idvistoria, tipo, ator_id, ator_papel)
              VALUES (${id}, 'gerar', ${idVistoriador}, 'vistoriador')`;
    await processarFila();
    expect(await aguardarGeracao(id)).toBe('erro');
    const [job] = await sql`SELECT erro FROM relatorio_job WHERE idvistoria = ${id} ORDER BY id DESC LIMIT 1`;
    expect(job.erro).toMatch(/mudou para "Aguardando Validação"/);
    expect(await ultimaVersao(id)).toBe(1);
  });
});
