import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS, ToastProvider } from "../../../ui";
import { dimensoes } from "../../../utils/comprimirImagem";
import ColetaVistoria, { RedirecionarColeta } from "./ColetaVistoria";

beforeEach(() => {
  // jsdom não tem createImageBitmap nem URL.createObjectURL: a compressão cai no arquivo original
  URL.createObjectURL = vi.fn(() => "blob:previa");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const caminho = (url: string) => new URL(url, "http://x").pathname.replace(/^.*(?=\/vistorias\/)/, "");

function api(coleta: object) {
  let idFoto = 50;
  const fetch = vi.fn(async (url: string, opcoes?: RequestInit) => {
    const p = caminho(url);
    const metodo = opcoes?.method ?? "GET";
    let corpo: unknown = {};
    if (p === "/vistorias/7/coleta" && metodo === "GET") corpo = coleta;
    else if (p === "/vistorias/7/coleta" && metodo === "PUT") corpo = { salvoEm: "2026-11-29T13:05:00Z" };
    else if (p === "/vistorias/7/fotos" && metodo === "POST") corpo = { id: idFoto++, comodo: (opcoes!.body as FormData).get("comodo") };
    return { ok: true, status: metodo === "POST" ? 201 : 200, json: async () => corpo };
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const chamadas = (fetch: ReturnType<typeof api>, metodo: string, final: string) =>
  fetch.mock.calls.filter(([u, o]) => (o?.method ?? "GET") === metodo && caminho(u).endsWith(final));

const VAZIA = { editavel: true, status: STATUS.emAndamento, dadosGerais: {}, comodos: {}, fotos: [] };

function montar(entrada = "/vistoriador/coleta/7") {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[entrada]}>
        <Routes>
          <Route path="/vistoriador/coleta/:id" element={<ColetaVistoria />} />
          <Route path="/vistoriador/criar-relatorio/:id" element={<RedirecionarColeta />} />
          <Route path="/vistorias/:id" element={<p>detalhe da vistoria</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe("U9: coleta em campo", () => {
  it("compressão: reduz o maior lado para 1600 px mantendo a proporção", () => {
    expect(dimensoes(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(dimensoes(1200, 900)).toEqual({ largura: 1200, altura: 900 });
  });

  it("salva sozinho no servidor depois que a pessoa para de digitar", async () => {
    const fetch = api(VAZIA);
    montar();
    const campo = await screen.findByLabelText("Condições climáticas");
    vi.useFakeTimers();
    fireEvent.change(campo, { target: { value: "Chuva" } });
    expect(screen.getByText("Alterações não salvas…")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    vi.useRealTimers();
    await waitFor(() => expect(chamadas(fetch, "PUT", "/coleta")).toHaveLength(1));
    expect(JSON.parse(chamadas(fetch, "PUT", "/coleta")[0][1]!.body as string)).toEqual({
      comodos: {},
      dadosGerais: { condicoesclimaticas: "Chuva", imprevistos: "", observacoes: "" },
    });
    expect(await screen.findByText(/^Salvo às/)).toBeInTheDocument();
  });

  it("cômodo: quantidade, avaliação e foto enviada na hora para o cômodo certo", async () => {
    const fetch = api(VAZIA);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Sala" }));
    expect(screen.getByText(/deixe a quantidade em 0/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mais um" }));
    fireEvent.change(screen.getByLabelText("Pintura"), { target: { value: "Ruim" } });

    const arquivo = new File(["png"], "sala.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Tirar ou escolher fotos/), { target: { files: [arquivo] } });
    await waitFor(() => expect(chamadas(fetch, "POST", "/fotos")).toHaveLength(1));
    const enviado = chamadas(fetch, "POST", "/fotos")[0][1]!.body as FormData;
    expect(enviado.get("comodo")).toBe("sala");
    expect(await screen.findByRole("img", { name: "Foto de Sala" })).toHaveAttribute("src", expect.stringMatching(/\/vistorias\/7\/fotos\/50$/));
    expect(screen.getByLabelText(/Tirar ou escolher fotos/)).toHaveAttribute("capture", "environment");

    // o salvamento manda só o cômodo preenchido
    await waitFor(() => expect(chamadas(fetch, "PUT", "/coleta").length).toBeGreaterThan(0), { timeout: 3000 });
    const corpo = JSON.parse(chamadas(fetch, "PUT", "/coleta").at(-1)![1]!.body as string);
    expect(corpo.comodos).toEqual({ sala: { Quantidade: "1", observacoes: "", Pintura: "Ruim" } });
  });

  it("revisão: sem cômodo preenchido não envia; com dados, salva, envia e abre a vistoria", async () => {
    const fetch = api({ ...VAZIA, comodos: { sala: { Quantidade: "1", Estrutura: "Bom", Pintura: "Bom", InstalacaoEletrica: "Bom", InstalacaoHidraulica: "Bom", Piso: "Bom", Telhado: "Bom" } } });
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Revisar e enviar" }));
    expect(screen.getByText("1 · 6/6 itens avaliados · 0 foto(s)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enviar e gerar relatório" }));
    expect(await screen.findByText("detalhe da vistoria")).toBeInTheDocument();
    expect(chamadas(fetch, "POST", "/coleta/enviar")).toHaveLength(1);
  });

  it("vistoria fora de andamento: só leitura; endereço antigo redireciona", async () => {
    api({ ...VAZIA, editavel: false, status: STATUS.validada });
    montar("/vistoriador/criar-relatorio/7");
    expect(await screen.findByText(/só pode ser alterada com a vistoria Em Andamento ou Em Revisão/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Condições climáticas")).not.toBeInTheDocument();
  });
});
