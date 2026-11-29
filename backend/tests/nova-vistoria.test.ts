// F4: nova vistoria para imóvel existente (admin cria, cliente solicita), com tipo.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { STATUS } from '../src/domain/vistoriaStatus';
import { USUARIOS_SEED } from '../scripts/seed';
import { tokenDe } from './helpers/auth';
import { gerarCpf, gerarEmail } from './helpers/dados';

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

let admin: string;
let cliente: string;
let vistoriador: string;
let idCliente: number;
let idEmpreendimento: number;

/** Imóvel do cliente do seed, com uma vistoria no status dado (ou sem vistoria). */
async function imovelCom(status: string | null, idcliente = idCliente): Promise<number> {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
    VALUES ('Imóvel F4', '4', ${idcliente}, ${idEmpreendimento}) RETURNING idimovel`;
  if (status) {
    await sql`INSERT INTO vistoria (idcliente, idimovel, status) VALUES (${idcliente}, ${idimovel}, ${status})`;
  }
  return idimovel;
}

const criarAdmin = (body: object) => request(app).post('/api/vistorias').set(bearer(admin)).send(body);
const solicitar = (body: object, token = cliente) =>
  request(app).post('/api/vistorias/solicitar').set(bearer(token)).send(body);

beforeAll(async () => {
  [admin, cliente, vistoriador] = await Promise.all([tokenDe('admin'), tokenDe('cliente'), tokenDe('vistoriador')]);
  [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
  [{ idempreendimento: idEmpreendimento }] = await sql`SELECT idempreendimento FROM empreendimento LIMIT 1`;
});
afterAll(async () => {
  await sql.end();
});

describe('F4: admin cria nova vistoria para imóvel existente', () => {
  it('depois da vistoria finalizada: cria com tipo, para o cliente do imóvel, com evento', async () => {
    const idimovel = await imovelCom(STATUS.finalizada);
    const res = await criarAdmin({ idimovel, tipo: 'periodica', motivo: 'Vistoria anual' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      idimovel,
      idcliente: idCliente,
      tipo: 'periodica',
      status: STATUS.aguardandoAgendamento,
      idvistoriador: null,
    });
    const [ev] = await sql`SELECT acao, papel, motivo FROM vistoria_evento WHERE idvistoria = ${res.body.idvistoria}`;
    expect(ev).toMatchObject({ acao: 'criar', papel: 'admin', motivo: 'Vistoria anual' });

    // o imóvel passa a ter 2 vistorias; a listagem do imóvel traz as duas, a mais recente primeiro
    const lista = await request(app).get(`/api/imoveis/${idimovel}/vistorias`).set(bearer(admin));
    expect(lista.status).toBe(200);
    expect(lista.body.map((v: { tipo: string }) => v.tipo)).toEqual(['periodica', 'entrega']);
  });

  it('com vistoria em aberto → 409 VISTORIA_EM_ABERTO', async () => {
    for (const status of [STATUS.aguardandoAgendamento, STATUS.agendada, STATUS.emAndamento, STATUS.emAnaliseAdmin]) {
      const idimovel = await imovelCom(status);
      const res = await criarAdmin({ idimovel, tipo: 'saida' });
      expect(res.status, status).toBe(409);
      expect(res.body.erro.codigo).toBe('VISTORIA_EM_ABERTO');
    }
  });

  it('depois de cancelada ou em imóvel sem vistoria, pode criar (inclusive de entrega)', async () => {
    expect((await criarAdmin({ idimovel: await imovelCom(STATUS.cancelada), tipo: 'entrega' })).status).toBe(201);
    expect((await criarAdmin({ idimovel: await imovelCom(null), tipo: 'entrega' })).status).toBe(201);
  });

  it('tipo inválido → 400; imóvel inexistente → 404; cliente e vistoriador não usam a rota do admin', async () => {
    const idimovel = await imovelCom(STATUS.finalizada);
    expect((await criarAdmin({ idimovel, tipo: 'mensal' })).status).toBe(400);
    expect((await criarAdmin({ idimovel })).status).toBe(400);
    expect((await criarAdmin({ idimovel: 999999, tipo: 'saida' })).status).toBe(404);
    expect((await request(app).post('/api/vistorias').set(bearer(cliente)).send({ idimovel, tipo: 'saida' })).status).toBe(403);
    expect((await request(app).post('/api/vistorias').set(bearer(vistoriador)).send({ idimovel, tipo: 'saida' })).status).toBe(403);
  });

  it('o banco garante uma vistoria em aberto por imóvel (índice único)', async () => {
    const idimovel = await imovelCom(STATUS.agendada);
    await expect(
      sql`INSERT INTO vistoria (idcliente, idimovel, status) VALUES (${idCliente}, ${idimovel}, ${STATUS.aguardandoAgendamento})`,
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('duas criações simultâneas: só uma passa', async () => {
    const idimovel = await imovelCom(STATUS.finalizada);
    const [a, b] = await Promise.all([criarAdmin({ idimovel, tipo: 'saida' }), criarAdmin({ idimovel, tipo: 'saida' })]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });

  it('cadastro do imóvel cria a vistoria de entrega', async () => {
    const res = await request(app)
      .post('/api/imoveis')
      .set(bearer(admin))
      .send({ descricao: 'Apto F4', numero: '44', idcliente: idCliente, idempreendimento: idEmpreendimento });
    expect(res.status).toBe(201);
    expect(res.body.vistoria.tipo).toBe('entrega');
  });
});

describe('F4: cliente solicita', () => {
  it('periódica ou de saída para o próprio imóvel; aparece para agendar', async () => {
    const idimovel = await imovelCom(STATUS.finalizada);
    const res = await solicitar({ idimovel, tipo: 'saida', motivo: 'Vou me mudar' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tipo: 'saida', status: STATUS.aguardandoAgendamento });

    const pendentes = await request(app).get('/api/vistorias/minhas/pendentes-agendamento').set(bearer(cliente));
    expect(pendentes.body.map((v: { idvistoria: number }) => v.idvistoria)).toContain(res.body.idvistoria);

    const [ev] = await sql`SELECT papel, motivo FROM vistoria_evento WHERE idvistoria = ${res.body.idvistoria}`;
    expect(ev).toMatchObject({ papel: 'cliente', motivo: 'Vou me mudar' });
  });

  it('não solicita vistoria de entrega (400)', async () => {
    const idimovel = await imovelCom(STATUS.finalizada);
    expect((await solicitar({ idimovel, tipo: 'entrega' })).status).toBe(400);
  });

  it('imóvel de outro cliente → 404; com vistoria em aberto → 409', async () => {
    const [{ id: outro }] = await sql`
      INSERT INTO usuario (email, senha_hash, papel) VALUES (${gerarEmail('outro-f4')}, 'x', 'cliente') RETURNING id`;
    await sql`INSERT INTO cliente (idcliente, nome, cpf) VALUES (${outro}, 'Outro F4', ${gerarCpf()})`;
    expect((await solicitar({ idimovel: await imovelCom(STATUS.finalizada, outro), tipo: 'saida' })).status).toBe(404);
    expect((await solicitar({ idimovel: await imovelCom(STATUS.agendada), tipo: 'saida' })).status).toBe(409);
  });

  it('meus imóveis mostram a vistoria mais recente, o tipo e o total', async () => {
    const idimovel = await imovelCom(STATUS.finalizada);
    await solicitar({ idimovel, tipo: 'periodica' });
    const res = await request(app).get('/api/imoveis/me').set(bearer(cliente));
    const imovel = res.body.find((i: { idimovel: number }) => i.idimovel === idimovel);
    expect(imovel).toMatchObject({
      tipo_vistoria: 'periodica',
      status_vistoria: STATUS.aguardandoAgendamento,
      total_vistorias: 2,
    });
  });
});
