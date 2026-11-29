// E1 (envio fora da requisição), E2 (e-mails por evento + lembrete) e E3 (esqueci minha senha).
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { STATUS } from '../src/domain/vistoriaStatus';
import { aguardarEnvios, caixaDeSaida } from '../src/services/email.service';
import { enviarLembretes } from '../src/services/notificacao.service';
import { SENHA_PADRAO, USUARIOS_SEED } from '../scripts/seed';
import { loginComo, tokenDe } from './helpers/auth';
import { gerarCpf, gerarEmail } from './helpers/dados';
import { aguardarGeracao } from './helpers/relatorio';

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

let admin: string;
let cliente: string;
let vistoriador: string;
let idCliente: number;
let idVistoriador: number;
let idEmpreendimento: number;

/** E-mails enviados desde o último `beforeEach`, depois de esperar os envios em segundo plano. */
async function enviados() {
  await aguardarEnvios();
  return caixaDeSaida.map((m) => ({ para: m.para, assunto: m.assunto, html: m.html, texto: m.texto }));
}

async function vistoriaEm(status: string, comVistoriador = true, dataagendada: Date | null = null): Promise<number> {
  const [{ idimovel }] = await sql`
    INSERT INTO imovel (descricao, bloco, numero, idcliente, idempreendimento)
    VALUES ('Imóvel E2', 'B', '22', ${idCliente}, ${idEmpreendimento}) RETURNING idimovel`;
  const [{ idvistoria }] = await sql`
    INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status, dataagendada)
    VALUES (${idCliente}, ${idimovel}, ${comVistoriador ? idVistoriador : null}, ${status}, ${dataagendada})
    RETURNING idvistoria`;
  return idvistoria;
}

const daqui = (horas: number) => new Date(Date.now() + horas * 3600 * 1000);
const emDias = (d: number) => new Date(Date.now() + d * 24 * 3600 * 1000).toISOString().slice(0, 10);

beforeAll(async () => {
  [admin, cliente, vistoriador] = await Promise.all([tokenDe('admin'), tokenDe('cliente'), tokenDe('vistoriador')]);
  [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
  [{ id: idVistoriador }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.vistoriador.email}`;
  [{ idempreendimento: idEmpreendimento }] = await sql`SELECT idempreendimento FROM empreendimento LIMIT 1`;
});
beforeEach(async () => {
  await aguardarEnvios();
  caixaDeSaida.length = 0;
});
afterAll(async () => {
  await aguardarEnvios();
  await sql.end();
});

describe('E2: e-mails por evento', () => {
  it('cadastro do imóvel avisa o cliente para agendar', async () => {
    const res = await request(app)
      .post('/api/imoveis')
      .set(bearer(admin))
      .send({ descricao: 'Apto E2', bloco: 'C', numero: '7', idcliente: idCliente, idempreendimento: idEmpreendimento });
    expect(res.status).toBe(201);
    const m = await enviados();
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ para: USUARIOS_SEED.cliente.email, assunto: 'Sua vistoria está pronta para agendar' });
    expect(m[0].html).toMatch(/\/vistorias\/\d+/); // U7: o link leva direto à vistoria
    expect(m[0].texto).toContain('Bloco C · Nº 7');
  });

  it('agendar avisa cliente e vistoriador atribuído; reagendar avisa o outro participante com o motivo', async () => {
    const id = await vistoriaEm(STATUS.aguardandoAgendamento);
    await request(app).put(`/api/vistorias/${id}/agendar`).set(bearer(cliente)).send({ dataagendada: emDias(30), horaagendada: '09:00' });
    expect((await enviados()).map((m) => [m.para, m.assunto])).toEqual([
      [USUARIOS_SEED.cliente.email, 'Vistoria agendada'],
      [USUARIOS_SEED.vistoriador.email, 'Vistoria agendada'],
    ]);

    caixaDeSaida.length = 0;
    await request(app)
      .put(`/api/vistorias/${id}/reagendar`)
      .set(bearer(cliente))
      .send({ dataagendada: emDias(31), horaagendada: '09:00', motivo: 'Viagem <b>urgente</b>' });
    const m = await enviados();
    expect(m.map((x) => [x.para, x.assunto])).toEqual([[USUARIOS_SEED.vistoriador.email, 'Vistoria reagendada']]);
    expect(m[0].texto).toContain('Motivo: Viagem <b>urgente</b>');
    expect(m[0].html).toContain('Viagem &lt;b&gt;urgente&lt;/b&gt;'); // escapado no HTML
  });

  it('relatório pronto → cliente; validado → vistoriador; finalizado → cliente', async () => {
    const id = await vistoriaEm(STATUS.emAndamento);
    await request(app)
      .post('/api/relatorio/gerar')
      .set(bearer(vistoriador))
      .field('idVistoria', String(id))
      .field('comodos', JSON.stringify({ sala: { Quantidade: '1', Estrutura: 'Bom' } }));
    await aguardarGeracao(id);
    expect((await enviados()).map((m) => [m.para, m.assunto])).toEqual([
      [USUARIOS_SEED.cliente.email, 'O relatório da sua vistoria está pronto'],
    ]);

    caixaDeSaida.length = 0;
    await request(app).put(`/api/vistorias/${id}/validar`).set(bearer(cliente));
    expect((await enviados()).map((m) => [m.para, m.assunto])).toEqual([
      [USUARIOS_SEED.vistoriador.email, 'Relatório validado pelo cliente'],
    ]);

    caixaDeSaida.length = 0;
    await request(app).put(`/api/vistorias/${id}/finalizar`).set(bearer(vistoriador));
    expect((await enviados()).map((m) => [m.para, m.assunto])).toEqual([[USUARIOS_SEED.cliente.email, 'Vistoria concluída']]);
  });

  it('rejeição avisa o vistoriador; sem revisões restantes, avisa os admins', async () => {
    const id = await vistoriaEm(STATUS.aguardandoValidacao);
    await request(app).put(`/api/vistorias/${id}/rejeitar`).set(bearer(cliente)).send({ motivo: 'Faltou a varanda' });
    const m = await enviados();
    expect(m.map((x) => [x.para, x.assunto])).toEqual([[USUARIOS_SEED.vistoriador.email, 'Correção pedida no relatório']]);
    expect(m[0].texto).toContain('Faltou a varanda');

    const esgotada = await vistoriaEm(STATUS.aguardandoValidacao);
    await sql`UPDATE vistoria SET revisoes = 2 WHERE idvistoria = ${esgotada}`;
    caixaDeSaida.length = 0;
    await request(app).put(`/api/vistorias/${esgotada}/rejeitar`).set(bearer(cliente)).send({ motivo: 'De novo' });
    const paraAdmins = await enviados();
    expect(paraAdmins.length).toBeGreaterThan(0);
    expect(paraAdmins.every((x) => x.assunto === 'Vistoria aguardando sua análise')).toBe(true);
    expect(paraAdmins.map((x) => x.para)).toContain(USUARIOS_SEED.admin.email);
  });

  it('cancelamento avisa cliente e vistoriador; atribuição avisa o vistoriador', async () => {
    const id = await vistoriaEm(STATUS.agendada, false, daqui(24 * 40));
    await request(app).put(`/api/vistorias/${id}/atribuir`).set(bearer(admin)).send({ idvistoriador: idVistoriador });
    expect((await enviados()).map((m) => [m.para, m.assunto])).toEqual([
      [USUARIOS_SEED.vistoriador.email, 'Nova vistoria atribuída a você'],
    ]);

    caixaDeSaida.length = 0;
    await request(app).put(`/api/vistorias/${id}/cancelar`).set(bearer(admin)).send({ motivo: 'Obra atrasada' });
    expect((await enviados()).map((m) => m.para).sort()).toEqual([USUARIOS_SEED.cliente.email, USUARIOS_SEED.vistoriador.email].sort());
  });

  it('falha no envio não afeta a ação (o e-mail é feito depois da resposta)', async () => {
    const antes = process.env.EMAIL_DRIVER;
    process.env.EMAIL_DRIVER = 'smtp';
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = '9'; // porta fechada
    try {
      const id = await vistoriaEm(STATUS.aguardandoValidacao);
      const res = await request(app).put(`/api/vistorias/${id}/validar`).set(bearer(cliente));
      expect(res.status).toBe(200);
      await aguardarEnvios();
      expect((await sql`SELECT status FROM vistoria WHERE idvistoria = ${id}`)[0].status).toBe(STATUS.validada);
    } finally {
      process.env.EMAIL_DRIVER = antes;
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_PORT;
    }
  });
});

describe('E2: lembrete 24 h antes', () => {
  it('envia uma vez para as agendadas nas próximas 24 h; reagendar libera um novo lembrete', async () => {
    const amanha = await vistoriaEm(STATUS.agendada, true, daqui(20));
    const longe = await vistoriaEm(STATUS.agendada, true, daqui(24 * 5));
    // isola o teste: vistorias de outros arquivos (ex.: seed:dev) não entram nesta rodada
    await sql`UPDATE vistoria SET lembrete_enviado_em = now()
              WHERE lembrete_enviado_em IS NULL AND idvistoria NOT IN (${amanha}, ${longe})`;

    await enviarLembretes();
    const m = await enviados();
    const lembretes = m.filter((x) => x.assunto === 'Lembrete: vistoria amanhã');
    expect(lembretes.map((x) => x.para).sort()).toEqual([USUARIOS_SEED.cliente.email, USUARIOS_SEED.vistoriador.email].sort());
    const [a] = await sql`SELECT lembrete_enviado_em FROM vistoria WHERE idvistoria = ${amanha}`;
    const [b] = await sql`SELECT lembrete_enviado_em FROM vistoria WHERE idvistoria = ${longe}`;
    expect(a.lembrete_enviado_em).not.toBeNull();
    expect(b.lembrete_enviado_em).toBeNull();

    caixaDeSaida.length = 0;
    await enviarLembretes();
    expect((await enviados()).filter((x) => x.assunto.startsWith('Lembrete'))).toHaveLength(0);

    await request(app)
      .put(`/api/vistorias/${amanha}/reagendar`)
      .set(bearer(admin))
      .send({ dataagendada: emDias(10), horaagendada: '10:00', motivo: 'Mudança' });
    const [c] = await sql`SELECT lembrete_enviado_em FROM vistoria WHERE idvistoria = ${amanha}`;
    expect(c.lembrete_enviado_em).toBeNull();
  });
});

describe('E3: esqueci minha senha', () => {
  async function novoCliente() {
    const email = gerarEmail('e3');
    const res = await request(app)
      .post('/api/clientes/cadastro')
      .send({ nome: 'Cliente E3', cpf: gerarCpf(), email, senha: SENHA_PADRAO, aceiteTermos: true });
    expect(res.status).toBe(201);
    return email;
  }
  const pedir = (email: string) => request(app).post('/api/auth/esqueci-senha').send({ email });
  const redefinir = (token: string, senha: string) => request(app).post('/api/auth/redefinir-senha').send({ token, senha });
  const tokenDoEmail = (texto: string) => decodeURIComponent(/token=([^\s"&]+)/.exec(texto)![1]);

  it('fluxo completo: link por e-mail, nova senha, sessões antigas encerradas, link de uso único', async () => {
    const email = await novoCliente();
    const sessaoAntiga = (await loginComo(email)).headers['set-cookie'];

    const res = await pedir(email);
    expect(res.status).toBe(200);
    const [m] = (await enviados()).filter((x) => x.para === email);
    expect(m.assunto).toBe('Redefinição de senha – CIVIS');
    const token = tokenDoEmail(m.texto);

    const [salvo] = await sql`SELECT token_hash FROM redefinicao_senha r JOIN usuario u ON u.id = r.usuario_id WHERE u.email = ${email}`;
    expect(salvo.token_hash).not.toContain(token); // só o hash fica no banco

    expect((await redefinir(token, 'NovaSenha123')).status).toBe(200);
    expect((await loginComo(email, 'NovaSenha123')).status).toBe(200);
    expect((await loginComo(email)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Cookie', sessaoAntiga)).status).toBe(401);

    const reuso = await redefinir(token, 'OutraSenha123');
    expect(reuso.status).toBe(400);
    expect(reuso.body.erro.codigo).toBe('TOKEN_INVALIDO');
  });

  it('e-mail inexistente: mesma resposta e nenhum e-mail enviado', async () => {
    const existe = await pedir(USUARIOS_SEED.cliente.email);
    const naoExiste = await pedir('ninguem@civis.test');
    expect(naoExiste.status).toBe(200);
    expect(naoExiste.body).toEqual(existe.body);
    expect((await enviados()).filter((x) => x.para === 'ninguem@civis.test')).toHaveLength(0);
  });

  it('token expirado, token antigo depois de um pedido novo e senha fraca são recusados', async () => {
    const email = await novoCliente();
    await pedir(email);
    const primeiro = tokenDoEmail((await enviados()).find((x) => x.para === email)!.texto);
    caixaDeSaida.length = 0;
    await pedir(email);
    const segundo = tokenDoEmail((await enviados()).find((x) => x.para === email)!.texto);

    expect((await redefinir(primeiro, 'NovaSenha123')).status).toBe(400); // invalidado pelo pedido novo
    expect((await redefinir(segundo, 'curta')).status).toBe(400); // política de senha

    await sql`UPDATE redefinicao_senha SET expira_em = now() - interval '1 minute'
              WHERE usuario_id = (SELECT id FROM usuario WHERE email = ${email}) AND usado_em IS NULL`;
    expect((await redefinir(segundo, 'NovaSenha123')).status).toBe(400);
  });

  it('usuário excluído não recebe link', async () => {
    const email = await novoCliente();
    await sql`UPDATE usuario SET ativo = FALSE, excluido_em = now() WHERE email = ${email}`;
    await pedir(email);
    expect((await enviados()).filter((x) => x.para === email)).toHaveLength(0);
  });
});
