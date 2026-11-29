import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../../../services/api";
import { ROTAS } from "../../../../rotas";
import { rotuloTipo, STATUS_FINAIS, TIPOS_VISTORIA } from "../../../../utils/tipoVistoria";

interface VistoriaDoImovel {
  idvistoria: number;
  status: string;
  tipo: string;
  dataagendada?: string | null;
  datahorafim?: string | null;
}

const formatarData = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "-";

// F4: histórico de vistorias do imóvel e criação de uma nova (periódica, de saída...).
// Só um imóvel sem vistoria em aberto aceita uma nova (a API responde 409 caso contrário).
export default function VistoriasDoImovel({ idimovel }: { idimovel: string | number }) {
  const navigate = useNavigate();
  const [vistorias, setVistorias] = useState<VistoriaDoImovel[] | null>(null);
  const [tipo, setTipo] = useState<string>("periodica");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(() => {
    apiFetch<VistoriaDoImovel[]>(`/imoveis/${idimovel}/vistorias`)
      .then((data) => setVistorias(Array.isArray(data) ? data : []))
      .catch((err) => setErro((err as Error).message || "Não foi possível carregar as vistorias."));
  }, [idimovel]);

  useEffect(carregar, [carregar]);

  const emAberto = vistorias?.find((v) => !STATUS_FINAIS.includes(v.status));

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await apiFetch("/vistorias", {
        method: "POST",
        body: JSON.stringify({ idimovel: Number(idimovel), tipo, motivo: motivo || undefined }),
      });
      setMotivo("");
      carregar();
    } catch (err) {
      setErro((err as Error).message || "Não foi possível criar a vistoria.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="form-container form-pilha form-secao" aria-labelledby="vistorias-imovel-titulo">
      <h2 id="vistorias-imovel-titulo">Vistorias do imóvel</h2>

      {vistorias === null ? (
        <p>Carregando...</p>
      ) : vistorias.length === 0 ? (
        <p>Nenhuma vistoria.</p>
      ) : (
        <ul>
          {vistorias.map((v) => (
            <li key={v.idvistoria}>
              <button
                type="button"
                className="btn-editar"
                onClick={() => navigate(ROTAS.vistoria(v.idvistoria))}
              >
                #{v.idvistoria}
              </button>{" "}
              {rotuloTipo(v.tipo)} · {v.status} · {formatarData(v.datahorafim || v.dataagendada)}
            </li>
          ))}
        </ul>
      )}

      {emAberto ? (
        <p>A vistoria #{emAberto.idvistoria} está em aberto. Uma nova só pode ser criada depois que ela terminar.</p>
      ) : vistorias !== null ? (
        <form onSubmit={criar}>
          <div className="form-group">
            <label htmlFor="nova-tipo">Nova vistoria</label>
            <select id="nova-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_VISTORIA.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="nova-motivo">Observação (opcional)</label>
            <input id="nova-motivo" maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <div className="form-actions">
            <button type="submit" className="btn-salvar" disabled={enviando}>
              {enviando ? "Criando..." : "Criar vistoria"}
            </button>
          </div>
        </form>
      ) : null}

      {erro ? <p role="alert">{erro}</p> : null}
    </section>
  );
}
