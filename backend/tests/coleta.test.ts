// U9: coleta em campo — rascunho salvo no servidor, fotos uma a uma e envio para gerar o relatório.
import bcrypt from 'bcrypt';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { STATUS } from '../src/domain/vistoriaStatus';
import { MAX_FOTOS_POR_COMODO } from '../src/services/coleta.service';
import { diretorioStorage } from '../src/services/storage.service';
import { SENHA_PADRAO, USUARIOS_SEED } from '../scripts/seed';
import { cookieDe, loginComo, tokenDe } from './helpers/auth';
import { gerarCpf, gerarEmail } from './helpers/dados';
import { aguardarGeracao } from './helpers/relatorio';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

let admin: string;
let cliente: string;
let vistoriador: string;
let outroVistoriador: string;
let idCliente: number;
let idVistoriador: number;
let idEmpreendimento: number;

async function vistoria(status: string = STATUS.emAndamento): Promise<number> {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
    VALUES ('Imóvel U9', '9', ${idCliente}, ${idEmpreendimento}) RETURNING idimovel`;
  const [{ idvistoria }] = await sql`
    INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status, datahorainicio)
    VALUES (${idCliente}, ${idimovel}, ${idVistoriador}, ${status}, now()) RETURNING idvistoria`;
  return idvistoria;
}

const foto = (id: number, comodo = 'sala', token = vistoriador, conteudo = PNG) =>
  request(app).post(`/api/vistorias/${id}/fotos`).set(bearer(token)).field('comodo', comodo).attach('foto', conteudo, {
    filename: 'f.png',
    contentType: 'image/png',
  });
const salvar = (id: number, body: object, token = vistoriador) =>
  request(app).put(`/api/vistorias/${id}/coleta`).set(bearer(token)).send(body);

beforeAll(async () => {
  [admin, cliente, vistoriador] = await Promise.all([tokenDe('admin'), tokenDe('cliente'), tokenDe('vistoriador')]);
  [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
  [{ id: idVistoriador }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.vistoriador.email}`;
  [{ idempreendimento: idEmpreendimento }] = await sql`SELECT idempreendimento FROM empreendimento WHERE excluido_em IS NULL LIMIT 1`;
  // um segundo vistoriador, que não é o da vistoria
  const email = gerarEmail('vist-u9');
  const [{ id }] = await sql`
    INSERT INTO usuario (email, senha_hash, papel, ativo) VALUES (${email}, ${await bcrypt.hash(SENHA_PADRAO, 4)}, 'vistoriador', true) RETURNING id`;
  await sql`INSERT INTO funcionario (id, nome, cpf) VALUES (${id}, 'Outro U9', ${gerarCpf()})`;
  outroVistoriador = cookieDe(await loginComo(email), 'civis_at') as string;
});
afterAll(async () => {
  await sql.end();
});

describe('U9: coleta em campo', () => {
  it('salva o rascunho no servidor e devolve igual ao carregar', async () => {
    const id = await vistoria();
    const vazio = await request(app).get(`/api/vistorias/${id}/coleta`).set(bearer(vistoriador));
    expect(vazio.status).toBe(200);
    expect(vazio.body).toMatchObject({ editavel: true, comodos: {}, fotos: [] });

    const corpo = {
      comodos: { sala: { Quantidade: 1, Estrutura: 'Bom', observacoes: 'Mancha' }, quartos: { Quantidade: '2', Piso: 'Ruim' } },
      dadosGerais: { condicoesclimaticas: 'Chuva', imprevistos: '', observacoes: 'Ok' },
    };
    const r = await salvar(id, corpo);
    expect(r.status).toBe(200);
    expect(r.body.salvoEm).toBeTruthy();

    const depois = (await request(app).get(`/api/vistorias/${id}/coleta`).set(bearer(vistoriador))).body;
    expect(depois.comodos.sala).toMatchObject({ Quantidade: '1', Estrutura: 'Bom', observacoes: 'Mancha' });
    expect(depois.comodos.quartos).toMatchObject({ Quantidade: '2', Piso: 'Ruim' });
    expect(depois.dadosGerais).toEqual({ condicoesclimaticas: 'Chuva', imprevistos: '', observacoes: 'Ok' });

    // valida como o envio do relatório (estado inexistente, cômodo inexistente)
    const ruim = await salvar(id, { comodos: { sala: { Quantidade: 1, Estrutura: 'Ótimo' } } });
    expect(ruim.status).toBe(400);
    expect((await salvar(id, { comodos: { garagem: { Quantidade: 1 } } })).status).toBe(400);
  });

  it('fotos: envia uma a uma, lista, mostra para quem vê a vistoria, apaga do storage e respeita o limite', async () => {
    const id = await vistoria();
    const r = await foto(id);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ comodo: 'sala' });
    const idfoto = r.body.id;

    const coleta = (await request(app).get(`/api/vistorias/${id}/coleta`).set(bearer(vistoriador))).body;
    expect(coleta.fotos).toEqual([{ id: idfoto, comodo: 'sala' }]);

    const ver = await request(app).get(`/api/vistorias/${id}/fotos/${idfoto}`).set(bearer(cliente));
    expect(ver.status).toBe(200);
    expect(ver.headers['content-type']).toBe('image/png');
    // quem não vê a vistoria não vê a foto
    expect((await request(app).get(`/api/vistorias/${id}/fotos/${idfoto}`).set(bearer(outroVistoriador))).status).toBe(404);
    expect((await request(app).get(`/api/vistorias/${id}/fotos/${idfoto}`)).status).toBe(401);

    const [{ storage_chave: chave }] = await sql`SELECT storage_chave FROM vistoria_foto WHERE id = ${idfoto}`;
    expect(fs.existsSync(path.join(diretorioStorage(), chave))).toBe(true);
    expect((await request(app).delete(`/api/vistorias/${id}/fotos/${idfoto}`).set(bearer(vistoriador))).status).toBe(200);
    expect(fs.existsSync(path.join(diretorioStorage(), chave))).toBe(false);
    expect((await request(app).get(`/api/vistorias/${id}/fotos/${idfoto}`).set(bearer(admin))).status).toBe(404);

    // conteúdo que não é imagem e cômodo inválido
    expect((await foto(id, 'sala', vistoriador, Buffer.from('não sou png'))).status).toBe(400);
    expect((await foto(id, 'garagem')).status).toBe(400);

    for (let i = 0; i < MAX_FOTOS_POR_COMODO; i++) expect((await foto(id, 'cozinha')).status).toBe(201);
    const limite = await foto(id, 'cozinha');
    expect(limite.status).toBe(409);
    expect(limite.body.erro.codigo).toBe('LIMITE_FOTOS');
  });

  it('só o vistoriador da vistoria e só Em Andamento ou Em Revisão', async () => {
    const id = await vistoria();
    expect((await request(app).get(`/api/vistorias/${id}/coleta`).set(bearer(cliente))).status).toBe(403);
    expect((await request(app).get(`/api/vistorias/${id}/coleta`).set(bearer(admin))).status).toBe(403);
    expect((await request(app).get(`/api/vistorias/${id}/coleta`).set(bearer(outroVistoriador))).status).toBe(404);
    expect((await foto(id, 'sala', outroVistoriador)).status).toBe(404);

    const validada = await vistoria(STATUS.validada);
    const leitura = await request(app).get(`/api/vistorias/${validada}/coleta`).set(bearer(vistoriador));
    expect(leitura.body.editavel).toBe(false);
    const fechada = await salvar(validada, { comodos: {} });
    expect(fechada.status).toBe(409);
    expect(fechada.body.erro.codigo).toBe('COLETA_FECHADA');
    expect((await foto(validada)).status).toBe(409);
  });

  it('enviar gera o relatório com o que já está salvo; sem nenhum cômodo, recusa', async () => {
    const id = await vistoria();
    const vazia = await request(app).post(`/api/vistorias/${id}/coleta/enviar`).set(bearer(vistoriador));
    expect(vazia.status).toBe(400);
    expect(vazia.body.erro.codigo).toBe('COLETA_VAZIA');

    await salvar(id, { comodos: { sala: { Quantidade: 1, Estrutura: 'Bom' } }, dadosGerais: { condicoesclimaticas: 'Sol' } });
    await foto(id);
    const res = await request(app).post(`/api/vistorias/${id}/coleta/enviar`).set(bearer(vistoriador));
    expect(res.status).toBe(202);
    expect(res.body.geracao).toMatchObject({ status: 'pendente' });
    expect(await aguardarGeracao(id)).toBe('concluido');
    const [v] = await sql`SELECT status, relatorio_arquivo FROM vistoria WHERE idvistoria = ${id}`;
    expect(v.status).toBe(STATUS.aguardandoValidacao);
    expect(v.relatorio_arquivo).toBeTruthy();
  });
});
