// E1: envio de e-mails com provedor configurável.
// - EMAIL_DRIVER=smtp: qualquer SMTP (Resend, SES, SendGrid, Mailgun... todos oferecem SMTP).
// - EMAIL_DRIVER=ethereal (padrão em dev): caixa de teste; o link para ver a mensagem vai para o log.
// - EMAIL_DRIVER=log (padrão nos testes): não envia; guarda em memória (`caixaDeSaida`) e loga o assunto.
// O envio nunca derruba a requisição nem o servidor (B13): `enviar` agenda e registra a falha no log.
import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../config/logger';

export interface Mensagem {
  para: string;
  assunto: string;
  html: string;
  texto: string;
}

type Driver = 'smtp' | 'ethereal' | 'log';

function driver(): Driver {
  const d = process.env.EMAIL_DRIVER;
  if (d === 'smtp' || d === 'ethereal' || d === 'log') return d;
  return process.env.NODE_ENV === 'test' ? 'log' : 'ethereal';
}

const remetente = () => process.env.EMAIL_FROM || '"CIVIS" <no-reply@civis.local>';

/** Endereço do frontend, para os links dos e-mails. */
export function urlDoApp(caminho = ''): string {
  const base = (process.env.APP_URL || process.env.CORS_ORIGIN?.split(',')[0] || 'http://localhost:5173').replace(/\/$/, '');
  return `${base}${caminho}`;
}

// Estado compartilhado por processo: nos testes o app (via require) e o arquivo de teste (via import)
// podem carregar cópias diferentes deste módulo; o estado fica em globalThis para as duas verem o mesmo.
const g = globalThis as unknown as { __civisEmail?: { caixa: Mensagem[]; pendentes: Set<Promise<void>> } };
const estado = (g.__civisEmail ??= { caixa: [], pendentes: new Set() });

/** Mensagens "enviadas" com EMAIL_DRIVER=log (testes e diagnóstico). */
export const caixaDeSaida: Mensagem[] = estado.caixa;

let transporter: Promise<Transporter> | null = null;

function obterTransporter(): Promise<Transporter> {
  if (transporter) return transporter;
  transporter = (async () => {
    if (driver() === 'smtp') {
      return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });
    }
    const conta = await nodemailer.createTestAccount();
    logger.info('e-mail: Ethereal pronto (dev); os e-mails não saem de verdade, o link de cada um vai para o log');
    return nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: { user: conta.user, pass: conta.pass },
    });
  })();
  // falhou ao preparar (ex.: Ethereal fora do ar): tenta de novo no próximo envio
  transporter.catch(() => {
    transporter = null;
  });
  return transporter;
}

/** Envia agora e espera (lança em caso de erro). Use `enviar` no fluxo normal. */
export async function enviarAgora(m: Mensagem): Promise<void> {
  if (driver() === 'log') {
    caixaDeSaida.push(m);
    // dev: mostra o texto (com os links) no console, como o link do Ethereal; produção exige smtp (env.ts)
    logger.info({ assunto: m.assunto, texto: m.texto }, 'e-mail (driver log)');
    return;
  }
  const t = await obterTransporter();
  const info = await t.sendMail({ from: remetente(), to: m.para, subject: m.assunto, html: m.html, text: m.texto });
  const link = nodemailer.getTestMessageUrl(info);
  if (link) logger.info({ assunto: m.assunto, link }, 'e-mail enviado (Ethereal)');
}

const pendentes = estado.pendentes;

/** Roda `fn` fora do fluxo da requisição; erro só vai para o log (nunca derruba nada). */
export function emSegundoPlano(descricao: string, fn: () => Promise<void>): void {
  const p: Promise<void> = Promise.resolve()
    .then(fn)
    .catch((err) => logger.error({ err, tarefa: descricao }, 'falha em tarefa de e-mail'))
    .finally(() => pendentes.delete(p));
  pendentes.add(p);
}

/**
 * Agenda o envio. Não loga o conteúdo (pode ter dados pessoais ou links de redefinição de senha).
 */
export function enviar(m: Mensagem): void {
  emSegundoPlano(`enviar "${m.assunto}"`, () => enviarAgora(m));
}

/** Espera os envios agendados (testes e desligamento do servidor). */
export async function aguardarEnvios(): Promise<void> {
  while (pendentes.size) await Promise.all([...pendentes]);
}

/** Prepara o provedor na subida (só para avisar cedo no log se ele não responder). */
export async function iniciarEmail(): Promise<void> {
  if (driver() === 'log') return;
  await obterTransporter();
}
