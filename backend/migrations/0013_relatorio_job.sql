-- 0013_relatorio_job (R2): geração do relatório fora da requisição.
-- O envio do formulário grava os dados e cria um job; um worker (no próprio processo da API, a cada
-- poucos segundos, e logo após cada pedido) monta o PDF com a IA e conclui a transição.
-- Vários processos podem rodar o worker: cada um pega um job com FOR UPDATE SKIP LOCKED.

CREATE TABLE public.relatorio_job (
  id BIGSERIAL PRIMARY KEY,
  idvistoria INT NOT NULL REFERENCES public.vistoria(idvistoria) ON DELETE CASCADE,
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('gerar', 'regerar')),
  status VARCHAR(12) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'processando', 'concluido', 'erro')),
  ator_id INT REFERENCES public.usuario(id) ON DELETE SET NULL,
  ator_papel VARCHAR(20) NOT NULL,
  erro TEXT,
  tentativas INT NOT NULL DEFAULT 0,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  iniciado_em TIMESTAMPTZ,
  concluido_em TIMESTAMPTZ
);

-- Um job ativo por vistoria (o vistoriador não dispara duas gerações ao mesmo tempo).
CREATE UNIQUE INDEX relatorio_job_um_ativo ON public.relatorio_job (idvistoria)
  WHERE status IN ('pendente', 'processando');
CREATE INDEX idx_relatorio_job_pendente ON public.relatorio_job (id) WHERE status = 'pendente';
