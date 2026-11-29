// O5: healthcheck e logs estruturados sem dados sensíveis.
import { Writable } from 'stream';
import pino from 'pino';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { opcoesLogger } from '../src/config/logger';

afterAll(async () => {
  await sql.end();
});

describe('O5: healthcheck', () => {
  it('GET /health confere API e banco, sem cache e sem dados internos', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ status: 'ok', banco: 'ok' });
    expect(Object.keys(res.body).sort()).toEqual(['banco', 'status', 'uptime_s', 'versao']);
  });
});

describe('O5: logs estruturados', () => {
  function capturar() {
    const linhas: string[] = [];
    const destino = new Writable({
      write(chunk, _enc, cb) {
        linhas.push(String(chunk));
        cb();
      },
    });
    const log = pino({ ...opcoesLogger, level: 'info' }, destino);
    return { log, linhas: () => linhas.map((l) => JSON.parse(l)) };
  }

  it('JSON por linha, com o nome da aplicação', () => {
    const { log, linhas } = capturar();
    log.info({ idvistoria: 7 }, 'teste');
    const [l] = linhas();
    expect(l).toMatchObject({ app: 'civis-api', msg: 'teste', idvistoria: 7, level: 30 });
    expect(typeof l.time).toBe('string');
  });

  it('senha, token, CPF e cabeçalhos de sessão saem ocultos', () => {
    const { log, linhas } = capturar();
    log.info(
      {
        senha: 'Segredo123',
        body: { senhaNova: 'Outra123', token: 'abc', cpf: '52998224725' },
        req: { headers: { authorization: 'Bearer x', cookie: 'civis_at=y' } },
      },
      'dados sensíveis',
    );
    const texto = JSON.stringify(linhas()[0]);
    for (const segredo of ['Segredo123', 'Outra123', '"abc"', '52998224725', 'Bearer x', 'civis_at=y']) {
      expect(texto).not.toContain(segredo);
    }
    expect(texto).toContain('[oculto]');
  });
});
