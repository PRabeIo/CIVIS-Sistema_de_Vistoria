import { describe, expect, it } from "vitest";
import { hojeLocal, schemaAgendamento } from "./agendamento";

const agora = () => new Date(2026, 10, 28, 22, 30); // 28/11/2026 22:30 no fuso local
const ok = { idvistoria: "7", dataagendada: "2026-11-29", horaagendada: "09:00", motivo: "" };
const erros = (r: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.join("."), i.message]));

describe("U5: regras do agendamento", () => {
  it("hoje é o dia local, não o de Greenwich (às 22:30 no Brasil ainda é dia 28)", () => {
    expect(hojeLocal(agora())).toBe("2026-11-28");
  });

  it("aceita data futura e exige vistoria, data e hora", () => {
    expect(schemaAgendamento({ agora }).safeParse(ok).success).toBe(true);
    expect(erros(schemaAgendamento({ agora }).safeParse({ idvistoria: "", dataagendada: "", horaagendada: "", motivo: "" }))).toEqual({
      idvistoria: "Selecione a vistoria.",
      dataagendada: "Informe a data.",
      horaagendada: "Informe a hora.",
    });
  });

  it("recusa data/hora no passado (o erro vai para a hora)", () => {
    const r = schemaAgendamento({ agora }).safeParse({ ...ok, dataagendada: "2026-11-28", horaagendada: "22:00" });
    expect(erros(r)).toEqual({ horaagendada: "Escolha uma data e hora no futuro." });
  });

  it("reagendar exige motivo", () => {
    expect(erros(schemaAgendamento({ agora, exigeMotivo: true }).safeParse(ok))).toEqual({ motivo: "Conte o motivo da mudança." });
    expect(schemaAgendamento({ agora, exigeMotivo: true }).safeParse({ ...ok, motivo: "Viagem" }).success).toBe(true);
  });
});
