// U10: histórico do vistoriador — as vistorias que ele finalizou, com busca e paginação no backend
// (GET /vistorias/historico). A página antiga ("OFF") era um protótipo com dados fixos.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ROTAS } from "../../../rotas";
import { apiFetch, urlDaApi } from "../../../services/api";
import { Button, Input, Skeleton, Table, type Coluna } from "../../../ui";
import { rotuloTipo } from "../../../utils/tipoVistoria";
import "../../HomeAdm/Painel/painel.css";

interface Item {
  idvistoria: number;
  tipo: string;
  datahorafim: string | null;
  nomecliente: string | null;
  descricao: string | null;
  bloco: string | null;
  numero: string | null;
  nomeempreendimento: string | null;
  relatorio_url: string | null;
}

interface Pagina {
  itens: Item[];
  total: number;
  pagina: number;
  porPagina: number;
}

const POR_PAGINA = 20;

const dataHora = (v: string | null) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

const COLUNAS: Coluna<Item>[] = [
  { titulo: "Concluída em", valor: (v) => dataHora(v.datahorafim) },
  {
    titulo: "Imóvel",
    valor: (v) => (
      <>
        {[v.descricao, v.bloco && `Bloco ${v.bloco}`, v.numero && `nº ${v.numero}`].filter(Boolean).join(" · ") || "—"}
        {v.nomeempreendimento ? <small className="painel-sub">{v.nomeempreendimento}</small> : null}
      </>
    ),
  },
  { titulo: "Cliente", valor: (v) => v.nomecliente || "—" },
  { titulo: "Tipo", valor: (v) => rotuloTipo(v.tipo) },
  {
    titulo: "Ações",
    valor: (v) => (
      <span className="painel-acoes">
        {v.relatorio_url ? (
          <a className="ui-botao ui-botao--secundario" href={urlDaApi(v.relatorio_url)} target="_blank" rel="noopener noreferrer">
            Relatório
          </a>
        ) : null}
        <Link className="ui-botao ui-botao--secundario" to={ROTAS.vistoria(String(v.idvistoria))}>
          Detalhes
        </Link>
      </span>
    ),
  },
];

export default function HistoricoVistoriador() {
  const [params, setParams] = useSearchParams();
  const busca = params.get("busca") ?? "";
  const pagina = Math.max(1, Number(params.get("pagina")) || 1);

  const atualizar = (novos: { busca?: string; pagina?: number }) => {
    const p = new URLSearchParams(params);
    if (novos.busca !== undefined) {
      if (novos.busca) p.set("busca", novos.busca);
      else p.delete("busca");
      p.delete("pagina");
    }
    if (novos.pagina !== undefined) {
      if (novos.pagina > 1) p.set("pagina", String(novos.pagina));
      else p.delete("pagina");
    }
    setParams(p);
  };

  // a busca espera a pessoa parar de digitar
  const [texto, setTexto] = useState(busca);
  useEffect(() => setTexto(busca), [busca]);
  useEffect(() => {
    if (texto.trim() === busca) return;
    const t = setTimeout(() => atualizar({ busca: texto.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage ao texto digitado
  }, [texto]);

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA) });
  if (busca) consulta.set("busca", busca);
  const { data } = useQuery({
    queryKey: ["vistorias", "historico", consulta.toString()],
    queryFn: () => apiFetch<Pagina>(`/vistorias/historico?${consulta}`),
    placeholderData: keepPreviousData,
    meta: { mensagemErro: "Não foi possível carregar o histórico." },
  });
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / data.porPagina)) : 1;

  return (
    <div className="painel-admin">
      <header className="painel-topo">
        <h1>Histórico</h1>
        <p>As vistorias que você finalizou, da mais recente para a mais antiga.</p>
      </header>

      <section className="painel-lista" aria-label="Vistorias finalizadas">
        <div className="painel-filtros">
          <Input
            rotulo="Buscar"
            type="search"
            placeholder="Cliente, empreendimento, unidade ou nº"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>

        {!data ? (
          <Skeleton linhas={6} rotulo="Carregando histórico" />
        ) : (
          <>
            <p className="painel-total" aria-live="polite">
              {data.total === 1 ? "1 vistoria finalizada" : `${data.total} vistorias finalizadas`}
            </p>
            <Table
              colunas={COLUNAS}
              linhas={data.itens}
              chave={(v) => v.idvistoria}
              vazio={busca ? "Nenhuma vistoria com esta busca." : "Você ainda não finalizou nenhuma vistoria."}
            />
            {totalPaginas > 1 ? (
              <nav className="painel-paginacao" aria-label="Paginação">
                <Button variante="secundario" disabled={pagina <= 1} onClick={() => atualizar({ pagina: pagina - 1 })}>
                  Anterior
                </Button>
                <span>
                  Página {Math.min(pagina, totalPaginas)} de {totalPaginas}
                </span>
                <Button variante="secundario" disabled={pagina >= totalPaginas} onClick={() => atualizar({ pagina: pagina + 1 })}>
                  Próxima
                </Button>
              </nav>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
