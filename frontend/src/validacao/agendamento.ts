// U5: agendar e reagendar vistoria — mesmas regras de `agendamento`/`reagendamento` do backend
// (data AAAA-MM-DD, hora HH:mm) + o que só faz sentido na tela: escolher a vistoria e não marcar no passado.
import { z } from "zod";

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** "Hoje" no fuso de quem usa (input type=date). `toISOString()` usava UTC e, à noite no Brasil, já era amanhã. */
export function hojeLocal(agora = new Date()): string {
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}

export function agoraHoraLocal(agora = new Date()): string {
  return `${doisDigitos(agora.getHours())}:${doisDigitos(agora.getMinutes())}`;
}

const base = z.object({
  idvistoria: z.string().min(1, { error: "Selecione a vistoria." }),
  dataagendada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Informe a data." }),
  horaagendada: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Informe a hora." }),
  motivo: z.string().trim().max(1000, { error: "O motivo deve ter no máximo 1000 caracteres." }),
});

/** `agora` é parâmetro para os testes. */
export function schemaAgendamento({ exigeMotivo = false, agora = () => new Date() } = {}) {
  return base.superRefine((d, ctx) => {
    // só compara quando data e hora estão no formato certo (o Date do navegador aceita lixo como "T:00")
    const formatoOk = /^\d{4}-\d{2}-\d{2}$/.test(d.dataagendada) && /^\d{2}:\d{2}$/.test(d.horaagendada);
    const quando = new Date(`${d.dataagendada}T${d.horaagendada}:00`);
    if (formatoOk && !Number.isNaN(quando.getTime()) && quando.getTime() <= agora().getTime()) {
      ctx.addIssue({ code: "custom", path: ["horaagendada"], message: "Escolha uma data e hora no futuro." });
    }
    if (exigeMotivo && !d.motivo) {
      ctx.addIssue({ code: "custom", path: ["motivo"], message: "Conte o motivo da mudança." });
    }
  });
}

export type DadosAgendamento = z.input<typeof base>;
