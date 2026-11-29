import { useEffect, useState } from "react";
import { apiFetch, urlDaApi } from "../../../services/api";

interface Versao {
  versao: number;
  atual?: boolean;
  gerado_em: string;
  gerado_por_ia?: boolean;
  sha256?: string | null;
}

const formatar = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

// R1: versões do relatório (GET /vistorias/:id/relatorios), da mais recente para a mais antiga.
// D3: o admin pode regerar o PDF a partir dos dados gravados (`podeRegerar`).
interface Props {
  idvistoria: string | number;
  versao?: number;
  podeRegerar?: boolean;
  aoRegerar?: () => void;
}

export default function VersoesRelatorio({ idvistoria, versao = 0, podeRegerar = false, aoRegerar }: Props) {
  const [versoes, setVersoes] = useState<Versao[] | null>(null);
  const [erro, setErro] = useState("");
  const [regerando, setRegerando] = useState(false);

  useEffect(() => {
    let ativo = true;
    apiFetch<Versao[]>(`/vistorias/${idvistoria}/relatorios`)
      .then((data) => ativo && setVersoes(Array.isArray(data) ? data : []))
      .catch(() => ativo && setVersoes([]));
    return () => {
      ativo = false;
    };
  }, [idvistoria, versao]);

  const regerar = async () => {
    setErro("");
    setRegerando(true);
    try {
      await apiFetch(`/vistorias/${idvistoria}/relatorio/regerar`, { method: "POST" });
      aoRegerar?.();
    } catch (err) {
      setErro((err as Error).message || "Não foi possível regerar o relatório.");
    } finally {
      setRegerando(false);
    }
  };

  if (!versoes || versoes.length === 0) return null;

  return (
    <section className="historico-vistoria" aria-labelledby="versoes-titulo">
      <h2 id="versoes-titulo">Versões do relatório</h2>
      <ol className="historico-lista">
        {versoes.map((v) => (
          <li key={v.versao} className="historico-item">
            <div className="historico-cabecalho">
              <a
                href={urlDaApi(`/vistorias/${idvistoria}/relatorio?versao=${v.versao}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Versão {v.versao}
                {v.atual ? " (atual)" : ""}
              </a>
              <time dateTime={v.gerado_em}>{formatar(v.gerado_em)}</time>
            </div>
            <div className="historico-detalhe">
              {v.gerado_por_ia ? "Texto gerado com IA" : "Texto padrão (sem IA)"}
              {v.sha256 ? ` · SHA-256 ${v.sha256.slice(0, 12)}…` : ""}
            </div>
          </li>
        ))}
      </ol>
      {podeRegerar ? (
        <button type="button" className="ui-botao ui-botao--secundario" onClick={regerar} disabled={regerando}>
          {regerando ? "Gerando nova versão..." : "Regerar relatório"}
        </button>
      ) : null}
      {erro ? <p role="alert">{erro}</p> : null}
    </section>
  );
}
