// R4 (IA configurável, tempo limite, novas tentativas), driver Supabase do storage (S2, contra um
// servidor falso local) e listagens de imóveis — O4: cobertura de services.
import http from 'http';
import type { AddressInfo } from 'net';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import { STATUS } from '../src/domain/vistoriaStatus';
import { definirClienteIA, gerarRelatorioIA, MODELO_PADRAO } from '../src/services/relatorioAI.service.js';
import * as storage from '../src/services/storage.service';
import { USUARIOS_SEED } from '../scripts/seed';
import { tokenDe } from './helpers/auth';

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

const RESPOSTA_OK = {
  resumo_executivo: 'Imóvel em bom estado.',
  introducao: 'Não informado',
  conclusao: 'Apto para entrega.',
  nao_conformidades: [],
  recomendacoes_gerais: ['Repintar o quarto 2'],
  achados_por_comodo: [
    {
      comodo: 'Sala',
      quantidade: '1',
      descricao_tecnica: 'Sem patologias.',
      pontos_atencao: ['Não informado', 'Rodapé solto'],
      recomendacoes: [],
      severidade: 1,
      referencia_imagens: '',
    },
  ],
};

/** Cliente falso da IA: devolve as respostas da fila, em ordem (string = texto; Error = falha; null = nunca responde). */
function iaFalsa(respostas: (string | Error | null)[]) {
  const chamadas: { model: string }[] = [];
  definirClienteIA({
    models: {
      generateContent: async (args: { model: string }) => {
        chamadas.push(args);
        const r = respostas.shift();
        if (r instanceof Error) throw r;
        if (r === null) return new Promise(() => {});
        return { text: r };
      },
    },
  });
  return chamadas;
}

const ENV_IA = ['GEMINI_MODEL', 'GEMINI_TIMEOUT_MS', 'GEMINI_TENTATIVAS'];
afterEach(() => {
  definirClienteIA(null);
  for (const k of ENV_IA) delete process.env[k];
});

describe('R4: IA configurável, com tempo limite e novas tentativas', () => {
  it('usa o modelo do env e limpa "Não informado"; aceita JSON com texto em volta', async () => {
    process.env.GEMINI_MODEL = 'modelo-de-teste';
    const chamadas = iaFalsa([`Segue o JSON:\n${JSON.stringify(RESPOSTA_OK)}\nObrigado.`]);
    const r = await gerarRelatorioIA({ comodos: {} });
    expect(chamadas.map((c) => c.model)).toEqual(['modelo-de-teste']);
    expect(r.introducao).toBe('');
    expect(r.achados_por_comodo[0].pontos_atencao).toEqual(['Rodapé solto']);
  });

  it('sem GEMINI_MODEL usa o modelo padrão', async () => {
    const chamadas = iaFalsa([JSON.stringify(RESPOSTA_OK)]);
    await gerarRelatorioIA({});
    expect(chamadas[0].model).toBe(MODELO_PADRAO);
  });

  it('JSON inválido ou erro na 1ª tentativa: tenta de novo', async () => {
    const chamadas = iaFalsa(['isto não é JSON', JSON.stringify(RESPOSTA_OK)]);
    expect((await gerarRelatorioIA({})).conclusao).toBe('Apto para entrega.');
    expect(chamadas).toHaveLength(2);

    const erro = iaFalsa([new Error('503'), JSON.stringify(RESPOSTA_OK)]);
    await gerarRelatorioIA({});
    expect(erro).toHaveLength(2);
  });

  it('esgota as tentativas e lança (quem chama usa o texto padrão)', async () => {
    process.env.GEMINI_TENTATIVAS = '3';
    const chamadas = iaFalsa([new Error('a'), JSON.stringify({ achados_por_comodo: 'x' }), new Error('c')]);
    await expect(gerarRelatorioIA({})).rejects.toThrow('c');
    expect(chamadas).toHaveLength(3);
  });

  it('IA que não responde: tempo limite', async () => {
    process.env.GEMINI_TIMEOUT_MS = '50';
    process.env.GEMINI_TENTATIVAS = '1';
    iaFalsa([null]);
    await expect(gerarRelatorioIA({})).rejects.toThrow(/não respondeu em 50 ms/);
  });

  it('textos longos da IA são cortados', async () => {
    iaFalsa([JSON.stringify({ ...RESPOSTA_OK, conclusao: 'x'.repeat(10_000) })]);
    expect((await gerarRelatorioIA({})).conclusao?.length).toBeLessThanOrEqual(4000);
  });
});

describe('S2: driver Supabase do storage (servidor falso)', () => {
  const arquivos = new Map<string, Buffer>();
  const cabecalhos: http.IncomingHttpHeaders[] = [];
  let falhar = false;
  let servidor: http.Server;
  const antes = { ...process.env };

  beforeAll(async () => {
    servidor = http.createServer((req, res) => {
      cabecalhos.push(req.headers);
      const corpo: Buffer[] = [];
      req.on('data', (c) => corpo.push(c));
      req.on('end', () => {
        const url = req.url ?? '';
        if (falhar) return res.writeHead(500).end();
        const assinar = url.match(/^\/storage\/v1\/object\/sign\/relatorios\/(.+)$/);
        if (assinar) {
          if (!arquivos.has(assinar[1])) return res.writeHead(400).end();
          return res.writeHead(200, { 'Content-Type': 'application/json' }).end(
            JSON.stringify({ signedURL: `/object/sign/relatorios/${assinar[1]}?token=abc` }),
          );
        }
        const obj = url.match(/^\/storage\/v1\/object\/relatorios\/(.+)$/);
        if (obj && req.method === 'POST') {
          arquivos.set(obj[1], Buffer.concat(corpo));
          return res.writeHead(200).end('{}');
        }
        if (obj && req.method === 'DELETE') {
          return arquivos.delete(obj[1]) ? res.writeHead(200).end('[]') : res.writeHead(404).end();
        }
        if (obj && req.method === 'GET') {
          const a = arquivos.get(obj[1]);
          return a ? res.writeHead(200).end(a) : res.writeHead(404).end();
        }
        res.writeHead(404).end();
      });
    });
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    Object.assign(process.env, {
      STORAGE_DRIVER: 'supabase',
      SUPABASE_URL: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/`,
      SUPABASE_SERVICE_ROLE_KEY: 'chave-teste',
      SUPABASE_BUCKET_RELATORIOS: 'relatorios',
    });
  });
  afterAll(async () => {
    process.env = antes;
    await new Promise((r) => servidor.close(r));
  });

  it('salva, lê e gera URL assinada; arquivo inexistente → null', async () => {
    const pdf = Buffer.from('%PDF-1.4 teste');
    await storage.salvar('relatorios/vistoria-1/abc.pdf', pdf, 'application/pdf');
    expect(await storage.ler('relatorios/vistoria-1/abc.pdf')).toEqual(pdf);
    const acesso = await storage.acesso('relatorios/vistoria-1/abc.pdf');
    expect(acesso).toMatchObject({ tipo: 'url' });
    expect((acesso as { url: string }).url).toMatch(/\/storage\/v1\/object\/sign\/relatorios\/relatorios\/vistoria-1\/abc\.pdf\?token=abc$/);
    expect(await storage.acesso('relatorios/nao-existe.pdf')).toBeNull();
    expect(await storage.ler('relatorios/nao-existe.pdf')).toBeNull();
    // a chave de serviço vai nos dois cabeçalhos que o Supabase exige
    expect(cabecalhos.every((h) => h.authorization === 'Bearer chave-teste' && h.apikey === 'chave-teste')).toBe(true);
  });

  it('U9: remover apaga o arquivo; remover de novo não é erro', async () => {
    await storage.salvar('fotos/vistoria-1/x.png', Buffer.from('png'), 'image/png');
    await storage.remover('fotos/vistoria-1/x.png');
    expect(await storage.ler('fotos/vistoria-1/x.png')).toBeNull();
    await expect(storage.remover('fotos/vistoria-1/x.png')).resolves.toBeUndefined();
  });

  it('storage fora do ar: salvar, ler e assinar lançam; chave com ".." é recusada', async () => {
    falhar = true;
    try {
      await expect(storage.salvar('relatorios/x.pdf', Buffer.from('x'), 'application/pdf')).rejects.toThrow(/HTTP 500/);
      await expect(storage.ler('relatorios/x.pdf')).rejects.toThrow(/HTTP 500/);
      await expect(storage.acesso('relatorios/x.pdf')).rejects.toThrow(/HTTP 500/);
      await expect(storage.remover('relatorios/x.pdf')).rejects.toThrow(/HTTP 500/);
    } finally {
      falhar = false;
    }
    await expect(storage.salvar('../fora.pdf', Buffer.from('x'), 'application/pdf')).rejects.toThrow(/inválida/);
  });
});

describe('Imóveis: listagens do admin e do cliente', () => {
  let admin: string;
  let cliente: string;
  let idCliente: number;
  let idEmpreendimento: number;

  beforeAll(async () => {
    [admin, cliente] = await Promise.all([tokenDe('admin'), tokenDe('cliente')]);
    [{ id: idCliente }] = await sql`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.cliente.email}`;
    [{ idempreendimento: idEmpreendimento }] = await sql`SELECT idempreendimento FROM empreendimento WHERE excluido_em IS NULL LIMIT 1`;
  });
  afterAll(async () => {
    await sql.end();
  });

  it('órfãos, vistorias do cliente, disponíveis para agendar, meu imóvel e edição', async () => {
    const [{ idimovel: orfao }] = await sql`
      INSERT INTO imovel (descricao, numero, idcliente, idempreendimento)
      VALUES ('Sem vistoria', '9', ${idCliente}, ${idEmpreendimento}) RETURNING idimovel`;
    const criado = await request(app)
      .post('/api/imoveis')
      .set(bearer(admin))
      .send({ descricao: 'Apto O4', bloco: 'Z', numero: '404', idcliente: idCliente, idempreendimento: idEmpreendimento });
    const { idimovel } = criado.body.imovel;
    const ids = (res: request.Response) => res.body.map((x: { idimovel: number }) => x.idimovel);

    const orfaos = await request(app).get(`/api/imoveis/orfaos?empreendimentoid=${idEmpreendimento}`).set(bearer(admin));
    expect(ids(orfaos)).toContain(orfao);
    expect(ids(orfaos)).not.toContain(idimovel);

    const doCliente = await request(app).get(`/api/imoveis/cliente/${idCliente}`).set(bearer(admin));
    expect(ids(doCliente)).toContain(idimovel);
    const disponiveis = await request(app).get(`/api/imoveis/cliente/${idCliente}/disponiveis`).set(bearer(admin));
    expect(ids(disponiveis)).toContain(idimovel);

    const meu = await request(app).get(`/api/imoveis/me/${idimovel}`).set(bearer(cliente));
    expect(meu.status).toBe(200);
    expect(meu.body).toMatchObject({ idimovel, status_vistoria: STATUS.aguardandoAgendamento, tipo_vistoria: 'entrega', total_vistorias: 1 });
    expect((await request(app).get('/api/imoveis/me/999999').set(bearer(cliente))).status).toBe(404);

    const editado = await request(app).put(`/api/imoveis/${idimovel}`).set(bearer(admin)).send({ numero: '405' });
    expect(editado.status).toBe(200);
    expect(editado.body).toMatchObject({ numero: '405', bloco: 'Z' });
    expect((await request(app).put('/api/imoveis/999999').set(bearer(admin)).send({ numero: '1' })).status).toBe(404);
  });
});
