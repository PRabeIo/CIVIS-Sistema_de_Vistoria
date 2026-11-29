// F5 (DEC-2): atribuição do vistoriador pelo admin, pool e conflito de horário.
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { STATUS } from '../src/domain/vistoriaStatus';
import { SENHA_PADRAO, USUARIOS_SEED } from '../scripts/seed';
import { cookieDe, loginComo, tokenDe } from './helpers/auth';
import { gerarCpf, gerarEmail } from './helpers/dados';

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

let admin: string;
let cliente: string;
let idCliente: number;
let idEmpreendimento: number;

/** Vistoriador novo (agenda vazia), com token. */
async function novoVistoriador(ativo = true): Promise<{ id: number; token: string | null }> {
  const email = gerarEmail('vist-f5');
  const hash = await bcrypt.hash(SENHA_PADRAO, 4);
  const [{ id }] = await sql`
    INSERT INTO usuario (email, senha_hash, papel, ativo) VALUES (${email}, ${hash}, 'vistoriador', ${ativo}) RETURNING id`;
  await sql`INSERT INTO funcionario (id, nome, cpf) VALUES (${id}, 'Vistoriador F5', ${gerarCpf()})`;
  if (!ativo) return { id, token: null };
  const res = await loginComo(email);
  return { id, token: cookieDe(res, 'civis_at') };
}

/** Data futura distante (cada teste usa um dia próprio para não colidir com outros arquivos). */
let dia = 300 + Math.floor(Math.random() * 3000);
const novoDia = () => new Date(Date.now() + dia++ * 24 * 3600 * 1000).toISOString().slice(0, 10);
const as = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);

async function vistoria(status: string, idvistoriador: number | null = null, dataagendada: Date | null = null) {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
    VALUES ('Imóvel F5', '5', ${idCliente}, ${idEmpreendimento}) RETURNING idimovel`;
  const [{ idvistoria }] = await sql`
    INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status, dataagendada)
    VALUES (${idCliente}, ${idimovel}, ${idvistoriador}, ${status}, ${dataagendada}) RETURNING idvistoria`;
  return idvistoria as number;
}

const atribuir = (id: number, body: object, token = admin) =>
  request(app).put(`/api/vistorias/${id}/atribuir`).set(bearer(token)).send(body);
const vistoriadorDe = async (id: number) =>
  (await sql`SELECT idvistoriador FROM vistoria WHERE idvistoria = ${id}`)[0].idvistoriador;

beforeAll(async () => {
  [admin, cliente] = await Promise.all([tokenDe('admin'), tokenDe('cliente')]);
  [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
  [{ idempreendimento: idEmpreendimento }] = await sql`SELECT idempreendimento FROM empreendimento LIMIT 1`;
});
afterAll(async () => {
  await sql.end();
});

describe('F5: atribuição pelo admin', () => {
  it('atribui, troca e devolve ao pool, sem mudar o status, com evento', async () => {
    const a = await novoVistoriador();
    const b = await novoVistoriador();
    const id = await vistoria(STATUS.agendada, null, as(novoDia(), '10:00'));

    const res = await atribuir(id, { idvistoriador: a.id });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(STATUS.agendada);
    expect(await vistoriadorDe(id)).toBe(a.id);

    expect((await atribuir(id, { idvistoriador: b.id, motivo: 'Férias do A' })).status).toBe(200);
    expect(await vistoriadorDe(id)).toBe(b.id);

    expect((await atribuir(id, { idvistoriador: null })).status).toBe(200);
    expect(await vistoriadorDe(id)).toBeNull();

    const ev = await sql`SELECT acao, status_de, status_para, papel, motivo FROM vistoria_evento
                         WHERE idvistoria = ${id} ORDER BY id`;
    expect(ev.map((e) => e.acao)).toEqual(['atribuir', 'atribuir', 'atribuir']);
    expect(ev[1]).toMatchObject({ status_de: STATUS.agendada, status_para: STATUS.agendada, papel: 'admin', motivo: 'Férias do A' });
  });

  it('também atribui antes do agendamento', async () => {
    const a = await novoVistoriador();
    const id = await vistoria(STATUS.aguardandoAgendamento);
    expect((await atribuir(id, { idvistoriador: a.id })).status).toBe(200);
    expect(await vistoriadorDe(id)).toBe(a.id);
  });

  it('depois do início → 409; só admin atribui (403)', async () => {
    const a = await novoVistoriador();
    for (const status of [STATUS.emAndamento, STATUS.aguardandoValidacao, STATUS.finalizada, STATUS.cancelada]) {
      const id = await vistoria(status, null);
      expect((await atribuir(id, { idvistoriador: a.id })).status, status).toBe(409);
    }
    const id = await vistoria(STATUS.agendada);
    expect((await atribuir(id, { idvistoriador: a.id }, cliente)).status).toBe(403);
    expect((await atribuir(id, { idvistoriador: a.id }, a.token!)).status).toBe(403);
  });

  it('vistoriador inexistente, inativo ou que não é vistoriador → 400; corpo sem idvistoriador → 400', async () => {
    const inativo = await novoVistoriador(false);
    const [{ id: idAdmin }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.admin.email}`;
    const id = await vistoria(STATUS.agendada);
    for (const idvistoriador of [999999, inativo.id, idAdmin]) {
      expect((await atribuir(id, { idvistoriador })).status).toBe(400);
    }
    expect((await atribuir(id, {})).status).toBe(400);
  });

  it('atribuir o mesmo vistoriador de novo → 409 SEM_MUDANCA', async () => {
    const a = await novoVistoriador();
    const id = await vistoria(STATUS.agendada, a.id);
    const res = await atribuir(id, { idvistoriador: a.id });
    expect(res.status).toBe(409);
    expect(res.body.erro.codigo).toBe('SEM_MUDANCA');
  });

  it('o detalhe oferece a ação "atribuir" ao admin', async () => {
    const id = await vistoria(STATUS.agendada);
    const res = await request(app).get(`/api/vistorias/${id}`).set(bearer(admin));
    expect(res.body.acoes).toContain('atribuir');
  });
});

describe('F5: pool', () => {
  it('vistoria atribuída some do pool dos outros e só o atribuído a inicia', async () => {
    const a = await novoVistoriador();
    const b = await novoVistoriador();
    const id = await vistoria(STATUS.agendada, null, as(novoDia(), '09:00'));

    const pool = async (token: string) =>
      (await request(app).get('/api/vistorias/disponiveis').set(bearer(token))).body.map((v: { idvistoria: number }) => v.idvistoria);
    expect(await pool(b.token!)).toContain(id);

    await atribuir(id, { idvistoriador: a.id });
    expect(await pool(b.token!)).not.toContain(id);
    expect((await request(app).get(`/api/vistorias/${id}`).set(bearer(b.token!))).status).toBe(404);
    expect((await request(app).put(`/api/vistorias/${id}/iniciar`).set(bearer(b.token!))).status).toBe(404);

    const minhas = await request(app).get('/api/vistorias/minhas-vistoriador').set(bearer(a.token!));
    expect(minhas.body.map((v: { idvistoria: number }) => v.idvistoria)).toContain(id);
    expect((await request(app).put(`/api/vistorias/${id}/iniciar`).set(bearer(a.token!))).status).toBe(200);
  });
});

describe('F5: conflito de horário (2 h)', () => {
  it('atribuir com outra vistoria a menos de 2 h → 409; a 2 h ou mais passa', async () => {
    const a = await novoVistoriador();
    const d = novoDia();
    await vistoria(STATUS.agendada, a.id, as(d, '10:00'));

    const perto = await vistoria(STATUS.agendada, null, as(d, '11:30'));
    const res = await atribuir(perto, { idvistoriador: a.id });
    expect(res.status).toBe(409);
    expect(res.body.erro.codigo).toBe('CONFLITO_DE_HORARIO');
    expect(await vistoriadorDe(perto)).toBeNull();

    const longe = await vistoria(STATUS.agendada, null, as(d, '12:00'));
    expect((await atribuir(longe, { idvistoriador: a.id })).status).toBe(200);
  });

  it('vistorias canceladas ou finalizadas não contam como conflito', async () => {
    const a = await novoVistoriador();
    const d = novoDia();
    await vistoria(STATUS.cancelada, a.id, as(d, '10:00'));
    await vistoria(STATUS.finalizada, a.id, as(d, '10:00'));
    const id = await vistoria(STATUS.agendada, null, as(d, '10:30'));
    expect((await atribuir(id, { idvistoriador: a.id })).status).toBe(200);
  });

  it('cliente agendando ou reagendando para perto de outra vistoria do mesmo vistoriador → 409', async () => {
    const a = await novoVistoriador();
    const d = novoDia();
    await vistoria(STATUS.agendada, a.id, as(d, '14:00'));

    const pendente = await vistoria(STATUS.aguardandoAgendamento, a.id);
    const agendar = (dataagendada: string, horaagendada: string) =>
      request(app).put(`/api/vistorias/${pendente}/agendar`).set(bearer(cliente)).send({ dataagendada, horaagendada });
    expect((await agendar(d, '15:00')).status).toBe(409);
    expect((await agendar(d, '16:00')).status).toBe(200);

    const res = await request(app)
      .put(`/api/vistorias/${pendente}/reagendar`)
      .set(bearer(cliente))
      .send({ dataagendada: d, horaagendada: '13:00', motivo: 'Mudança' });
    expect(res.status).toBe(409);
  });

  it('vistoria sem data não gera conflito ao atribuir', async () => {
    const a = await novoVistoriador();
    await vistoria(STATUS.agendada, a.id, as(novoDia(), '10:00'));
    const id = await vistoria(STATUS.aguardandoAgendamento);
    expect((await atribuir(id, { idvistoriador: a.id })).status).toBe(200);
  });
});
