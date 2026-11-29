// D2: exclusão lógica (cliente, funcionário, empreendimento, imóvel) e FKs sem cascata.
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { emTransacao } from '../src/config/transacao';
import { STATUS } from '../src/domain/vistoriaStatus';
import { SENHA_PADRAO } from '../scripts/seed';
import { loginComo, tokenDe } from './helpers/auth';
import { gerarCpf, gerarEmail } from './helpers/dados';

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const SIM = { confirmacao: 'SIM' };

let admin: string;

async function novoUsuario(papel: 'cliente' | 'vistoriador', nome = `Pessoa D2 ${papel}`) {
  const email = gerarEmail(`d2-${papel}`);
  const hash = await bcrypt.hash(SENHA_PADRAO, 4);
  const [{ id }] = await sql`INSERT INTO usuario (email, senha_hash, papel) VALUES (${email}, ${hash}, ${papel}) RETURNING id`;
  if (papel === 'cliente') await sql`INSERT INTO cliente (idcliente, nome, cpf) VALUES (${id}, ${nome}, ${gerarCpf()})`;
  else await sql`INSERT INTO funcionario (id, nome, cpf) VALUES (${id}, ${nome}, ${gerarCpf()})`;
  return { id: id as number, email };
}

async function novoEmpreendimento(): Promise<number> {
  const [{ idempreendimento }] = await sql`
    INSERT INTO empreendimento (nome, construtora, cidade, estado, cep, rua)
    VALUES ('Emp D2', 'Construtora D2', 'São Paulo', 'SP', '01000000', 'Rua D2') RETURNING idempreendimento`;
  return idempreendimento;
}

async function imovelComVistoria(idcliente: number, idempreendimento: number, status: string, idvistoriador: number | null = null) {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
    VALUES ('Imóvel D2', '2', ${idcliente}, ${idempreendimento}) RETURNING idimovel`;
  const [{ idvistoria }] = await sql`
    INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status)
    VALUES (${idcliente}, ${idimovel}, ${idvistoriador}, ${status}) RETURNING idvistoria`;
  return { idimovel: idimovel as number, idvistoria: idvistoria as number };
}

const del = (url: string) => request(app).delete(url).set(bearer(admin)).send(SIM);
const ids = (res: request.Response, campo: string) => res.body.map((x: Record<string, number>) => x[campo]);

beforeAll(async () => {
  admin = await tokenDe('admin');
});
afterAll(async () => {
  await sql.end();
});

describe('D2: empreendimento', () => {
  it('com imóveis ativos → 409; depois de excluir os imóveis, sai da listagem e a vistoria antiga continua visível', async () => {
    const emp = await novoEmpreendimento();
    const cli = await novoUsuario('cliente');
    const { idimovel, idvistoria } = await imovelComVistoria(cli.id, emp, STATUS.finalizada);

    const bloqueado = await del(`/api/empreendimentos/${emp}`);
    expect(bloqueado.status).toBe(409);
    expect(bloqueado.body.erro.codigo).toBe('EMPREENDIMENTO_COM_IMOVEIS');

    expect((await del(`/api/imoveis/${idimovel}`)).status).toBe(200);
    expect((await del(`/api/empreendimentos/${emp}`)).status).toBe(200);

    expect(ids(await request(app).get('/api/empreendimentos').set(bearer(admin)), 'idempreendimento')).not.toContain(emp);
    expect((await request(app).get(`/api/empreendimentos/${emp}`).set(bearer(admin))).status).toBe(404);
    expect((await del(`/api/empreendimentos/${emp}`)).status).toBe(404);

    const v = await request(app).get(`/api/vistorias/${idvistoria}`).set(bearer(admin));
    expect(v.status).toBe(200);
    expect(v.body).toMatchObject({ nomeempreendimento: 'Emp D2', status: STATUS.finalizada });
    const lista = await request(app).get(`/api/vistorias?busca=${idvistoria}`).set(bearer(admin));
    expect(lista.body.itens.map((x: { idvistoria: number }) => x.idvistoria)).toContain(idvistoria);
  });

  it('não cadastra imóvel em empreendimento excluído (400)', async () => {
    const emp = await novoEmpreendimento();
    const cli = await novoUsuario('cliente');
    expect((await del(`/api/empreendimentos/${emp}`)).status).toBe(200);
    const res = await request(app)
      .post('/api/imoveis')
      .set(bearer(admin))
      .send({ descricao: 'X', numero: '1', idcliente: cli.id, idempreendimento: emp });
    expect(res.status).toBe(400);
  });
});

describe('D2: imóvel', () => {
  it('excluído some das listagens do admin e do cliente; vistoria finalizada continua no histórico do cliente', async () => {
    const emp = await novoEmpreendimento();
    const cli = await novoUsuario('cliente');
    const { idimovel, idvistoria } = await imovelComVistoria(cli.id, emp, STATUS.finalizada);
    expect((await del(`/api/imoveis/${idimovel}`)).status).toBe(200);

    expect(ids(await request(app).get('/api/imoveis/todos').set(bearer(admin)), 'idimovel')).not.toContain(idimovel);
    expect(ids(await request(app).get(`/api/imoveis?empreendimentoid=${emp}`).set(bearer(admin)), 'idimovel')).not.toContain(idimovel);

    const tokenCli = (await loginComo(cli.email)).headers['set-cookie'];
    const minhas = await request(app).get('/api/vistorias/minhas').set('Cookie', tokenCli);
    expect(ids(minhas, 'idvistoria')).toContain(idvistoria);
    const meus = await request(app).get('/api/imoveis/me').set('Cookie', tokenCli);
    expect(ids(meus, 'idimovel')).not.toContain(idimovel);
  });

  it('o banco recusa apagar de verdade imóvel com vistoria (FK RESTRICT)', async () => {
    const cli = await novoUsuario('cliente');
    const { idimovel } = await imovelComVistoria(cli.id, await novoEmpreendimento(), STATUS.finalizada);
    await expect(sql`DELETE FROM imovel WHERE idimovel = ${idimovel}`).rejects.toMatchObject({ code: '23503' });
  });
});

describe('D2: cliente', () => {
  it('com vistoria em aberto → 409; com vistoria concluída → exclusão lógica, some da lista, histórico mantém o nome', async () => {
    const emp = await novoEmpreendimento();
    const cli = await novoUsuario('cliente', 'Cliente Histórico D2');
    const aberta = await imovelComVistoria(cli.id, emp, STATUS.agendada);

    const bloqueado = await del(`/api/clientes/${cli.id}`);
    expect(bloqueado.status).toBe(409);
    expect(bloqueado.body.erro.codigo).toBe('VISTORIA_EM_ABERTO');

    await emTransacao(async (tx) => {
      await tx`SELECT set_config('civis.transicao', 'on', true)`;
      await tx`UPDATE vistoria SET status = ${STATUS.finalizada} WHERE idvistoria = ${aberta.idvistoria}`;
    });

    expect((await del(`/api/clientes/${cli.id}`)).status).toBe(200);
    expect(ids(await request(app).get('/api/clientes').set(bearer(admin)), 'idcliente')).not.toContain(cli.id);
    expect((await request(app).get(`/api/clientes/${cli.id}`).set(bearer(admin))).status).toBe(404);
    expect((await loginComo(cli.email)).status).toBe(403);

    const v = await request(app).get(`/api/vistorias/${aberta.idvistoria}`).set(bearer(admin));
    expect(v.body.nomecliente).toBe('Cliente Histórico D2');
  });

  it('não cadastra imóvel para cliente excluído (400)', async () => {
    const cli = await novoUsuario('cliente');
    expect((await del(`/api/clientes/${cli.id}`)).status).toBe(200);
    const res = await request(app)
      .post('/api/imoveis')
      .set(bearer(admin))
      .send({ descricao: 'X', numero: '1', idcliente: cli.id, idempreendimento: await novoEmpreendimento() });
    expect(res.status).toBe(400);
  });
});

describe('D2: vistoriador', () => {
  it('com vistoria em aberto atribuída → 409; depois de reatribuir, exclusão lógica; não pode mais ser atribuído', async () => {
    const emp = await novoEmpreendimento();
    const cli = await novoUsuario('cliente');
    const vist = await novoUsuario('vistoriador', 'Vistoriador Antigo D2');
    const antiga = await imovelComVistoria(cli.id, emp, STATUS.finalizada, vist.id);
    const aberta = await imovelComVistoria(cli.id, emp, STATUS.agendada, vist.id);

    expect((await del(`/api/funcionarios/${vist.id}`)).status).toBe(409);

    const pool = await request(app)
      .put(`/api/vistorias/${aberta.idvistoria}/atribuir`)
      .set(bearer(admin))
      .send({ idvistoriador: null });
    expect(pool.status).toBe(200);
    expect((await del(`/api/funcionarios/${vist.id}`)).status).toBe(200);

    expect(ids(await request(app).get('/api/funcionarios').set(bearer(admin)), 'id')).not.toContain(vist.id);
    const v = await request(app).get(`/api/vistorias/${antiga.idvistoria}`).set(bearer(admin));
    expect(v.body.nomevistoriador).toBe('Vistoriador Antigo D2');

    const atribuir = await request(app)
      .put(`/api/vistorias/${aberta.idvistoria}/atribuir`)
      .set(bearer(admin))
      .send({ idvistoriador: vist.id });
    expect(atribuir.status).toBe(400);
  });
});
