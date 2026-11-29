-- 0011_dados_vistoria_relatorio (D3, D4, R1).
--
-- D3: os dados preenchidos pelo vistoriador ficam no banco (por cômodo) e as fotos no storage
-- privado. O PDF passa a ser derivado desses dados e pode ser regerado sem reenviar o formulário.
-- R1: cada PDF gerado é uma versão (com hash SHA-256); `vistoria.relatorio_arquivo` continua
-- apontando para a versão atual.
-- D4: `relatoriotecnico` (nunca usada) sai; `imovel.vistoriasrealizadas` (nunca atualizada) sai e
-- passa a ser calculada; `condicoesclimaticas` e `imprevistos` passam a ser preenchidas pelo
-- vistoriador e entram no relatório.

DROP TABLE public.relatoriotecnico;
ALTER TABLE public.imovel DROP COLUMN vistoriasrealizadas;

CREATE TABLE public.vistoria_comodo (
  idvistoria INT NOT NULL REFERENCES public.vistoria(idvistoria) ON DELETE CASCADE,
  comodo VARCHAR(20) NOT NULL CHECK (comodo IN ('quartos', 'banheiros', 'sala', 'cozinha', 'varanda')),
  quantidade INT NOT NULL CHECK (quantidade BETWEEN 0 AND 50),
  estados JSONB NOT NULL DEFAULT '{}'::jsonb, -- { "Estrutura": "Bom", "Pintura": "Ruim", ... }
  observacoes TEXT,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (idvistoria, comodo)
);

CREATE TABLE public.vistoria_foto (
  id BIGSERIAL PRIMARY KEY,
  idvistoria INT NOT NULL REFERENCES public.vistoria(idvistoria) ON DELETE CASCADE,
  comodo VARCHAR(20) NOT NULL,
  storage_chave TEXT NOT NULL UNIQUE,
  tipo VARCHAR(40) NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_vistoria_foto_vistoria ON public.vistoria_foto(idvistoria, comodo);

CREATE TABLE public.relatorio (
  id BIGSERIAL PRIMARY KEY,
  idvistoria INT NOT NULL REFERENCES public.vistoria(idvistoria) ON DELETE CASCADE,
  versao INT NOT NULL,
  storage_chave TEXT NOT NULL UNIQUE,
  sha256 CHAR(64),                  -- NULL só nas versões importadas abaixo (PDF anterior ao R1)
  gerado_por_ia BOOLEAN NOT NULL DEFAULT FALSE,
  gerado_por INT REFERENCES public.usuario(id) ON DELETE SET NULL,
  gerado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (idvistoria, versao)
);

-- PDFs que já existem viram a versão 1.
INSERT INTO public.relatorio (idvistoria, versao, storage_chave, gerado_por)
SELECT idvistoria, 1, relatorio_arquivo, idvistoriador
FROM public.vistoria
WHERE relatorio_arquivo IS NOT NULL;
