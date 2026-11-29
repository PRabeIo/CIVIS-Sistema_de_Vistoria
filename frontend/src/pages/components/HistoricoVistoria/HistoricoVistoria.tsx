import { useEffect, useState } from "react";
import { apiFetch } from "../../../services/api";
import "./HistoricoVistoria.css";

// D5: linha do tempo da vistoria (GET /vistorias/:id/eventos). Mesma regra de acesso do detalhe.
interface Evento {
  id: number;
  acao: string;
  papel?: string | null;
  nome?: string | null;
  status_de?: string | null;
  status_para: string;
  motivo?: string | null;
  criado_em: string;
}

const ROTULO_ACAO: Record<string, string> = {
  criar: "Vistoria criada",
  importar: "Situação registrada",
  agendar: "Vistoria agendada",
  reagendar: "Vistoria reagendada",
  iniciar: "Vistoria iniciada",
  gerarRelatorio: "Relatório enviado",
  validar: "Relatório validado",
  rejeitar: "Relatório rejeitado",
  finalizar: "Vistoria finalizada",
  cancelar: "Vistoria cancelada",
  pedirRevisao: "Devolvida para revisão",
  encerrar: "Encerrada pelo administrador",
  atribuir: "Vistoriador atribuído",
  regerarRelatorio: "Relatório regerado",
};

const ROTULO_PAPEL: Record<string, string> = { admin: "administrador", vistoriador: "vistoriador", cliente: "cliente" };

const formatar = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

function quem(e: Evento) {
  if (!e.papel) return "Sistema";
  const papel = ROTULO_PAPEL[e.papel] || e.papel;
  return e.nome ? `${e.nome} (${papel})` : papel;
}

/** `versao` muda quando a tela executa uma ação, para recarregar o histórico. */
export default function HistoricoVistoria({ idvistoria, versao = 0 }: { idvistoria: string | number; versao?: number | string }) {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    apiFetch<Evento[]>(`/vistorias/${idvistoria}/eventos`)
      .then((data) => ativo && setEventos(Array.isArray(data) ? data : []))
      .catch((err: Error) => ativo && setErro(err.message || "Não foi possível carregar o histórico."));
    return () => {
      ativo = false;
    };
  }, [idvistoria, versao]);

  return (
    <section className="historico-vistoria" aria-labelledby="historico-titulo">
      <h2 id="historico-titulo">Histórico</h2>
      {erro ? (
        <p className="historico-vazio">{erro}</p>
      ) : eventos === null ? (
        <p className="historico-vazio">Carregando histórico...</p>
      ) : eventos.length === 0 ? (
        <p className="historico-vazio">Sem registros.</p>
      ) : (
        <ol className="historico-lista">
          {eventos.map((e) => (
            <li key={e.id} className="historico-item">
              <div className="historico-cabecalho">
                <strong>{ROTULO_ACAO[e.acao] || e.acao}</strong>
                <time dateTime={e.criado_em}>{formatar(e.criado_em)}</time>
              </div>
              <div className="historico-detalhe">
                {quem(e)} · {e.status_de && e.status_de !== e.status_para ? `${e.status_de} → ` : ""}
                {e.status_para}
              </div>
              {e.motivo ? <div className="historico-motivo">Motivo: {e.motivo}</div> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
