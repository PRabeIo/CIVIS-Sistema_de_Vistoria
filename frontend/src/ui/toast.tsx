// U1/U3: toasts no lugar de `alert()`. Envolva o app com <ToastProvider> e use `useToast()`.
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ContextoToast, type ApiToast, type TipoToast } from "./useToast";
import { AvisosHost } from "./avisosHost";
import "./ui.css";

interface Toast {
  id: number;
  tipo: TipoToast;
  mensagem: string;
}

const DURACAO_MS = 5000;

export function ToastProvider({ children, duracaoMs = DURACAO_MS }: { children: ReactNode; duracaoMs?: number }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const proximo = useRef(1);

  const fechar = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const mostrar = useCallback(
    (mensagem: string, tipo: TipoToast = "info") => {
      const id = proximo.current++;
      setToasts((t) => [...t, { id, tipo, mensagem }]);
      setTimeout(() => fechar(id), duracaoMs);
    },
    [duracaoMs, fechar],
  );
  const api = useMemo<ApiToast>(
    () => ({ mostrar, sucesso: (m) => mostrar(m, "sucesso"), erro: (m) => mostrar(m, "erro") }),
    [mostrar],
  );

  return (
    <ContextoToast.Provider value={api}>
      {/* antes das telas: os efeitos dele rodam primeiro, então `avisar` já funciona no useEffect de montagem */}
      <AvisosHost />
      {children}
      <div className="ui-toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`ui-toast ui-toast--${t.tipo}`} role={t.tipo === "erro" ? "alert" : "status"}>
            <span>{t.mensagem}</span>
            <button type="button" aria-label="Fechar aviso" onClick={() => fechar(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ContextoToast.Provider>
  );
}
