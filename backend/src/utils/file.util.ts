import fs from 'fs';
import { logger } from '../config/logger';

/** Apaga um arquivo local sem estourar erro (falha de limpeza só vai para o log). */
export function safeUnlink(filePath: string | null | undefined): void {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    logger.warn({ err, arquivo: filePath }, 'falha ao remover arquivo');
  }
}
