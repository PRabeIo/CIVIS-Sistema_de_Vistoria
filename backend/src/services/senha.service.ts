// E3: "esqueci minha senha". O token vai só no e-mail; no banco fica o SHA-256 dele.
// Uso único, expira em 1 h; pedir de novo invalida os anteriores; redefinir encerra todas as sessões.
import { createHash, randomBytes } from 'crypto';
import db from '../config/db';
import { emTransacao } from '../config/transacao';
import { AppError } from '../domain/erros';
import { templates } from '../emails/templates';
import { enviar, urlDoApp } from './email.service';
import { revogarTodas } from './sessao.service';
import * as usuarioService from './usuario.service';

export const VALIDADE_TOKEN_MIN = 60;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Cria o token e manda o link. Não revela se o e-mail existe: quem chama responde sempre igual.
 * Usuário inexistente, inativo ou excluído não recebe nada.
 */
export async function solicitar(email: string): Promise<void> {
  const [u] = await db<{ id: number; nome: string | null }[]>`
    SELECT u.id, COALESCE(c.nome, f.nome) AS nome
    FROM usuario u
    LEFT JOIN cliente c ON c.idcliente = u.id
    LEFT JOIN funcionario f ON f.id = u.id
    WHERE u.email = ${email} AND u.ativo AND u.excluido_em IS NULL
  `;
  if (!u) return;

  const token = randomBytes(32).toString('base64url');
  await emTransacao(async (tx) => {
    await tx`UPDATE redefinicao_senha SET usado_em = now() WHERE usuario_id = ${u.id} AND usado_em IS NULL`;
    await tx`
      INSERT INTO redefinicao_senha (usuario_id, token_hash, expira_em)
      VALUES (${u.id}, ${hash(token)}, now() + ${`${VALIDADE_TOKEN_MIN} minutes`}::interval)
    `;
  });
  enviar(templates.redefinicaoSenha(email, u.nome || 'usuário', urlDoApp(`/redefinir-senha?token=${encodeURIComponent(token)}`)));
}

const INVALIDO = 'Link inválido ou expirado. Peça um novo em "Esqueci minha senha".';

/** Troca a senha com o token (uma vez só) e encerra todas as sessões do usuário. */
export async function redefinir(token: string, senhaNova: string): Promise<void> {
  const novoHash = await usuarioService.hashSenha(usuarioService.validarSenha(senhaNova));
  await emTransacao(async (tx) => {
    const [r] = await tx<{ id: number; usuario_id: number }[]>`
      SELECT r.id, r.usuario_id
      FROM redefinicao_senha r
      JOIN usuario u ON u.id = r.usuario_id
      WHERE r.token_hash = ${hash(token)} AND r.usado_em IS NULL AND r.expira_em > now()
        AND u.ativo AND u.excluido_em IS NULL
      FOR UPDATE OF r
    `;
    if (!r) throw new AppError(400, 'TOKEN_INVALIDO', INVALIDO);
    await tx`UPDATE redefinicao_senha SET usado_em = now() WHERE id = ${r.id}`;
    await tx`UPDATE usuario SET senha_hash = ${novoHash} WHERE id = ${r.usuario_id}`;
    await revogarTodas(r.usuario_id, undefined, tx);
  });
}
