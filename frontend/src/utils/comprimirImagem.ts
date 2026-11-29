// U9: foto tirada no celular costuma ter 3–8 MB. Antes de enviar, reduz para no máximo 1600 px no
// maior lado e regrava em JPEG (qualidade 0,8): fica com ~200–500 KB, sobe rápido no 4G e o PDF
// continua legível. Se o navegador não conseguir (formato estranho, sem canvas), envia o original.

export const LADO_MAXIMO = 1600;
const QUALIDADE = 0.8;

/** Tamanho final mantendo a proporção. */
export function dimensoes(largura: number, altura: number, max = LADO_MAXIMO): { largura: number; altura: number } {
  const escala = Math.min(1, max / Math.max(largura, altura));
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) };
}

export async function comprimirImagem(arquivo: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(arquivo);
    const { largura, altura } = dimensoes(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) return arquivo;
    ctx.drawImage(bitmap, 0, 0, largura, altura);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", QUALIDADE));
    // se não ficou menor (ex.: PNG pequeno), manda o original
    if (!blob || blob.size >= arquivo.size) return arquivo;
    const nome = arquivo.name.replace(/\.\w+$/, "") || "foto";
    return new File([blob], `${nome}.jpg`, { type: "image/jpeg" });
  } catch {
    return arquivo;
  }
}
