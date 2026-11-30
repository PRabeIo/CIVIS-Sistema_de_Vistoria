// Um só .env, na raiz do repositório, para o backend, o frontend (só as variáveis VITE_*) e o
// docker compose. Vale para src/config e dist/config (mesma profundidade). Se o arquivo não existir
// (imagem Docker, CI), nada acontece: o ambiente vem de fora. Nunca sobrescreve o que já está definido.
// Nos testes não é lido: o ambiente deles é só o do vitest.config.mjs, igual em qualquer máquina.
import path from 'path';
import dotenv from 'dotenv';

export const ARQUIVO_ENV = path.resolve(__dirname, '..', '..', '..', '.env');

if (process.env.NODE_ENV !== 'test') dotenv.config({ path: ARQUIVO_ENV, quiet: true });
