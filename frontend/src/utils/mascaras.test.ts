import { describe, expect, it } from "vitest";
import { digitos, formatarCep, formatarCpf, formatarTelefone, mascararCep, mascararCpf, mascararTelefone } from "./mascaras";

describe("U5: máscaras num só lugar", () => {
  it("mascarar vai formando a máscara enquanto digita", () => {
    expect(mascararCpf("5299822")).toBe("529.982.2");
    expect(mascararCpf("529.982.247-25999")).toBe("529.982.247-25");
    expect(mascararTelefone("8599")).toBe("(85) 99");
    expect(mascararTelefone("85999998888")).toBe("(85) 99999-8888");
    expect(mascararTelefone("8533334444")).toBe("(85) 3333-4444");
    expect(mascararCep("60000123")).toBe("60000-123");
  });

  it("formatar só formata valor completo e preserva o mascarado da LGPD", () => {
    expect(formatarCpf("52998224725")).toBe("529.982.247-25");
    expect(formatarCpf("***.982.247-**")).toBe("***.982.247-**");
    expect(formatarCpf("123")).toBe("123");
    expect(formatarTelefone("5585999998888")).toBe("(85) 99999-8888");
    expect(formatarCep("60000123")).toBe("60000-123");
    expect(formatarCep(null)).toBe("");
  });

  it("digitos limpa qualquer coisa", () => {
    expect(digitos("(85) 9.9")).toBe("8599");
    expect(digitos(undefined)).toBe("");
  });
});
