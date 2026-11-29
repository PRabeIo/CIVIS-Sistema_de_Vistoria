-- 0012_email_senha (E2, E3).
-- E2: marca do lembrete de 24 h (zerada quando a vistoria é reagendada).
-- E3: tokens de redefinição de senha: só o SHA-256 do token fica no banco; uso único; expiram em 1 h.

ALTER TABLE public.vistoria ADD COLUMN lembrete_enviado_em TIMESTAMPTZ;

CREATE TABLE public.redefinicao_senha (
  id BIGSERIAL PRIMARY KEY,
  usuario_id INT NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expira_em TIMESTAMPTZ NOT NULL,
  usado_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_redefinicao_senha_usuario ON public.redefinicao_senha(usuario_id);
