// U1: campos de formulário, tabela responsiva e skeleton do design system. Estilos em ui.css (só tokens).
import { useId, type ComponentProps, type ReactNode } from "react";
import "./ui.css";

interface PropsCampo {
  rotulo: ReactNode;
  /** Mensagem de erro: pinta a borda, marca aria-invalid e é lida pelo leitor de tela. */
  erro?: string | null;
  /** Texto de ajuda abaixo do campo. */
  dica?: ReactNode;
}

/** Envolve um controle com <label htmlFor>, dica e erro ligados por aria-describedby (U11). */
function Campo({
  id,
  rotulo,
  erro,
  dica,
  children,
}: PropsCampo & { id: string; children: (aria: Record<string, unknown>) => ReactNode }) {
  const idDica = dica ? `${id}-dica` : undefined;
  const idErro = erro ? `${id}-erro` : undefined;
  const descritoPor = [idDica, idErro].filter(Boolean).join(" ") || undefined;
  return (
    <div className="ui-grupo">
      <label htmlFor={id} className="ui-rotulo">
        {rotulo}
      </label>
      {children({ id, "aria-invalid": erro ? true : undefined, "aria-describedby": descritoPor })}
      {dica ? (
        <small id={idDica} className="ui-dica">
          {dica}
        </small>
      ) : null}
      {erro ? (
        <small id={idErro} className="ui-erro" role="alert">
          {erro}
        </small>
      ) : null}
    </div>
  );
}

export function Input({ rotulo, erro, dica, id, className = "", ...props }: PropsCampo & ComponentProps<"input">) {
  const auto = useId();
  return (
    <Campo id={id ?? auto} rotulo={rotulo} erro={erro} dica={dica}>
      {(aria) => <input className={`ui-campo ${className}`.trim()} {...aria} {...props} />}
    </Campo>
  );
}

export function Select({ rotulo, erro, dica, id, className = "", ...props }: PropsCampo & ComponentProps<"select">) {
  const auto = useId();
  return (
    <Campo id={id ?? auto} rotulo={rotulo} erro={erro} dica={dica}>
      {(aria) => <select className={`ui-campo ${className}`.trim()} {...aria} {...props} />}
    </Campo>
  );
}

export function Textarea({ rotulo, erro, dica, id, className = "", ...props }: PropsCampo & ComponentProps<"textarea">) {
  const auto = useId();
  return (
    <Campo id={id ?? auto} rotulo={rotulo} erro={erro} dica={dica}>
      {(aria) => <textarea className={`ui-campo ${className}`.trim()} {...aria} {...props} />}
    </Campo>
  );
}

export interface Coluna<T> {
  titulo: string;
  /** Valor da célula; no celular, `titulo` aparece como rótulo acima dele. */
  valor: (linha: T) => ReactNode;
}

/** Tabela que vira lista de cards no celular (rótulo de cada coluna vem do título). */
export function Table<T>({
  colunas,
  linhas,
  chave,
  vazio = "Nada por aqui ainda.",
}: {
  colunas: Coluna<T>[];
  linhas: T[];
  chave: (linha: T) => string | number;
  vazio?: ReactNode;
}) {
  if (linhas.length === 0) return <p className="ui-tabela__vazio">{vazio}</p>;
  return (
    <div className="ui-tabela">
      <table>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th key={c.titulo} scope="col">
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={chave(l)}>
              {colunas.map((c) => (
                <td key={c.titulo} data-label={c.titulo}>
                  {c.valor(l)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bloco cinza animado enquanto os dados carregam (respeita prefers-reduced-motion). */
export function Skeleton({ linhas = 3, rotulo = "Carregando" }: { linhas?: number; rotulo?: string }) {
  return (
    <div className="ui-skeleton" role="status" aria-label={rotulo}>
      {Array.from({ length: linhas }, (_, i) => (
        <span key={i} className="ui-skeleton__linha" />
      ))}
    </div>
  );
}
