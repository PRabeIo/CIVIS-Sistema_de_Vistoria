// O1: o seed de desenvolvimento cria um ambiente completo (todos os status) e os PDFs saem pela fila.
import { afterAll, describe, expect, it } from 'vitest';
import sql from '../src/config/db.js';
import { STATUS_VISTORIA } from '../src/domain/vistoriaStatus';
import { processarFila } from '../src/services/relatorio.service';
import { seedDev } from '../scripts/seed-dev';

afterAll(async () => {
  await sql.end();
});

describe('O1: seed de desenvolvimento', () => {
  it('cria vistorias em todos os status, com histórico, e o worker gera os relatórios', async () => {
    await seedDev(sql, { log: () => {} });

    const status = (await sql`SELECT DISTINCT status FROM vistoria`).map((r) => r.status);
    expect(status.sort()).toEqual([...STATUS_VISTORIA].sort());
    const [{ n: semEvento }] = await sql`
      SELECT count(*)::int AS n FROM vistoria v WHERE NOT EXISTS (SELECT 1 FROM vistoria_evento e WHERE e.idvistoria = v.idvistoria)`;
    expect(semEvento).toBe(0);

    await processarFila();
    const jobs = await sql`SELECT status FROM relatorio_job`;
    expect(jobs.length).toBeGreaterThan(0);
    expect(jobs.every((j) => j.status === 'concluido')).toBe(true);
    const [{ n: semPdf }] = await sql`
      SELECT count(*)::int AS n FROM vistoria
      WHERE status IN ('Aguardando Validação', 'Vistoria Validada', 'Vistoria Finalizada', 'Em Análise do Admin')
        AND relatorio_arquivo IS NULL`;
    expect(semPdf).toBe(0);
  });
});
