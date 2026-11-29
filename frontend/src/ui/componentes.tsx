// U1: componentes base do design system. Estilos em ui.css (só tokens).
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { tomDoStatus } from "./statusVistoria";
import "./ui.css";

type Variante = "primario" | "secundario" | "perigo" | "fantasma";

export function Button({
  variante = "primario",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  // React 19: `ref` chega como prop comum e vai junto no spread
  return <button type={type} className={`ui-botao ui-botao--${variante} ${className}`.trim()} {...props} />;
}

export type Tom = "sucesso" | "alerta" | "perigo" | "info" | "neutro";

export function Badge({ tom = "neutro", children }: { tom?: Tom; children: ReactNode }) {
  return <span className={`ui-badge ui-badge--${tom}`}>{children}</span>;
}

/** Badge com a cor de cada status da vistoria (mesma tabela em todas as telas). */
export function StatusBadge({ status }: { status: string }) {
  return <Badge tom={tomDoStatus(status)}>{status || "Indefinido"}</Badge>;
}

export function Card({ titulo, children, className = "" }: { titulo?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ui-card ${className}`.trim()}>
      {titulo ? <h2 className="ui-card__titulo">{titulo}</h2> : null}
      {children}
    </section>
  );
}

export function PageHeader({ titulo, descricao, acoes }: { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="ui-cabecalho">
      <div>
        <h1>{titulo}</h1>
        {descricao ? <p>{descricao}</p> : null}
      </div>
      {acoes ? <div>{acoes}</div> : null}
    </header>
  );
}

export function EmptyState({ titulo, children, acao }: { titulo: ReactNode; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="ui-vazio" role="status">
      <h2>{titulo}</h2>
      {children ? <p>{children}</p> : null}
      {acao}
    </div>
  );
}

export interface ConfirmDialogProps {
  aberto: boolean;
  titulo: ReactNode;
  children?: ReactNode;
  textoConfirmar?: string;
  perigoso?: boolean;
  /**
   * U3: exclusões destrutivas pedem que a pessoa digite este texto (ex.: o nome do item)
   * para liberar o botão de confirmar.
   */
  digitarParaConfirmar?: string;
  onConfirmar: () => void;
  onCancelar: () => void;
}

/** Substitui `window.confirm`/`prompt("SIM")` (U3). Esc ou clique fora cancelam. */
export function ConfirmDialog({
  aberto,
  titulo,
  children,
  textoConfirmar = "Confirmar",
  perigoso = false,
  digitarParaConfirmar,
  onConfirmar,
  onCancelar,
}: ConfirmDialogProps) {
  const idTitulo = useId();
  const [digitado, setDigitado] = useState("");
  const cancelarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return undefined;
    setDigitado("");
    cancelarRef.current?.focus();
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && onCancelar();
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, onCancelar]);

  if (!aberto) return null;
  const liberado = !digitarParaConfirmar || digitado.trim() === digitarParaConfirmar;

  return (
    <div className="ui-dialogo-fundo" onMouseDown={(e) => e.target === e.currentTarget && onCancelar()}>
      <div className="ui-dialogo" role="alertdialog" aria-modal="true" aria-labelledby={idTitulo}>
        <h2 id={idTitulo}>{titulo}</h2>
        {children}
        {digitarParaConfirmar ? (
          <label>
            Digite <strong>{digitarParaConfirmar}</strong> para confirmar
            <input className="ui-campo" value={digitado} onChange={(e) => setDigitado(e.target.value)} />
          </label>
        ) : null}
        <div className="ui-dialogo__acoes">
          <Button variante="secundario" ref={cancelarRef} onClick={onCancelar}>
            Cancelar
          </Button>
          <Button variante={perigoso ? "perigo" : "primario"} onClick={onConfirmar} disabled={!liberado}>
            {textoConfirmar}
          </Button>
        </div>
      </div>
    </div>
  );
}
