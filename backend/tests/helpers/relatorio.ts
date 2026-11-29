// R2: o relatório é gerado em segundo plano. Os testes esperam o job da vistoria sair da fila.
import sql from '../../src/config/db.js';

/** Espera o job mais recente da vistoria terminar e devolve o status final ('concluido' ou 'erro'). */
export async function aguardarGeracao(idvistoria: number, limiteMs = 20_000): Promise<string | undefined> {
  const inicio = Date.now();
  for (;;) {
    const [j] = await sql`
      SELECT status, erro FROM relatorio_job WHERE idvistoria = ${idvistoria} ORDER BY id DESC LIMIT 1`;
    if (!j || (j.status !== 'pendente' && j.status !== 'processando')) return j?.status;
    if (Date.now() - inicio > limiteMs) throw new Error(`geração do relatório da vistoria ${idvistoria} não terminou`);
    await new Promise((r) => setTimeout(r, 50));
  }
}
