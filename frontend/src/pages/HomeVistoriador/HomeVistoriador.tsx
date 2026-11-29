// U9: home do vistoriador em campo. Em vez de uma grade de cards com paginação falsa, a agenda:
// o que está em andamento ou pedindo correção, as visitas de hoje (em ordem de horário, com endereço),
// as próximas e as que estão sem vistoriador. Finalizadas ficam no Histórico (U10).
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ROTAS } from "../../rotas";
import { apiFetch } from "../../services/api";
import { Input, Skeleton, STATUS, StatusBadge } from "../../ui";
import { rotuloTipo } from "../../utils/tipoVistoria";
import { hojeLocal } from "../../validacao/agendamento";
import "./agenda.css";

interface Item {
  idvistoria: number;
  status: string;
  tipo: string;
  dataagendada: string | null;
  idvistoriador: number | null;
  descricao?: string;
  bloco?: string | null;
  numero?: string;
  nomeempreendimento?: string;
  rua?: string | null;
  cidade?: string | null;
  nomecliente?: string;
}

const diaLocal = (iso: string) => hojeLocal(new Date(iso));
const horaDe = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
const dataCurta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const porData = (a: Item, b: Item) => (a.dataagendada ?? "").localeCompare(b.dataagendada ?? "");

/** Ação principal de cada vistoria na agenda. */
function Acao({ v }: { v: Item }) {
  if (v.status === STATUS.emAndamento || v.status === STATUS.emRevisao) {
    return (
      <Link className="ui-botao ui-botao--primario" to={ROTAS.vistoriador.coleta(String(v.idvistoria))}>
        {v.status === STATUS.emRevisao ? "Corrigir" : "Continuar"}
      </Link>
    );
  }
  return (
    <Link className="ui-botao ui-botao--secundario" to={ROTAS.vistoria(String(v.idvistoria))}>
      {v.status === STATUS.agendada ? "Abrir" : "Detalhes"}
    </Link>
  );
}

function Lista({ titulo, itens, quando, vazio }: { titulo: string; itens: Item[]; quando: (v: Item) => string; vazio?: string }) {
  if (!itens.length && !vazio) return null;
  return (
    <section className="agenda-grupo" aria-label={titulo}>
      <h2>
        {titulo} <span>({itens.length})</span>
      </h2>
      {itens.length ? (
        <ul>
          {itens.map((v) => (
            <li key={v.idvistoria} className="agenda-item">
              <span className="agenda-item__quando">{quando(v)}</span>
              <div className="agenda-item__corpo">
                <strong>
                  {v.nomeempreendimento} · {[v.bloco && `Bloco ${v.bloco}`, v.numero && `nº ${v.numero}`].filter(Boolean).join(", ")}
                </strong>
                <span>{[v.rua, v.cidade].filter(Boolean).join(" · ") || v.descricao}</span>
                <span>
                  <StatusBadge status={v.status} /> {rotuloTipo(v.tipo)}
                  {v.idvistoriador == null ? <em className="agenda-pool"> · sem vistoriador</em> : null}
                </span>
              </div>
              <Acao v={v} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="agenda-vazio">{vazio}</p>
      )}
    </section>
  );
}

export default function HomeVistoriador() {
  const [busca, setBusca] = useState("");
  const { data } = useQuery({
    queryKey: ["vistorias", "agenda"],
    queryFn: async () => {
      const [disponiveis, minhas] = await Promise.all([
        apiFetch<Item[]>("/vistorias/disponiveis"),
        apiFetch<Item[]>("/vistorias/minhas-vistoriador"),
      ]);
      const mapa = new Map<number, Item>();
      for (const v of [...(disponiveis ?? []), ...(minhas ?? [])]) mapa.set(Number(v.idvistoria), v);
      return [...mapa.values()];
    },
    meta: { mensagemErro: "Não foi possível carregar sua agenda." },
  });

  const hoje = hojeLocal();
  const termo = normalizar(busca.trim());
  const todas = (data ?? []).filter(
    (v) => !termo || normalizar([v.nomeempreendimento, v.bloco, v.numero, v.rua, v.cidade, v.nomecliente, v.idvistoria].join(" ")).includes(termo),
  );
  const agendadas = todas.filter((v) => v.status === STATUS.agendada && v.dataagendada).sort(porData);
  const emCurso = todas.filter((v) => [STATUS.emAndamento, STATUS.emRevisao, STATUS.validada].includes(v.status as never)).sort(porData);
  const deHoje = agendadas.filter((v) => diaLocal(v.dataagendada!) === hoje);
  const atrasadas = agendadas.filter((v) => diaLocal(v.dataagendada!) < hoje);
  const proximas = agendadas.filter((v) => diaLocal(v.dataagendada!) > hoje);
  const aguardando = todas.filter((v) => v.status === STATUS.aguardandoValidacao || v.status === STATUS.emAnaliseAdmin);

  return (
    <div className="agenda">
      <header className="agenda-topo">
        <div>
          <h1>Sua agenda</h1>
          <p>{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <Input rotulo="Buscar" type="search" placeholder="Empreendimento, rua, cliente…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </header>

      {!data ? (
        <Skeleton linhas={6} rotulo="Carregando sua agenda" />
      ) : (
        <>
          <Lista
            titulo="Em andamento"
            itens={emCurso}
            quando={(v) => (v.status === STATUS.validada ? "Finalizar" : v.status === STATUS.emRevisao ? "Correção" : "Agora")}
          />
          <Lista titulo="Atrasadas" itens={atrasadas} quando={(v) => dataCurta(v.dataagendada)} />
          <Lista titulo="Hoje" itens={deHoje} quando={(v) => horaDe(v.dataagendada)} vazio="Nenhuma visita marcada para hoje." />
          <Lista titulo="Próximas" itens={proximas} quando={(v) => dataCurta(v.dataagendada)} />
          <Lista titulo="Esperando o cliente ou a construtora" itens={aguardando} quando={() => "Aguarda"} />
        </>
      )}
    </div>
  );
}
