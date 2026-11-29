// src/services/api.ts (U4: camada de dados em TypeScript)
// S5: a sessão vive em cookies httpOnly (o JavaScript não vê o token). Toda chamada vai com
// `credentials: "include"`; em 401, tenta renovar a sessão uma vez e repete a chamada.
import { API_BASE_URL } from "../config";
import { limparUsuario, marcarSessaoExpirada } from "../auth/sessao";

const urlDe = (path: string): string => (path.startsWith("http") ? path : `${API_BASE_URL}${path}`);

// Rotas em que um 401 é resposta final (não faz sentido tentar renovar).
const SEM_RENOVACAO = ["/auth/login", "/auth/refresh", "/auth/logout"];

let renovacaoEmAndamento: Promise<boolean> | null = null;

/** Renova a sessão (POST /auth/refresh). Chamadas simultâneas compartilham a mesma renovação. */
export function renovarSessao(): Promise<boolean> {
  if (!renovacaoEmAndamento) {
    renovacaoEmAndamento = fetch(urlDe("/auth/refresh"), { method: "POST", credentials: "include" })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        renovacaoEmAndamento = null;
      });
  }
  return renovacaoEmAndamento;
}

function montarHeaders(options: RequestInit): Record<string, string> {
  const headers: Record<string, string> = { ...((options.headers as Record<string, string>) || {}) };
  const isFormData = typeof FormData !== "undefined" && options?.body instanceof FormData;

  if (isFormData) {
    // deixa o navegador definir o multipart boundary
    for (const k of Object.keys(headers)) {
      if (k.toLowerCase() === "content-type") delete headers[k];
    }
  } else if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type")) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

/**
 * fetch com: baseURL, cookies de sessão, JSON automático (exceto FormData),
 * renovação automática da sessão e erro padronizado.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as telas em JS ainda leem campos livres
export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const executar = () => fetch(urlDe(path), { ...options, headers: montarHeaders(options), credentials: "include" });

  let response = await executar();

  if (response.status === 401 && !SEM_RENOVACAO.some((p) => path.startsWith(p))) {
    if (await renovarSessao()) {
      response = await executar();
    }
    if (response.status === 401) encerrarSessao();
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // corpo vazio (204) ou não-JSON
  }

  if (!response.ok) {
    throw new ErroApi(mensagemDeErro(data, "Erro na resposta do servidor."), response.status, data);
  }

  return data as T;
}

/**
 * Erro de uma chamada à API. É um Error comum (as telas antigas só leem `.message`), com o status,
 * o código e, em erros de validação, a mensagem de cada campo (U5: o formulário mostra cada uma no seu campo).
 */
export class ErroApi extends Error {
  readonly status: number;
  readonly codigo: string | undefined;
  readonly campos: Record<string, string>;

  constructor(mensagem: string, status: number, corpo: unknown) {
    super(mensagem);
    this.name = "ErroApi";
    this.status = status;
    const erro = (corpo as { erro?: { codigo?: string; campos?: Record<string, string> } } | null)?.erro;
    this.codigo = erro?.codigo;
    this.campos = erro?.campos ?? {};
  }
}

/** Extrai a mensagem do corpo de erro da API: { erro: { codigo, mensagem } } (formato único desde o B3). */
export function mensagemDeErro(data: unknown, fallback = "Erro na resposta do servidor."): string {
  const mensagem = (data as { erro?: { mensagem?: unknown } } | null)?.erro?.mensagem;
  return (typeof mensagem === "string" && mensagem) || fallback;
}

/**
 * Endereço completo de um caminho da API (ex.: o `relatorio_url` "/vistorias/1/relatorio").
 * Links para a API abertos no navegador levam o cookie de sessão (mesmo site).
 */
export function urlDaApi<T extends string | null | undefined>(caminho: T): T | string {
  if (!caminho) return caminho;
  return caminho.startsWith("/") && !caminho.startsWith("//") ? `${API_BASE_URL}${caminho}` : caminho;
}

/** Tipos de imagem aceitos pelo backend nos uploads (S3). */
export const IMAGENS_ACEITAS = "image/jpeg,image/png,image/webp";
/** Fotos do relatório e assinatura: só JPEG/PNG, que o PDF consegue desenhar. */
export const IMAGENS_PDF = "image/jpeg,image/png";

/** Sessão inválida: limpa os dados locais e volta para o login, que avisa "sua sessão expirou" (U4). */
export function encerrarSessao(): void {
  limparUsuario();
  marcarSessaoExpirada();
  if (window.location.pathname !== "/login") {
    window.location.assign("/login");
  }
}

/** Revoga a sessão no servidor (apaga os cookies). Não bloqueia a navegação. */
export function logoutNoServidor(): Promise<unknown> {
  return fetch(urlDe("/auth/logout"), { method: "POST", credentials: "include" }).catch(() => undefined);
}
