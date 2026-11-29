// U3 (critério de aceite): nenhuma tela usa alert/confirm/prompt do navegador.
// O Vite lê o texto de todos os arquivos de src/ (menos ui/, que implementa a troca, e _arquivadas/, fora do build).
import { describe, expect, it } from "vitest";

const fontes = import.meta.glob<string>(["../**/*.{js,jsx,ts,tsx}", "!./**", "!../_arquivadas/**", "!../**/*.test.*"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const PROIBIDO = /(^|[^.\w])(alert|confirm|prompt)\(/;

describe("U3: sem alert/confirm/prompt nativos", () => {
  it("varre as telas de verdade", () => {
    expect(Object.keys(fontes).length).toBeGreaterThan(30);
    expect(Object.keys(fontes).some((p) => p.includes("/ui/"))).toBe(false);
  });

  it("nenhum arquivo de src/ chama alert(), confirm() ou prompt()", () => {
    const achados = Object.entries(fontes).flatMap(([arquivo, texto]) =>
      texto
        .split("\n")
        .map((linha, i) => (PROIBIDO.test(linha) && !linha.trim().startsWith("//") ? `${arquivo}:${i + 1}` : ""))
        .filter(Boolean),
    );
    expect(achados).toEqual([]);
  });
});
