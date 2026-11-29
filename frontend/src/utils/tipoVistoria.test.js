import { describe, expect, it } from "vitest";
import { rotuloTipo, TIPOS_SOLICITAVEIS } from "./tipoVistoria";

describe("tipoVistoria (F4)", () => {
  it("rótulos e fallback", () => {
    expect(rotuloTipo("saida")).toBe("Saída");
    expect(rotuloTipo("periodica")).toBe("Periódica");
    expect(rotuloTipo(undefined)).toBe("-");
  });

  it("cliente não solicita vistoria de entrega", () => {
    expect(TIPOS_SOLICITAVEIS.map((t) => t.valor)).toEqual(["periodica", "saida"]);
  });
});
