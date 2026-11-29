// U2 (critério de aceite): o CSS do app caiu pela metade (6.160 linhas antes do U2) e não volta a crescer
// sem querer. Se uma tela nova precisar de mais, prefira os componentes e tokens do design system.
// Lê os arquivos do disco: no Vitest, `import "x.css?raw"` chega vazio.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "..");
const LINHAS_ANTES_DO_U2 = 6160;

function folhas(dir = SRC) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "_arquivadas" ? [] : folhas(p);
    return e.name.endsWith(".css") ? [{ arquivo: path.relative(SRC, p).split(path.sep).join("/"), css: fs.readFileSync(p, "utf8") }] : [];
  });
}

/** Seletores que, soltos numa folha de página, mudam telas que nem importam a folha. */
// (`body.inicial-body`, com a classe que a própria tela põe no body, é escopado e passa)
const GLOBAL_PERIGOSO = /^(html|body|\*|#root)(?![\w.-])|^\.(form-group|titulo-centralizado|main-content|btn)(?![\w-])/;

function seletoresVazando({ arquivo, css }) {
  // todo texto antes de "{" é um seletor (inclusive dentro de @media)
  return [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)]
    .map(([, sel]) => sel.trim())
    .filter((sel) => sel && !sel.startsWith("@"))
    .flatMap((sel) => sel.split(",").map((s) => s.trim()))
    .filter((s) => GLOBAL_PERIGOSO.test(s))
    .map((s) => `${arquivo}: ${s}`);
}

describe("U2: orçamento de CSS", () => {
  it("lê as folhas do app (sanidade)", () => {
    const lista = folhas();
    expect(lista.some((f) => f.arquivo === "ui/tokens.css" && f.css.includes("--cor-primaria"))).toBe(true);
  });

  it("o total fica em no máximo metade do que era antes do U2", () => {
    const total = folhas().reduce((soma, f) => soma + f.css.split("\n").length, 0);
    expect(total).toBeLessThanOrEqual(LINHAS_ANTES_DO_U2 / 2);
  });

  it("nenhuma folha de página usa seletor global que vaze para outras telas", () => {
    const paginas = folhas().filter((f) => f.arquivo.startsWith("pages/") && !f.arquivo.endsWith("navbar.css"));
    expect(paginas.flatMap(seletoresVazando)).toEqual([]);
  });

  it("o detector pega um vazamento (sanidade)", () => {
    expect(seletoresVazando({ arquivo: "x.css", css: "@media (x) { body { color: red } }\n.ok .form-group {}" })).toEqual([
      "x.css: body",
    ]);
  });
});

describe("U1: cores só nos tokens", () => {
  const COR_FIXA = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;

  it("nenhuma folha fora de ui/tokens.css usa cor fixa", () => {
    const comCor = folhas()
      .filter((f) => f.arquivo !== "ui/tokens.css")
      .flatMap((f) =>
        f.css
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .split("\n")
          .map((linha, i) => (COR_FIXA.test(linha) ? `${f.arquivo}:${i + 1}` : null))
          .filter(Boolean),
      );
    expect(comCor).toEqual([]);
  });

  it("nenhuma tela usa cor fixa em style={{}}", () => {
    function jsx(dir = SRC) {
      return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return e.name === "_arquivadas" ? [] : jsx(p);
        return /\.(jsx|tsx)$/.test(e.name) && !e.name.includes(".test.") ? [p] : [];
      });
    }
    const comCor = jsx().filter((p) => /style=\{\{[^}]*(#[0-9a-fA-F]{3,6}\b|rgba?\()/.test(fs.readFileSync(p, "utf8")));
    expect(comCor.map((p) => path.relative(SRC, p))).toEqual([]);
  });
});
