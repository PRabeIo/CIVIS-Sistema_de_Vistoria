// U1/U3: contexto e hook dos toasts (o provider fica em toast.tsx).
import { createContext, useContext } from "react";

export type TipoToast = "sucesso" | "erro" | "info";
export interface ApiToast {
  mostrar: (mensagem: string, tipo?: TipoToast) => void;
  sucesso: (mensagem: string) => void;
  erro: (mensagem: string) => void;
}

export const ContextoToast = createContext<ApiToast | null>(null);

export function useToast(): ApiToast {
  const api = useContext(ContextoToast);
  if (!api) throw new Error("useToast precisa estar dentro de <ToastProvider>.");
  return api;
}
