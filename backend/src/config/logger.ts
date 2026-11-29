// O5: logs estruturados (JSON, uma linha por evento) com o id da requisição.
// Nunca vão para o log: senha, tokens, cookies, Authorization, CPF (redact abaixo) nem query strings.
import type { IncomingMessage, ServerResponse } from 'http';
import pino from 'pino';
import pinoHttp from 'pino-http';

const CAMPOS_SENSIVEIS = [
  'senha',
  'senhaAtual',
  'senhaNova',
  'senha_hash',
  'token',
  'refresh',
  'cpf',
  'assinatura',
].flatMap((c) => [c, `*.${c}`, `*.*.${c}`]);

/** Opções do logger (exportadas para o teste conferir o que é ocultado). */
export const opcoesLogger: pino.LoggerOptions = {
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: { app: 'civis-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      ...CAMPOS_SENSIVEIS,
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
    ],
    censor: '[oculto]',
  },
};

export const logger = pino(opcoesLogger);

type Req = IncomingMessage & { id?: string; originalUrl?: string; usuario?: { sub: number; papel: string } };

/** Log de cada requisição: método, caminho (sem query), status, tempo, usuário. 5xx = error, 4xx = warn. */
export const logRequisicoes = pinoHttp({
  logger,
  genReqId: (req) => (req as Req).id ?? '',
  customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
  customProps: (req) => {
    const u = (req as Req).usuario;
    return u ? { usuario: { id: u.sub, papel: u.papel } } : {};
  },
  serializers: {
    req: (req: Req) => ({ id: req.id, method: req.method, url: String(req.originalUrl ?? req.url ?? '').split('?')[0] }),
    res: (res: ServerResponse) => ({ statusCode: res.statusCode }),
  },
  // o healthcheck é chamado o tempo todo pelo balanceador: não polui o log
  autoLogging: { ignore: (req) => (req as Req).url === '/health' },
});
