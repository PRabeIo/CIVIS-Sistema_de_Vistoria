// T2: o front repete algumas listas do domínio (não há pacote compartilhado; ver notas do U5).
// Este teste lê os arquivos do front e falha se divergirem do backend — o CI pega a mudança feita
// só de um lado.
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { STATUS_VISTORIA, TIPOS_VISTORIA } from '../src/domain/vistoriaStatus';
import { COMODOS_RELATORIO, ESTADOS_ITEM } from '../src/validacao/schemas';

const FRONT = path.join(__dirname, '..', '..', 'frontend', 'src');
const ler = (arquivo: string) => fs.readFileSync(path.join(FRONT, arquivo), 'utf8');
/** Todas as strings entre aspas duplas de um trecho. */
const strings = (trecho: string) => [...trecho.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

describe('T2: front e back usam os mesmos nomes', () => {
  it('status da vistoria', () => {
    const codigo = ler('ui/statusVistoria.ts');
    const bloco = codigo.slice(codigo.indexOf('export const STATUS = {'), codigo.indexOf('} as const'));
    expect(strings(bloco).sort()).toEqual([...STATUS_VISTORIA].sort());
  });

  it('tipos de vistoria', () => {
    const valores = [...ler('utils/tipoVistoria.ts').matchAll(/valor: "(\w+)"/g)].map((m) => m[1]);
    expect(valores.sort()).toEqual([...TIPOS_VISTORIA].sort());
  });

  it('cômodos e estados da coleta em campo', () => {
    const codigo = ler('pages/HomeVistoriador/Coleta/ColetaVistoria.tsx');
    const comodos = [...codigo.matchAll(/\{ chave: "(\w+)", rotulo: "[^"]+" \}/g)].map((m) => m[1]);
    expect(comodos.filter((c) => (COMODOS_RELATORIO as readonly string[]).includes(c)).sort()).toEqual([...COMODOS_RELATORIO].sort());
    const estados = codigo.slice(codigo.indexOf('const ESTADOS = ['), codigo.indexOf('];', codigo.indexOf('const ESTADOS = [')));
    expect(strings(estados)).toEqual([...ESTADOS_ITEM]);
  });
});
