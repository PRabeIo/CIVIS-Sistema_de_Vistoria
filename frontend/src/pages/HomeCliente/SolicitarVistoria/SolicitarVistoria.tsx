import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../../services/api";
import { ROTAS } from "../../../rotas";
import { rotuloTipo, STATUS_FINAIS, TIPOS_SOLICITAVEIS, type TipoVistoria } from "../../../utils/tipoVistoria";
import "../../styles/formulario.css"; // U1/U2: estilo único dos formulários

interface Imovel {
  idimovel: number;
  descricao?: string | null;
  nomeempreendimento?: string | null;
  bloco?: string | null;
  numero?: string | null;
  status_vistoria?: string | null;
  tipo_vistoria?: string | null;
}

const unidade = (i: Imovel) =>
  [i.nomeempreendimento, i.bloco ? `Bloco ${i.bloco}` : null, i.numero ? `Nº ${i.numero}` : null]
    .filter(Boolean)
    .join(" · ") || i.descricao;

// F4: o cliente pede uma vistoria periódica ou de saída para um imóvel dele.
// Só imóveis cuja última vistoria terminou aparecem (um imóvel tem no máximo uma vistoria em aberto).
export default function SolicitarVistoria() {
  const navigate = useNavigate();
  const [imoveis, setImoveis] = useState<Imovel[] | null>(null);
  const [idimovel, setIdimovel] = useState("");
  const [tipo, setTipo] = useState<TipoVistoria>(TIPOS_SOLICITAVEIS[0].valor);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    apiFetch<Imovel[]>("/imoveis/me")
      .then((data) => setImoveis(Array.isArray(data) ? data : []))
      .catch((err) => {
        setErro((err as Error).message || "Não foi possível carregar seus imóveis.");
        setImoveis([]);
      });
  }, []);

  const disponiveis = (imoveis || []).filter((i) => !i.status_vistoria || STATUS_FINAIS.includes(i.status_vistoria));
  const emAberto = (imoveis || []).filter((i) => i.status_vistoria && !STATUS_FINAIS.includes(i.status_vistoria));

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await apiFetch("/vistorias/solicitar", {
        method: "POST",
        body: JSON.stringify({ idimovel: Number(idimovel), tipo, motivo: motivo || undefined }),
      });
      // a vistoria nova fica "Aguardando Agendamento": o próximo passo é escolher a data
      navigate(ROTAS.cliente.agendarVistoria);
    } catch (err) {
      setErro((err as Error).message || "Não foi possível solicitar a vistoria.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <div className="page-header">
          <h1 className="titulo-centralizado">Solicitar nova vistoria</h1>
        </div>

        <form onSubmit={enviar} className="form-card">
          {imoveis === null ? (
            <p>Carregando seus imóveis...</p>
          ) : disponiveis.length === 0 ? (
            <p className="form-ajuda">
              {imoveis.length === 0
                ? "Você ainda não tem imóveis cadastrados."
                : "Seus imóveis já têm uma vistoria em andamento. Uma nova pode ser pedida quando ela terminar."}
            </p>
          ) : (
            <>
              <p className="form-ajuda">
                Peça uma vistoria periódica ou de saída. Depois você escolhe a data em &quot;Agendar Vistoria&quot;.
              </p>

              <div className="form-group">
                <label htmlFor="imovel">Imóvel:</label>
                <select id="imovel" value={idimovel} onChange={(e) => setIdimovel(e.target.value)} required>
                  <option value="">-- Selecione o imóvel --</option>
                  {disponiveis.map((i) => (
                    <option key={i.idimovel} value={i.idimovel}>
                      {unidade(i)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="tipo">Tipo:</label>
                <select id="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoVistoria)}>
                  {TIPOS_SOLICITAVEIS.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="motivo">Motivo (opcional):</label>
                <textarea id="motivo" rows={3} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              </div>

              <div className="form-actions">
                <button type="submit" className="ui-botao ui-botao--primario" disabled={!idimovel || enviando}>
                  {enviando ? "Enviando..." : "Solicitar vistoria"}
                </button>
              </div>
            </>
          )}

          {emAberto.length > 0 && disponiveis.length > 0 ? (
            <p className="form-ajuda">
              Com vistoria em andamento:{" "}
              {emAberto.map((i) => `${unidade(i)} (${rotuloTipo(i.tipo_vistoria)})`).join("; ")}.
            </p>
          ) : null}

          {erro ? <p role="alert">{erro}</p> : null}
        </form>
      </main>
    </div>
  );
}
