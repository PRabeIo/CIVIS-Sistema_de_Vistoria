import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../../services/api";
import Navbar from "../../components/Navbar/Navbar";
import { ROTAS } from "../../../rotas";
import { rotuloTipo, STATUS_FINAIS, TIPOS_SOLICITAVEIS } from "../../../utils/tipoVistoria";
import "../SolicitarNovaVistoria/SolicitarNovaVistoria.css";

const unidade = (i) =>
  [i.nomeempreendimento, i.bloco ? `Bloco ${i.bloco}` : null, i.numero ? `Nº ${i.numero}` : null]
    .filter(Boolean)
    .join(" · ") || i.descricao;

// F4: o cliente pede uma vistoria periódica ou de saída para um imóvel dele.
// Só imóveis cuja última vistoria terminou aparecem (um imóvel tem no máximo uma vistoria em aberto).
export default function SolicitarVistoria() {
  const navigate = useNavigate();
  const [imoveis, setImoveis] = useState(null);
  const [idimovel, setIdimovel] = useState("");
  const [tipo, setTipo] = useState(TIPOS_SOLICITAVEIS[0].valor);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    apiFetch("/imoveis/me")
      .then((data) => setImoveis(Array.isArray(data) ? data : []))
      .catch((err) => {
        setErro(err.message || "Não foi possível carregar seus imóveis.");
        setImoveis([]);
      });
  }, []);

  const disponiveis = (imoveis || []).filter((i) => !i.status_vistoria || STATUS_FINAIS.includes(i.status_vistoria));
  const emAberto = (imoveis || []).filter((i) => i.status_vistoria && !STATUS_FINAIS.includes(i.status_vistoria));

  const enviar = async (e) => {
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
      setErro(err.message || "Não foi possível solicitar a vistoria.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="home-container">
      <Navbar />

      <main className="main-content" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <h1 className="titulo-centralizado">Solicitar nova vistoria</h1>

        <form
          onSubmit={enviar}
          className="login-form"
          style={{
            width: "90%",
            maxWidth: "420px",
            margin: "0 auto",
            padding: "30px",
            backgroundColor: "white",
            borderRadius: "10px",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.1)",
          }}
        >
          {imoveis === null ? (
            <p>Carregando seus imóveis...</p>
          ) : disponiveis.length === 0 ? (
            <p style={{ marginTop: 0 }}>
              {imoveis.length === 0
                ? "Você ainda não tem imóveis cadastrados."
                : "Seus imóveis já têm uma vistoria em andamento. Uma nova pode ser pedida quando ela terminar."}
            </p>
          ) : (
            <>
              <p style={{ marginTop: 0 }}>
                Peça uma vistoria periódica ou de saída. Depois você escolhe a data em &quot;Agendar Vistoria&quot;.
              </p>

              <label htmlFor="imovel">Imóvel:</label>
              <select id="imovel" value={idimovel} onChange={(e) => setIdimovel(e.target.value)} required>
                <option value="">-- Selecione o imóvel --</option>
                {disponiveis.map((i) => (
                  <option key={i.idimovel} value={i.idimovel}>
                    {unidade(i)}
                  </option>
                ))}
              </select>

              <label htmlFor="tipo">Tipo:</label>
              <select id="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {TIPOS_SOLICITAVEIS.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </select>

              <label htmlFor="motivo">Motivo (opcional):</label>
              <textarea id="motivo" rows={3} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />

              <button type="submit" className="login-button" disabled={!idimovel || enviando}>
                {enviando ? "Enviando..." : "Solicitar vistoria"}
              </button>
            </>
          )}

          {emAberto.length > 0 && disponiveis.length > 0 ? (
            <p style={{ fontSize: "0.9em" }}>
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
