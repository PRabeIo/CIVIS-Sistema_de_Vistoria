-- 0009_tipo_vistoria (F4): um imóvel pode ter várias vistorias ao longo do tempo
-- (entrega das chaves, periódica, saída). Só uma pode estar em aberto por vez.

ALTER TABLE public.vistoria
  ADD COLUMN tipo VARCHAR(20) NOT NULL DEFAULT 'entrega'
  CONSTRAINT vistoria_tipo_chk CHECK (tipo IN ('entrega', 'periodica', 'saida'));

-- Uma vistoria em aberto (não finalizada nem cancelada) por imóvel. A API confere antes e responde
-- 409 VISTORIA_EM_ABERTO; o índice garante a regra mesmo com duas requisições simultâneas.
CREATE UNIQUE INDEX vistoria_uma_aberta_por_imovel ON public.vistoria (idimovel)
  WHERE status NOT IN ('Vistoria Finalizada', 'Vistoria Cancelada');
