// U6: painel do admin — indicadores e lista de vistorias com filtros, busca e paginação no banco.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { STATUS } from '../src/domain/vistoriaStatus';
import { USUARIOS_SEED } from '../scripts/seed';
import { tokenDe } from './helpers/auth';

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

let admin: string;
let cliente: string;
let vistoriador: string;
let idCliente: number;
let idVistoriador: number;
let emp: number;
const nomeEmp = `Painel ${Math.random().toString(36).slice(2, 8).replace(/\d/g, "k")} 100%_raro`; // sem dígitos: a busca por número não pode casar com o nome

/** Data local (Brasília) daqui a `dias` dias, AAAA-MM-DD. */
const diaLocal = (dias: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + dias * 86_400_000));
const as = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);

async function vistoria(status: string, dataagendada: Date | null, idvistoriador: number | null = null, numero = '1') {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
    VALUES ('Apto painel', ${numero}, ${idCliente}, ${emp}) RETURNING idimovel`;
  const [{ idvistoria }] = await sql`
    INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status, dataagendada)
    VALUES (${idCliente}, ${idimovel}, ${idvistoriador}, ${status}, ${dataagendada}) RETURNING idvistoria`;
  return idvistoria as number;
}

const listar = (query: string, token = admin) => request(app).get(`/api/vistorias?idempreendimento=${emp}&${query}`).set(bearer(token));
const idsDe = (res: request.Response) => res.body.itens.map((v: { idvistoria: number }) => v.idvistoria).sort();

let ids: Record<string, number>;

beforeAll(async () => {
  [admin, cliente, vistoriador] = await Promise.all([tokenDe('admin'), tokenDe('cliente'), tokenDe('vistoriador')]);
  [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
  [{ id: idVistoriador }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.vistoriador.email}`;
  [{ idempreendimento: emp }] = await sql`INSERT INTO empreendimento (nome) VALUES (${nomeEmp}) RETURNING idempreendimento`;
  ids = {
    hoje: await vistoria(STATUS.agendada, as(diaLocal(0), '23:30'), idVistoriador, '101'),
    semana: await vistoria(STATUS.agendada, as(diaLocal(3), '09:00'), null, '102'),
    longe: await vistoria(STATUS.agendada, as(diaLocal(30), '09:00'), null, '103'),
    aguardando: await vistoria(STATUS.aguardandoAgendamento, null, null, '104'),
    analise: await vistoria(STATUS.emAnaliseAdmin, as(diaLocal(-5), '09:00'), idVistoriador, '105'),
  };
});
afterAll(async () => {
  await sql.end();
});

describe('U6: lista de vistorias do admin', () => {
  it('devolve página com itens e total; ordem pela data agendada, sem data no fim', async () => {
    const res = await listar('porPagina=2');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 5, pagina: 1, porPagina: 2 });
    expect(res.body.itens.map((v: { idvistoria: number }) => v.idvistoria)).toEqual([ids.longe, ids.semana]);
    expect(res.body.itens[0]).toMatchObject({ nomeempreendimento: nomeEmp, numero: '103', status: STATUS.agendada });
    expect(res.body.itens[0]).not.toHaveProperty('relatorio_arquivo');

    const ultima = await listar('porPagina=2&pagina=3');
    expect(ultima.body.itens.map((v: { idvistoria: number }) => v.idvistoria)).toEqual([ids.aguardando]);
    const alem = await listar('porPagina=2&pagina=9');
    expect(alem.body).toMatchObject({ itens: [], total: 5, pagina: 9 });
  });

  it('filtra por status, vistoriador (ou pool) e período no fuso de Brasília', async () => {
    expect(idsDe(await listar(`status=${encodeURIComponent(STATUS.agendada)}`))).toEqual([ids.hoje, ids.semana, ids.longe].sort());
    expect(idsDe(await listar(`vistoriador=${idVistoriador}`))).toEqual([ids.hoje, ids.analise].sort());
    expect(idsDe(await listar('vistoriador=pool'))).toEqual([ids.semana, ids.longe, ids.aguardando].sort());
    // 23:30 em Brasília já é amanhã em UTC: o filtro do dia de hoje precisa achar esta vistoria
    expect(idsDe(await listar(`de=${diaLocal(0)}&ate=${diaLocal(0)}`))).toEqual([ids.hoje]);
    expect(idsDe(await listar(`de=${diaLocal(0)}&ate=${diaLocal(6)}`))).toEqual([ids.hoje, ids.semana].sort());
  });

  it('busca por nome, unidade ou número da vistoria; % e _ são literais', async () => {
    expect((await listar('busca=105')).body.itens.map((v: { idvistoria: number }) => v.idvistoria)).toEqual([ids.analise]);
    expect(idsDe(await listar(`busca=${ids.longe}`))).toContain(ids.longe);
    expect((await listar(`busca=${encodeURIComponent('100%_raro')}`)).body.total).toBe(5);
    expect((await listar(`busca=${encodeURIComponent('100%x')}`)).body.total).toBe(0);
  });

  it('valida os filtros e é só do admin', async () => {
    const ruim = await listar('status=Qualquer&porPagina=500');
    expect(ruim.status).toBe(400);
    expect(ruim.body.erro.campos).toHaveProperty('status');
    expect((await listar(`de=${diaLocal(5)}&ate=${diaLocal(1)}`)).body.erro.campos).toHaveProperty('ate');
    expect((await listar('', cliente)).status).toBe(403);
  });
});

describe('U6: indicadores do painel', () => {
  it('conta por status, hoje e próximos 7 dias (inclui as vistorias criadas aqui)', async () => {
    const res = await request(app).get('/api/vistorias/painel').set(bearer(admin));
    expect(res.status).toBe(200);
    const k = res.body;
    expect(Object.keys(k).sort()).toEqual(
      ['agendadasHoje', 'agendadasSemana', 'aguardandoAgendamento', 'aguardandoValidacao', 'emAnaliseAdmin', 'emAndamento', 'rejeitadas'].sort(),
    );
    expect(k.agendadasHoje).toBeGreaterThanOrEqual(1);
    expect(k.agendadasSemana).toBeGreaterThanOrEqual(2);
    expect(k.agendadasSemana).toBeGreaterThanOrEqual(k.agendadasHoje);
    expect(k.aguardandoAgendamento).toBeGreaterThanOrEqual(1);
    expect(k.rejeitadas).toBeGreaterThanOrEqual(k.emAnaliseAdmin);
    expect(k.emAnaliseAdmin).toBeGreaterThanOrEqual(1);
    expect((await request(app).get('/api/vistorias/painel').set(bearer(cliente))).status).toBe(403);
  });
});

describe('U10: histórico do vistoriador', () => {
  it('só as vistorias finalizadas por ele, paginadas e com busca; status da query é ignorado', async () => {
    const minha = await vistoria(STATUS.finalizada, as(diaLocal(-10), '09:00'), idVistoriador, '201');
    await vistoria(STATUS.finalizada, as(diaLocal(-9), '09:00'), null, '202'); // de ninguém
    const busca = `busca=${encodeURIComponent(nomeEmp)}`;

    const res = await request(app).get(`/api/vistorias/historico?${busca}&status=Em%20Andamento`).set(bearer(vistoriador));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, pagina: 1, porPagina: 20 });
    expect(res.body.itens[0]).toMatchObject({ idvistoria: minha, status: STATUS.finalizada, numero: '201' });
    expect(res.body.itens[0]).toHaveProperty('datahorafim');

    expect((await request(app).get(`/api/vistorias/historico?${busca}&pagina=2`).set(bearer(vistoriador))).body.itens).toEqual([]);
    expect((await request(app).get('/api/vistorias/historico').set(bearer(admin))).status).toBe(403);
    expect((await request(app).get('/api/vistorias/historico').set(bearer(cliente))).status).toBe(403);
  });
});
