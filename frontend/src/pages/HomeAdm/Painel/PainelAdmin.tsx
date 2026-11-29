// U6: painel do administrador. Substitui a Home estática e a tela "Vistorias agendadas": indicadores
// no topo (clicar filtra a lista) e todas as vistorias com filtros, busca e paginação feitas no backend.
// Os filtros ficam na URL, então "voltar" do detalhe da vistoria devolve a mesma lista.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ROTAS } from "../../../rotas";
import { apiFetch } from "../../../services/api";
import { chaves, useEmpreendimentos, useVistoriadores } from "../../../services/consultas";
import { Button, Input, Select, Skeleton, STATUS, StatusBadge, Table, type Coluna } from "../../../ui";
import { hojeLocal } from "../../../validacao/agendamento";
import { rotuloTipo } from "../../../utils/tipoVistoria";
import "./painel.css";

interface Indicadores {
  aguardandoAgendamento: number;
  agendadasHoje: number;
  agendadasSemana: number;
  emAndamento: number;
  aguardandoValidacao: number;
  rejeitadas: number;
  emAnaliseAdmin: number;
}

interface Vistoria {
  idvistoria: number;
  status: string;
  tipo: string;
  dataagendada: string | null;
  nomecliente: string | null;
  descricao: string | null;
  bloco: string | null;
  numero: string | null;
  nomeempreendimento: string | null;
  nomevistoriador: string | null;
}

interface Pagina {
  itens: Vistoria[];
  total: number;
  pagina: number;
  porPagina: number;
}

const FILTROS = ["status", "idempreendimento", "vistoriador", "de", "ate", "busca"] as const;
const POR_PAGINA = 20;

const somarDias = (dia: string, n: number) => {
  const [a, m, d] = dia.split("-").map(Number);
  return hojeLocal(new Date(a, m - 1, d + n));
};

const formatarData = (v: string | null) =>
  v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

const unidade = (v: Vistoria) =>
  [v.descricao, v.bloco && `Bloco ${v.bloco}`, v.numero && `nº ${v.numero}`].filter(Boolean).join(" · ") || "—";

const COLUNAS: Coluna<Vistoria>[] = [
  { titulo: "Nº", valor: (v) => v.idvistoria },
  {
    titulo: "Imóvel",
    valor: (v) => (
      <>
        {unidade(v)}
        {v.nomeempreendimento ? <small className="painel-sub">{v.nomeempreendimento}</small> : null}
      </>
    ),
  },
  { titulo: "Cliente", valor: (v) => v.nomecliente || "—" },
  { titulo: "Tipo", valor: (v) => rotuloTipo(v.tipo) },
  { titulo: "Status", valor: (v) => <StatusBadge status={v.status} /> },
  { titulo: "Agendada para", valor: (v) => formatarData(v.dataagendada) },
  { titulo: "Vistoriador", valor: (v) => v.nomevistoriador || <span className="painel-pool">Sem vistoriador</span> },
  {
    titulo: "Ações",
    valor: (v) => (
      <Link className="ui-botao ui-botao--secundario" to={ROTAS.admin.vistoriaDetalhes(String(v.idvistoria))}>
        Detalhes
      </Link>
    ),
  },
];

export default function PainelAdmin() {
  const [params, setParams] = useSearchParams();
  const filtros = Object.fromEntries(FILTROS.map((f) => [f, params.get(f) ?? ""])) as Record<(typeof FILTROS)[number], string>;
  const pagina = Math.max(1, Number(params.get("pagina")) || 1);
  const temFiltro = FILTROS.some((f) => filtros[f]);

  /** Troca filtros e volta para a página 1. */
  const filtrar = (novos: Partial<Record<(typeof FILTROS)[number], string>>, substituir = false) => {
    const proximo = new URLSearchParams(substituir ? undefined : params);
    for (const [k, v] of Object.entries(novos)) {
      if (v) proximo.set(k, v);
      else proximo.delete(k);
    }
    proximo.delete("pagina");
    setParams(proximo);
  };
  const irPara = (p: number) => {
    const proximo = new URLSearchParams(params);
    if (p > 1) proximo.set("pagina", String(p));
    else proximo.delete("pagina");
    setParams(proximo);
  };

  // busca: espera a pessoa parar de digitar antes de consultar
  const [texto, setTexto] = useState(filtros.busca);
  useEffect(() => setTexto(filtros.busca), [filtros.busca]);
  useEffect(() => {
    if (texto.trim() === filtros.busca) return;
    const t = setTimeout(() => filtrar({ busca: texto.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage ao texto digitado
  }, [texto]);

  const indicadores = useQuery({
    queryKey: chaves.painel,
    queryFn: () => apiFetch<Indicadores>("/vistorias/painel"),
    meta: { mensagemErro: "Não foi possível carregar os indicadores." },
  });

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA) });
  for (const f of FILTROS) if (filtros[f]) consulta.set(f, filtros[f]);
  const lista = useQuery({
    queryKey: [...chaves.vistorias, consulta.toString()],
    queryFn: () => apiFetch<Pagina>(`/vistorias?${consulta}`),
    placeholderData: keepPreviousData,
    meta: { mensagemErro: "Não foi possível carregar as vistorias." },
  });

  const { dados: empreendimentos } = useEmpreendimentos();
  const { dados: vistoriadores } = useVistoriadores();

  const hoje = hojeLocal();
  const k = indicadores.data;
  const cartoes: { rotulo: string; valor?: number; tom: string; aplicar: () => void; ativo: boolean }[] = [
    {
      rotulo: "Aguardando agendamento",
      valor: k?.aguardandoAgendamento,
      tom: "alerta",
      aplicar: () => filtrar({ status: STATUS.aguardandoAgendamento }, true),
      ativo: filtros.status === STATUS.aguardandoAgendamento && !filtros.de,
    },
    {
      rotulo: "Agendadas hoje",
      valor: k?.agendadasHoje,
      tom: "info",
      aplicar: () => filtrar({ status: STATUS.agendada, de: hoje, ate: hoje }, true),
      ativo: filtros.status === STATUS.agendada && filtros.de === hoje && filtros.ate === hoje,
    },
    {
      rotulo: "Agendadas nos próximos 7 dias",
      valor: k?.agendadasSemana,
      tom: "info",
      aplicar: () => filtrar({ status: STATUS.agendada, de: hoje, ate: somarDias(hoje, 6) }, true),
      ativo: filtros.status === STATUS.agendada && filtros.de === hoje && filtros.ate === somarDias(hoje, 6),
    },
    {
      rotulo: "Em andamento",
      valor: k?.emAndamento,
      tom: "info",
      aplicar: () => filtrar({ status: STATUS.emAndamento }, true),
      ativo: filtros.status === STATUS.emAndamento,
    },
    {
      rotulo: "Aguardando validação do cliente",
      valor: k?.aguardandoValidacao,
      tom: "alerta",
      aplicar: () => filtrar({ status: STATUS.aguardandoValidacao }, true),
      ativo: filtros.status === STATUS.aguardandoValidacao,
    },
    {
      rotulo: "Rejeitadas (em revisão)",
      valor: k ? k.rejeitadas - k.emAnaliseAdmin : undefined,
      tom: "alerta",
      aplicar: () => filtrar({ status: STATUS.emRevisao }, true),
      ativo: filtros.status === STATUS.emRevisao,
    },
    {
      rotulo: "Esperam sua análise",
      valor: k?.emAnaliseAdmin,
      tom: "perigo",
      aplicar: () => filtrar({ status: STATUS.emAnaliseAdmin }, true),
      ativo: filtros.status === STATUS.emAnaliseAdmin,
    },
  ];

  const dados = lista.data;
  const totalPaginas = dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1;

  return (
    <div className="painel-admin">
      <header className="painel-topo">
        <h1>Painel de vistorias</h1>
        <p>Acompanhe todas as vistorias. Clique num indicador para filtrar a lista.</p>
      </header>

      {k && k.emAnaliseAdmin > 0 ? (
        <p className="painel-aviso" role="status">
          {k.emAnaliseAdmin === 1
            ? "1 vistoria espera sua análise: o cliente rejeitou o relatório além do limite de correções."
            : `${k.emAnaliseAdmin} vistorias esperam sua análise: o cliente rejeitou o relatório além do limite de correções.`}
        </p>
      ) : null}

      <section className="painel-indicadores" aria-label="Indicadores">
        {cartoes.map((c) => (
          <button
            key={c.rotulo}
            type="button"
            className={`painel-indicador painel-indicador--${c.tom}`}
            aria-pressed={c.ativo}
            onClick={c.aplicar}
          >
            <span className="painel-indicador__valor">{c.valor ?? "…"}</span>
            <span className="painel-indicador__rotulo">{c.rotulo}</span>
          </button>
        ))}
      </section>

      <section className="painel-lista" aria-label="Vistorias">
        <div className="painel-filtros">
          <Input
            rotulo="Buscar"
            type="search"
            placeholder="Cliente, empreendimento, unidade ou nº"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <Select rotulo="Status" value={filtros.status} onChange={(e) => filtrar({ status: e.target.value })}>
            <option value="">Todos</option>
            {Object.values(STATUS).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Select rotulo="Empreendimento" value={filtros.idempreendimento} onChange={(e) => filtrar({ idempreendimento: e.target.value })}>
            <option value="">Todos</option>
            {empreendimentos.map((e: { idempreendimento: number; nome: string }) => (
              <option key={e.idempreendimento} value={e.idempreendimento}>
                {e.nome}
              </option>
            ))}
          </Select>
          <Select rotulo="Vistoriador" value={filtros.vistoriador} onChange={(e) => filtrar({ vistoriador: e.target.value })}>
            <option value="">Todos</option>
            <option value="pool">Sem vistoriador</option>
            {vistoriadores.map((v) => (
              <option key={v.idvistoriador} value={v.idvistoriador}>
                {v.nome}
              </option>
            ))}
          </Select>
          <Input rotulo="Agendada de" type="date" value={filtros.de} max={filtros.ate || undefined} onChange={(e) => filtrar({ de: e.target.value })} />
          <Input rotulo="até" type="date" value={filtros.ate} min={filtros.de || undefined} onChange={(e) => filtrar({ ate: e.target.value })} />
          {temFiltro ? (
            <Button variante="fantasma" onClick={() => filtrar({}, true)}>
              Limpar filtros
            </Button>
          ) : null}
        </div>

        {!dados ? (
          <Skeleton linhas={6} rotulo="Carregando vistorias" />
        ) : (
          <>
            <p className="painel-total" aria-live="polite">
              {dados.total === 1 ? "1 vistoria" : `${dados.total} vistorias`}
              {temFiltro ? " com estes filtros" : ""}
              {lista.isFetching ? " · atualizando…" : ""}
            </p>
            <Table
              colunas={COLUNAS}
              linhas={dados.itens}
              chave={(v) => v.idvistoria}
              vazio={temFiltro ? "Nenhuma vistoria com estes filtros." : "Nenhuma vistoria cadastrada ainda."}
            />
            {totalPaginas > 1 ? (
              <nav className="painel-paginacao" aria-label="Paginação">
                <Button variante="secundario" disabled={pagina <= 1} onClick={() => irPara(pagina - 1)}>
                  Anterior
                </Button>
                <span>
                  Página {Math.min(pagina, totalPaginas)} de {totalPaginas}
                </span>
                <Button variante="secundario" disabled={pagina >= totalPaginas} onClick={() => irPara(pagina + 1)}>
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
