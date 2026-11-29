-- 0010_soft_delete (D2): exclusão lógica de cliente, funcionário, empreendimento e imóvel.
--
-- "Excluir" passa a marcar `excluido_em` (e, para usuários, `ativo = false`): o registro some das
-- listagens e do login, mas as vistorias antigas continuam com cliente, imóvel, empreendimento e
-- vistoriador no histórico. A aplicação recusa (409) a exclusão quando há vistoria em aberto.
--
-- As FKs que apagavam ou anulavam vistorias em cascata (e deixavam vistorias "invisíveis", sem
-- imóvel ou sem cliente) passam a RESTRICT: apagar de verdade algo que tem vistoria é erro.
-- Continua havendo exclusão física só onde não há histórico (LGPD: cliente sem vistorias nem imóveis).

ALTER TABLE public.usuario ADD COLUMN excluido_em TIMESTAMPTZ;
ALTER TABLE public.empreendimento ADD COLUMN excluido_em TIMESTAMPTZ;
ALTER TABLE public.imovel ADD COLUMN excluido_em TIMESTAMPTZ;

ALTER TABLE public.imovel
  DROP CONSTRAINT imovel_idempreendimento_fkey,
  ADD CONSTRAINT imovel_idempreendimento_fkey
    FOREIGN KEY (idempreendimento) REFERENCES public.empreendimento(idempreendimento) ON DELETE RESTRICT,
  DROP CONSTRAINT imovel_idcliente_fkey,
  ADD CONSTRAINT imovel_idcliente_fkey
    FOREIGN KEY (idcliente) REFERENCES public.cliente(idcliente) ON DELETE RESTRICT;

ALTER TABLE public.vistoria
  DROP CONSTRAINT vistoria_idcliente_fkey,
  ADD CONSTRAINT vistoria_idcliente_fkey
    FOREIGN KEY (idcliente) REFERENCES public.cliente(idcliente) ON DELETE RESTRICT,
  DROP CONSTRAINT vistoria_idimovel_fkey,
  ADD CONSTRAINT vistoria_idimovel_fkey
    FOREIGN KEY (idimovel) REFERENCES public.imovel(idimovel) ON DELETE RESTRICT,
  DROP CONSTRAINT vistoria_idvistoriador_fkey,
  ADD CONSTRAINT vistoria_idvistoriador_fkey
    FOREIGN KEY (idvistoriador) REFERENCES public.funcionario(id) ON DELETE RESTRICT;

-- Listagens filtram os ativos
CREATE INDEX idx_imovel_empreendimento_ativo ON public.imovel(idempreendimento) WHERE excluido_em IS NULL;
