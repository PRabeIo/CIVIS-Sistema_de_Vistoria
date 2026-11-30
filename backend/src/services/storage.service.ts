// S2: armazenamento PRIVADO de arquivos (relatórios em PDF e fotos da vistoria).
//
// Os arquivos ficam em disco, na pasta STORAGE_DIR (padrão: backend/storage/). Nada aqui é servido
// publicamente: quem entrega o arquivo é a API, depois de conferir o acesso. Em produção (VPS),
// a pasta é um volume do Docker e entra no backup junto com o banco.
import fs from 'fs';
import path from 'path';

const PADRAO = path.join(__dirname, '..', '..', 'storage');

/** Pasta do storage. Lida a cada chamada para os testes poderem trocar. */
export function diretorioStorage(): string {
  const dir = process.env.STORAGE_DIR?.trim();
  return dir ? path.resolve(dir) : PADRAO;
}

/** Chaves são geradas pelo backend (UUID); mesmo assim, nada de "..", barras invertidas ou caminho absoluto. */
function validarChave(chave: string): string {
  if (!/^[\w-]+(\/[\w.-]+)*$/.test(chave) || chave.includes('..')) {
    throw new Error(`Chave de storage inválida: ${chave}`);
  }
  return chave;
}

function caminhoDe(chave: string): string {
  return path.join(diretorioStorage(), validarChave(chave));
}

export async function salvar(chave: string, conteudo: Buffer, _contentType?: string): Promise<void> {
  const destino = caminhoDe(chave);
  try {
    await fs.promises.mkdir(path.dirname(destino), { recursive: true });
    await fs.promises.writeFile(destino, conteudo, { flag: 'wx' }); // nunca sobrescreve
  } catch (err) {
    // não inclui o caminho no erro; o handler central loga e responde 500 genérico
    throw new Error(`Falha ao gravar arquivo no storage (${(err as NodeJS.ErrnoException).code ?? 'erro'}).`);
  }
}

/** D3: lê o arquivo (fotos da vistoria, para regerar o PDF). `null` se não existe. */
export async function ler(chave: string): Promise<Buffer | null> {
  const caminho = caminhoDe(chave);
  return fs.existsSync(caminho) ? fs.promises.readFile(caminho) : null;
}

/** U9: apaga o arquivo (foto descartada na coleta). Arquivo que já não existe não é erro. */
export async function remover(chave: string): Promise<void> {
  await fs.promises.rm(caminhoDe(chave), { force: true });
}

/** Caminho do arquivo para a API enviar (`res.sendFile`); `null` se não existe. */
export async function acesso(chave: string): Promise<string | null> {
  const caminho = caminhoDe(chave);
  return fs.existsSync(caminho) ? caminho : null;
}
