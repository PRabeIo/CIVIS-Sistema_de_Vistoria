// O5: healthcheck. Confere a API e o banco (com limite de tempo); não expõe dados internos.
import db from '../config/db';

const LIMITE_MS = 2000;
const inicio = Date.now();

export interface Saude {
  status: 'ok' | 'erro';
  banco: 'ok' | 'indisponivel';
  uptime_s: number;
  versao: string;
}

export async function verificarSaude(): Promise<Saude> {
  let banco: Saude['banco'] = 'ok';
  try {
    await Promise.race([
      db`SELECT 1`,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), LIMITE_MS).unref()),
    ]);
  } catch {
    banco = 'indisponivel';
  }
  return {
    status: banco === 'ok' ? 'ok' : 'erro',
    banco,
    uptime_s: Math.round((Date.now() - inicio) / 1000),
    versao: process.env.npm_package_version || process.env.APP_VERSION || 'dev',
  };
}
