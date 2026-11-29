// U5: endereço pelo CEP (ViaCEP, serviço público e gratuito; só o CEP sai do navegador).
import { digitos } from "../utils/mascaras";

export interface Endereco {
  cep: string;
  rua: string;
  bairro: string;
  cidade: string;
  uf: string;
}

/** Endereço do CEP, ou null se o CEP estiver incompleto, não existir ou o serviço falhar (a pessoa digita à mão). */
export async function buscarCep(cep: string, sinal?: AbortSignal): Promise<Endereco | null> {
  const d = digitos(cep);
  if (d.length !== 8) return null;
  try {
    const r = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: sinal });
    if (!r.ok) return null;
    const j = (await r.json()) as Record<string, string> & { erro?: unknown };
    if (j.erro) return null;
    return { cep: d, rua: j.logradouro ?? "", bairro: j.bairro ?? "", cidade: j.localidade ?? "", uf: j.uf ?? "" };
  } catch {
    return null;
  }
}
