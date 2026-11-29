// U7: detalhe único da vistoria (/vistorias/:id) para cliente, vistoriador e admin. Substitui
// VistoriaDetalhes (cliente/admin) e VistoriaDataEntryPage (vistoriador). O backend decide o que cada
// um pode ver (403/404) e fazer (`acoes`); a tela só mostra o que veio.
import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../auth/useAuth";
import { SERVER_URL } from "../../config";
import { ROTAS } from "../../rotas";
import { apiFetch, urlDaApi } from "../../services/api";
import { avisar, Button, ConfirmDialog, Skeleton, STATUS, StatusBadge, Textarea } from "../../ui";
import { geracaoAtiva } from "../../utils/geracaoRelatorio";
import { formatarCep, formatarCpf } from "../../utils/mascaras";
import { rotuloTipo } from "../../utils/tipoVistoria";
import AvisoGeracao from "../components/GeracaoRelatorio/AvisoGeracao";
import HistoricoVistoria from "../components/HistoricoVistoria/HistoricoVistoria";
import VersoesRelatorio from "../components/VersoesRelatorio/VersoesRelatorio";
import { AcoesVistoria } from "./AcoesVistoria";
import AnaliseAdmin from "./AnaliseAdmin";
import AtribuicaoAdmin from "./AtribuicaoAdmin";
import "./vistoria.css";

interface Vistoria {
  idvistoria: number;
  status: string;
  tipo: string;
  acoes?: string[];
  geracao?: { status?: string } | null;
  relatorio_url?: string | null;
  motivo_revisao?: string | null;
  revisoes?: number;
  nomeempreendimento?: string;
  anexos?: string | null;
  descricao?: string;
  bloco?: string | null;
  numero?: string;
  observacoes?: string | null;
  rua?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  nomecliente?: string;
  cpfcliente?: string;
  idvistoriador?: number | null;
  nomevistoriador?: string | null;
  dataagendada?: string | null;
  datahorainicio?: string | null;
  datahorafim?: string | null;
}

const dataHora = (v?: string | null) =>
  v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;

/** O que falta acontecer, em palavras, para cada status (quem está vendo entende sem conhecer o fluxo). */
const PROXIMO: Record<string, string> = {
  [STATUS.aguardandoAgendamento]: "O cliente escolhe a data da visita.",
  [STATUS.agendada]: "O vistoriador faz a visita na data marcada.",
  [STATUS.emAndamento]: "O vistoriador está preenchendo o relatório.",
  [STATUS.aguardandoValidacao]: "O cliente confere o relatório e valida ou pede correção.",
  [STATUS.emRevisao]: "O vistoriador corrige o relatório.",
  [STATUS.emAnaliseAdmin]: "A construtora analisa o caso depois das correções recusadas.",
  [STATUS.validada]: "O vistoriador encerra a vistoria.",
};

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  if (children == null || children === "") return null;
  return (
    <div className="vistoria-dado">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Endereços antigos do detalhe (`ROTAS_ANTIGAS_VISTORIA`, links de e-mails já enviados) → `/vistorias/:id`. */
export function RedirecionarVistoria() {
  const { id } = useParams();
  return <Navigate to={ROTAS.vistoria(id)} replace />;
}

export default function VistoriaPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const papel = usuario?.tipo;

  const [vistoria, setVistoria] = useState<Vistoria | null>(null);
  const [versao, setVersao] = useState(0); // recarrega detalhe, versões e histórico depois de uma ação
  const recarregar = useCallback(() => setVersao((n) => n + 1), []);
  const [cancelando, setCancelando] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [erroCancelamento, setErroCancelamento] = useState("");

  useEffect(() => {
    apiFetch<Vistoria>(`/vistorias/${id}`)
      .then(setVistoria)
      .catch((erro: Error) => {
        avisar.erro(erro.message || "Não foi possível abrir a vistoria.");
        navigate(ROTAS.home, { replace: true });
      });
  }, [id, navigate, versao]);

  const voltar = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(ROTAS.home));

  const cancelar = async () => {
    if (!motivoCancelamento.trim()) {
      setErroCancelamento("Informe o motivo do cancelamento.");
      return;
    }
    try {
      await apiFetch(`/vistorias/${id}/cancelar`, { method: "PUT", body: JSON.stringify({ motivo: motivoCancelamento.trim() }) });
      setCancelando(false);
      setMotivoCancelamento("");
      avisar.sucesso("Vistoria cancelada. Os envolvidos foram avisados por e-mail.");
      recarregar();
    } catch (erro) {
      avisar.erro((erro as Error).message);
    }
  };

  if (!vistoria) {
    return (
      <div className="vistoria-pagina">
        <div className="vistoria-cartao">
          <Skeleton linhas={8} rotulo="Carregando vistoria" />
        </div>
      </div>
    );
  }

  const v = vistoria;
  const acoes = v.acoes ?? [];
  const unidade = [v.bloco && `Bloco ${v.bloco}`, v.numero && `nº ${v.numero}`].filter(Boolean).join(", ");
  const endereco = [v.rua, [v.cidade, v.estado].filter(Boolean).join("/"), v.cep && `CEP ${formatarCep(v.cep)}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="vistoria-pagina">
      <article className="vistoria-cartao">
        {v.anexos ? (
          <img
            src={`${SERVER_URL}/uploads/${v.anexos}`}
            alt=""
            className="vistoria-imagem"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : null}

        <header className="vistoria-cabecalho">
          <div>
            <p className="vistoria-sobretitulo">
              Vistoria nº {v.idvistoria} · {rotuloTipo(v.tipo)}
            </p>
            <h1>{v.nomeempreendimento || "Vistoria"}</h1>
            <p className="vistoria-unidade">{[v.descricao, unidade].filter(Boolean).join(" · ")}</p>
          </div>
          <StatusBadge status={v.status} />
        </header>

        {PROXIMO[v.status] ? <p className="vistoria-proximo">{PROXIMO[v.status]}</p> : null}

        {/* F2: o que foi pedido para corrigir */}
        {v.status === STATUS.emRevisao && v.motivo_revisao ? (
          <p className="vistoria-aviso">
            Correção pedida: <em>{v.motivo_revisao}</em>
          </p>
        ) : null}

        <AcoesVistoria vistoria={v} papel={papel} aoConcluir={recarregar} />

        <AvisoGeracao geracao={v.geracao} aoAtualizar={recarregar} />

        {v.relatorio_url ? (
          <section className="vistoria-secao" aria-labelledby="titulo-relatorio">
            <h2 id="titulo-relatorio">Relatório</h2>
            <a href={urlDaApi(v.relatorio_url)} target="_blank" rel="noopener noreferrer" className="ui-botao ui-botao--primario">
              Ver relatório (PDF)
            </a>
            <VersoesRelatorio
              idvistoria={String(v.idvistoria)}
              versao={versao}
              podeRegerar={papel === "admin" && !geracaoAtiva(v.geracao)}
              aoRegerar={recarregar}
            />
          </section>
        ) : null}

        <section className="vistoria-secao" aria-labelledby="titulo-dados">
          <h2 id="titulo-dados">Dados da vistoria</h2>
          <dl className="vistoria-dados">
            <Linha rotulo="Cliente">
              {v.nomecliente ? `${v.nomecliente}${v.cpfcliente ? ` (CPF ${formatarCpf(v.cpfcliente)})` : ""}` : null}
            </Linha>
            <Linha rotulo="Endereço">{endereco || null}</Linha>
            <Linha rotulo="Vistoriador">{v.nomevistoriador || (v.idvistoriador ? `Nº ${v.idvistoriador}` : "Ainda não atribuído")}</Linha>
            <Linha rotulo="Agendada para">{dataHora(v.dataagendada)}</Linha>
            <Linha rotulo="Início">{dataHora(v.datahorainicio)}</Linha>
            <Linha rotulo="Conclusão">{dataHora(v.datahorafim)}</Linha>
            <Linha rotulo="Observações do imóvel">{v.observacoes}</Linha>
          </dl>
        </section>

        {acoes.includes("atribuir") ? (
          <AtribuicaoAdmin key={v.idvistoriador ?? "pool"} vistoria={v} aoConcluir={recarregar} />
        ) : null}
        {acoes.includes("pedirRevisao") ? <AnaliseAdmin vistoria={v} aoConcluir={recarregar} /> : null}

        <HistoricoVistoria idvistoria={String(v.idvistoria)} versao={versao} />

        <footer className="vistoria-rodape">
          <Button variante="secundario" onClick={voltar}>
            Voltar
          </Button>
          {acoes.includes("cancelar") ? (
            <Button variante="perigo" onClick={() => setCancelando(true)}>
              Cancelar vistoria
            </Button>
          ) : null}
        </footer>
      </article>

      <ConfirmDialog
        aberto={cancelando}
        perigoso
        titulo="Cancelar vistoria?"
        textoConfirmar="Cancelar vistoria"
        onConfirmar={cancelar}
        onCancelar={() => setCancelando(false)}
      >
        <Textarea
          rotulo="Motivo (fica no histórico e vai no e-mail)"
          rows={3}
          maxLength={1000}
          value={motivoCancelamento}
          erro={erroCancelamento}
          onChange={(e) => {
            setMotivoCancelamento(e.target.value);
            setErroCancelamento("");
          }}
        />
      </ConfirmDialog>
    </div>
  );
}
