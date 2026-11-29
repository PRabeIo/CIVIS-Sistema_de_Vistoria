// U5: máscaras num só lugar (antes cada tela tinha a sua cópia de somenteDigitos/formatarCPF/...).
// `mascarar*` serve para digitação (vai formando a máscara); `formatar*` serve para exibição
// (só formata se o valor estiver completo; senão devolve como veio — ex.: CPF mascarado pela LGPD "***.982.247-**").
// O backend aceita com ou sem máscara e guarda só os dígitos (S9).

export const digitos = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

export function mascararCpf(v: unknown): string {
  return digitos(v)
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
}

export function mascararTelefone(v: unknown): string {
  const d = digitos(v).slice(0, 11);
  if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  return d.replace(/^(\d{2})(\d{5})(\d)/, "($1) $2-$3");
}

export function mascararCep(v: unknown): string {
  return digitos(v)
    .slice(0, 8)
    .replace(/^(\d{5})(\d)/, "$1-$2");
}

const completo = (v: unknown, tamanhos: number[], mascara: (v: unknown) => string): string => {
  const original = String(v ?? "").trim();
  return tamanhos.includes(digitos(original).length) && !original.includes("*") ? mascara(original) : original;
};

export const formatarCpf = (v: unknown): string => completo(v, [11], mascararCpf);
export const formatarTelefone = (v: unknown): string => {
  // aceita com DDI 55 (ex.: 5511999999999)
  const d = digitos(v);
  const semDdi = d.length > 11 && d.startsWith("55") ? d.slice(2) : String(v ?? "").trim();
  return completo(semDdi, [10, 11], mascararTelefone);
};
export const formatarCep = (v: unknown): string => completo(v, [8], mascararCep);
