// U5: liga os erros por campo que a API devolve ({ erro: { campos } }) ao react-hook-form.
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ErroApi } from "../services/api";

/**
 * Põe cada erro da API no seu campo. Devolve true se algum campo do formulário recebeu erro
 * (aí a tela não precisa de toast); false para erros gerais (rede, 409 sem campo, 500...).
 */
export function aplicarErrosDaApi<T extends FieldValues>(erro: unknown, setError: UseFormSetError<T>, campos: readonly string[]): boolean {
  if (!(erro instanceof ErroApi)) return false;
  let aplicou = false;
  for (const [campo, mensagem] of Object.entries(erro.campos)) {
    if (campos.includes(campo)) {
      setError(campo as Path<T>, { type: "server", message: mensagem });
      aplicou = true;
    }
  }
  return aplicou;
}

/**
 * Aplica uma máscara enquanto a pessoa digita, mantendo o resto do `register` do react-hook-form.
 * Uso: <Input {...comMascara(register("cpf"), mascararCpf)} />
 */
export function comMascara<R extends { onChange: (e: { target: unknown; type?: unknown }) => unknown }>(
  registro: R,
  mascara: (v: string) => string,
): R {
  return {
    ...registro,
    onChange: (e: { target: { value: string } }) => {
      e.target.value = mascara(e.target.value);
      return registro.onChange(e);
    },
  };
}
