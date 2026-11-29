// U3: monta o ConfirmDialog das chamadas a `confirmar()` e liga `avisar` aos toasts.
import { useCallback, useEffect, useRef, useState } from "react";
import { registrarAvisos, type OpcoesConfirmacao } from "./avisos";
import { ConfirmDialog } from "./componentes";
import { useToast } from "./useToast";

interface Pendente extends OpcoesConfirmacao {
  resolver: (ok: boolean) => void;
}

export function AvisosHost() {
  const toast = useToast();
  const [fila, setFila] = useState<Pendente[]>([]);

  useEffect(() => {
    registrarAvisos(
      (m, t) => toast.mostrar(m, t),
      (o) => new Promise<boolean>((resolver) => setFila((f) => [...f, { ...o, resolver }])),
    );
    return () => registrarAvisos(null, null);
  }, [toast]);

  const atual = fila[0];
  const atualRef = useRef<Pendente | undefined>(undefined);
  atualRef.current = atual;
  // estável: o ConfirmDialog refaz foco/campo digitado quando onCancelar muda
  const responder = useCallback((ok: boolean) => {
    const pendente = atualRef.current;
    if (!pendente) return;
    atualRef.current = undefined;
    pendente.resolver(ok);
    setFila((f) => f.filter((p) => p !== pendente));
  }, []);
  const cancelar = useCallback(() => responder(false), [responder]);

  return (
    <ConfirmDialog
      aberto={Boolean(atual)}
      titulo={atual?.titulo ?? ""}
      textoConfirmar={atual?.textoConfirmar}
      perigoso={atual?.perigoso}
      digitarParaConfirmar={atual?.digitarParaConfirmar}
      onConfirmar={() => responder(true)}
      onCancelar={cancelar}
    >
      {atual?.mensagem ? <p className="ui-dialogo__mensagem">{atual.mensagem}</p> : null}
    </ConfirmDialog>
  );
}
