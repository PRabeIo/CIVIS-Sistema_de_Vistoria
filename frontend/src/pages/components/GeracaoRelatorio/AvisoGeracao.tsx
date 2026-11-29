import { useEffect } from "react";
import { geracaoAtiva, type Geracao } from "../../../utils/geracaoRelatorio";

const INTERVALO_MS = 2000;

/**
 * R2: aviso da geração do relatório (que roda em segundo plano no servidor).
 * Enquanto está pendente/processando, chama `aoAtualizar` a cada 2 s para a tela recarregar a vistoria.
 * Mostra o erro da última geração, se houve.
 */
export default function AvisoGeracao({ geracao, aoAtualizar }: { geracao?: Geracao | null; aoAtualizar: () => void }) {
  const ativa = geracaoAtiva(geracao);

  useEffect(() => {
    if (!ativa) return undefined;
    const t = setTimeout(aoAtualizar, INTERVALO_MS);
    return () => clearTimeout(t);
  }, [ativa, geracao, aoAtualizar]);

  if (ativa) {
    return (
      <p className="aviso-revisao" role="status" aria-live="polite">
        {geracao?.tipo === "regerar" ? "Gerando uma nova versão do relatório..." : "Gerando o relatório..."} Isso pode
        levar alguns segundos; a página se atualiza sozinha.
      </p>
    );
  }
  if (geracao?.status === "erro") {
    return (
      <p className="aviso-revisao" role="alert">
        A última geração do relatório falhou: {geracao.erro}
      </p>
    );
  }
  return null;
}
