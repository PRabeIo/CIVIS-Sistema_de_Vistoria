// U4: TanStack Query para cache, loading e erro das listas.
// Padrão: cada lista tem uma chave em `chaves` e um hook `useX()`; depois de criar/editar/excluir,
// chame `useAtualizarLista()(chaves.x)` (ou deixe a tela recarregar: com staleTime 0, a lista em cache
// aparece na hora e é atualizada em segundo plano ao voltar para ela).
import { QueryCache, QueryClient, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { avisar } from "../ui";
import { apiFetch } from "./api";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: { mensagemErro?: string };
  }
}

export const chaves = {
  clientes: ["clientes"],
  funcionarios: ["funcionarios"],
  empreendimentos: ["empreendimentos"],
  vistoriadores: ["vistoriadores"],
  painel: ["painel"],
  vistorias: ["vistorias"],
} as const satisfies Record<string, QueryKey>;

/** Um QueryClient por app (e um novo por teste). Erro de carregamento vira toast, com a mensagem da tela. */
export function criarQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (erro, query) => avisar.erro(query.meta?.mensagemErro ?? erro.message),
    }),
    defaultOptions: {
      queries: {
        // 401 já é tratado no apiFetch (renova ou leva ao login); outros erros: uma nova tentativa
        retry: (tentativas) => tentativas < 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

function useLista<T>(chave: QueryKey, caminho: string, mensagemErro: string) {
  const consulta = useQuery({
    queryKey: chave,
    queryFn: () => apiFetch<T[]>(caminho),
    select: (dados) => (Array.isArray(dados) ? dados : []),
    meta: { mensagemErro },
  });
  return { ...consulta, dados: consulta.data ?? [] };
}

export interface Cliente {
  idcliente: number;
  nome: string;
  cpf: string;
  email: string;
  telefone?: string | null;
}

export interface Funcionario {
  id: number;
  nome: string;
  cpf: string;
  email: string;
  telefone?: string | null;
  cargo: string;
  ativo: boolean;
}

export interface Empreendimento {
  idempreendimento: number;
  nome: string;
  construtora?: string | null;
  rua?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  anexos?: string | null;
  imagemempreendimento?: string | null;
  imagem?: string | null;
}

export const useClientes = () => useLista<Cliente>(chaves.clientes, "/clientes", "Não foi possível carregar os clientes.");
export const useFuncionarios = () =>
  useLista<Funcionario>(chaves.funcionarios, "/funcionarios", "Não foi possível carregar os funcionários.");
export const useEmpreendimentos = () =>
  useLista<Empreendimento>(chaves.empreendimentos, "/empreendimentos", "Não foi possível carregar os empreendimentos.");
export const useVistoriadores = () =>
  useLista<{ idvistoriador: number; nome: string }>(chaves.vistoriadores, "/vistoriadores", "Não foi possível carregar os vistoriadores.");

/** Marca a lista como desatualizada e busca de novo (depois de criar, editar ou excluir). */
export function useAtualizarLista() {
  const qc = useQueryClient();
  return (chave: QueryKey) => qc.invalidateQueries({ queryKey: chave });
}
