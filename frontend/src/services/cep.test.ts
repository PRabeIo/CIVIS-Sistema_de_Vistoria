import { afterEach, describe, expect, it, vi } from "vitest";
import { buscarCep } from "./cep";

afterEach(() => vi.unstubAllGlobals());

describe("U5: busca de endereço pelo CEP", () => {
  it("consulta o ViaCEP só com os dígitos e devolve o endereço", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logradouro: "Rua A", bairro: "Centro", localidade: "Vitória", uf: "ES" }),
    });
    vi.stubGlobal("fetch", fetch);
    await expect(buscarCep("29010-000")).resolves.toEqual({ cep: "29010000", rua: "Rua A", bairro: "Centro", cidade: "Vitória", uf: "ES" });
    expect(fetch.mock.calls[0][0]).toBe("https://viacep.com.br/ws/29010000/json/");
  });

  it("CEP incompleto não consulta; inexistente ou falha de rede devolvem null", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(buscarCep("2901")).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();

    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ erro: true }) });
    await expect(buscarCep("00000000")).resolves.toBeNull();
    fetch.mockRejectedValueOnce(new Error("offline"));
    await expect(buscarCep("29010000")).resolves.toBeNull();
  });
});
