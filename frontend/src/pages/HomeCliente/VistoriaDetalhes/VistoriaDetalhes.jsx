import React, { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { apiFetch, urlDaApi } from "../../../services/api";
import "../../styles/vistoriaDetalhes.css";
import { SERVER_URL } from "../../../config";
import HistoricoVistoria from "../../components/HistoricoVistoria/HistoricoVistoria";
import AnaliseAdmin from "./AnaliseAdmin";
import AtribuicaoAdmin from "./AtribuicaoAdmin";
import VersoesRelatorio from "../../components/VersoesRelatorio/VersoesRelatorio";
import { rotuloTipo } from "../../../utils/tipoVistoria";
import AvisoGeracao from "../../components/GeracaoRelatorio/AvisoGeracao";
import { geracaoAtiva } from "../../../utils/geracaoRelatorio";
import { Button, ConfirmDialog, StatusBadge, avisar, useToast } from "../../../ui";
import { useAuth } from "../../../auth/useAuth";

function VistoriaDetalhes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [vistoriaDetalhes, setVistoriaDetalhes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [relatorioUrl, setRelatorioUrl] = useState(null);
  const [versao, setVersao] = useState(0); // recarrega detalhe e histórico depois de uma ação
  const [cancelando, setCancelando] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const toast = useToast();
  const { usuario: usuarioLogado } = useAuth();

  // formatadores (iguais)
  const somenteDigitos = (v) => String(v ?? "").replace(/\D/g, "");

  const formatarCPF = (cpf) => {
    const digits = somenteDigitos(cpf);
    if (!digits) return "";
    if (digits.length !== 11) return String(cpf);
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  };

  const formatarCEP = (cep) => {
    const digits = somenteDigitos(cep);
    if (!digits) return "";
    if (digits.length !== 8) return String(cep);
    return digits.replace(/(\d{5})(\d{3})/, "$1-$2");
  };

  const formatarDataHoraBR = (iso) => {
    if (!iso) return "N/A";
    const d = new Date(iso);

    const data = d.toLocaleDateString("pt-BR", {
      timeZone: "America/Fortaleza",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

    const hora = d.toLocaleTimeString("pt-BR", {
      timeZone: "America/Fortaleza",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    return `${data} às ${hora}`;
  };

  useEffect(() => {
    const fetchVistoria = async () => {
      try {
        const data = await apiFetch(`/vistorias/${id}`, { method: "GET" });
        setVistoriaDetalhes(data);

        const urlFromState = location.state?.url || null;
        const urlFromDb = data?.relatorio_url || null;
        setRelatorioUrl(urlFromState || urlFromDb);
      } catch (err) {
        console.error("Erro ao carregar detalhes da vistoria:", err);

        avisar.erro(err.message || "Erro ao carregar detalhes da vistoria.");
        navigate("/home");
      } finally {
        setLoading(false);
      }
    };

    fetchVistoria();
  }, [id, location.state, navigate, versao]);

  // F1/F7: admin cancela antes do início (o botão só aparece se a máquina de estados permitir)
  // U1/U3: diálogo com motivo no lugar de prompt + alert
  const cancelar = async () => {
    if (!motivoCancelamento.trim()) {
      toast.erro("Informe o motivo do cancelamento.");
      return;
    }
    try {
      await apiFetch(`/vistorias/${id}/cancelar`, {
        method: "PUT",
        body: JSON.stringify({ motivo: motivoCancelamento }),
      });
      setCancelando(false);
      setMotivoCancelamento("");
      toast.sucesso("Vistoria cancelada. Os envolvidos foram avisados por e-mail.");
      setVersao((v) => v + 1);
    } catch (err) {
      toast.erro(err.message);
    }
  };

  if (loading) return <div>Carregando vistoria...</div>;
  if (!vistoriaDetalhes) return <div>Vistoria não encontrada.</div>;

  const status = (vistoriaDetalhes.status || "").trim();

  // U1: a cor do status vem do design system (ui/statusVistoria.ts)

  const vistoriadorTexto =
    vistoriaDetalhes.nomevistoriador ||
    (vistoriaDetalhes.idvistoriador ? `ID ${vistoriaDetalhes.idvistoriador}` : "Não atribuído");

  //  Datas (mesma lógica do vistoriador: label + valor)
  let labelData = "Data Agendada:";
  let valorData = formatarDataHoraBR(vistoriaDetalhes.dataagendada);

  if (vistoriaDetalhes.datahorainicio) {
    labelData = "Data de Início:";
    valorData = formatarDataHoraBR(vistoriaDetalhes.datahorainicio);
  }

  if (vistoriaDetalhes.datahorafim) {
    labelData = "Data de Conclusão:";
    valorData = formatarDataHoraBR(vistoriaDetalhes.datahorafim);
  }

  //  regra do cliente: se aguardando agendamento, não mostra data
  const ocultarCampoDataAgendada = status === "Aguardando Agendamento da Vistoria";
  const podeMostrarData = !(ocultarCampoDataAgendada && !vistoriaDetalhes.datahorainicio);

  return (
    <div className="home-container vistoria-detalhes-page">
      <div className="vistoria-card">
        <h1>
          {vistoriaDetalhes.nomeempreendimento || `Detalhes da Vistoria ID: ${id}`}
        </h1>

        {vistoriaDetalhes.anexos && (
          <img
            src={`${SERVER_URL}/uploads/${vistoriaDetalhes.anexos}`}
            alt="Imagem do Imóvel"
            className="imagem-empreendimento"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        )}

        {}
        <div className="status-top">
          <StatusBadge status={status} />
        </div>

        {relatorioUrl && (
          <div className="relatorio-actions">
            <a
              href={urlDaApi(relatorioUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="ui-botao ui-botao--primario"
            >
              Visualizar Relatório
            </a>
          </div>
        )}

        <div className="vistoria-form">
          <div className="info-line">
            <span className="label">Cliente:</span>
            <span className="value">
              {vistoriaDetalhes.nomecliente || ""} [
              {formatarCPF(vistoriaDetalhes.cpfcliente) || ""}
              ]
            </span>
          </div>

          <div className="info-line">
            <span className="label">Descrição do Imóvel:</span>
            <span className="value">{vistoriaDetalhes.descricao}</span>
          </div>

          <div className="info-line">
            <span className="label">Bloco:</span>
            <span className="value">{vistoriaDetalhes.bloco}</span>
          </div>

          <div className="info-line">
            <span className="label">Número:</span>
            <span className="value">{vistoriaDetalhes.numero}</span>
          </div>

          <div className="info-line">
            <span className="label">CEP:</span>
            <span className="value">{formatarCEP(vistoriaDetalhes.cep) || ""}</span>
          </div>

          <div className="info-line">
            <span className="label">Rua:</span>
            <span className="value">{vistoriaDetalhes.rua}</span>
          </div>

          <div className="info-line">
            <span className="label">Tipo:</span>
            <span className="value">{rotuloTipo(vistoriaDetalhes.tipo)}</span>
          </div>

          <div className="info-line">
            <span className="label">Vistoriador:</span>
            <span className="value">{vistoriadorTexto}</span>
          </div>

          {podeMostrarData && (
            <div className="info-line">
              <span className="label">{labelData}</span>
              <span className="value">{valorData}</span>
            </div>
          )}

          {vistoriaDetalhes.observacoes ? (
            <div className="info-line info-line--inteira">
              <span className="label">Observações:</span>
              <span className="value">{vistoriaDetalhes.observacoes}</span>
            </div>
          ) : null}
        </div>

        {vistoriaDetalhes.acoes?.includes("atribuir") ? (
          <AtribuicaoAdmin
            key={vistoriaDetalhes.idvistoriador ?? "pool"}
            vistoria={vistoriaDetalhes}
            aoConcluir={() => setVersao((v) => v + 1)}
          />
        ) : null}

        {vistoriaDetalhes.acoes?.includes("pedirRevisao") ? (
          <AnaliseAdmin vistoria={vistoriaDetalhes} aoConcluir={() => setVersao((v) => v + 1)} />
        ) : null}

        {/* F2: cliente e admin veem o que foi pedido para corrigir */}
        {status === "Em Revisão" && vistoriaDetalhes.motivo_revisao ? (
          <p className="aviso-revisao">
            Em correção pelo vistoriador. Motivo: <em>{vistoriaDetalhes.motivo_revisao}</em>
          </p>
        ) : null}

        <AvisoGeracao geracao={vistoriaDetalhes.geracao} aoAtualizar={() => setVersao((v) => v + 1)} />

        {vistoriaDetalhes.relatorio_url ? (
          <VersoesRelatorio
            idvistoria={id}
            versao={versao}
            podeRegerar={usuarioLogado?.tipo === "admin" && !geracaoAtiva(vistoriaDetalhes.geracao)}
            aoRegerar={() => setVersao((v) => v + 1)}
          />
        ) : null}

        <HistoricoVistoria idvistoria={id} versao={versao} />

        <div className="bottom-actions">
          <button onClick={() => navigate("/home")} className="ui-botao ui-botao--secundario">
            Voltar
          </button>
          {vistoriaDetalhes.acoes?.includes("cancelar") ? (
            <Button variante="perigo" onClick={() => setCancelando(true)}>
              Cancelar vistoria
            </Button>
          ) : null}
        </div>
      </div>
      <ConfirmDialog
        aberto={cancelando}
        perigoso
        titulo="Cancelar vistoria?"
        textoConfirmar="Cancelar vistoria"
        onConfirmar={cancelar}
        onCancelar={() => setCancelando(false)}
      >
        <label>
          Motivo (obrigatório, fica no histórico e vai no e-mail)
          <textarea
            className="ui-campo"
            rows={3}
            maxLength={1000}
            value={motivoCancelamento}
            onChange={(e) => setMotivoCancelamento(e.target.value)}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}

export default VistoriaDetalhes;