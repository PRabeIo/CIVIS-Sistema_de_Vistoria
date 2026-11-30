/*
 * O1: seed de DESENVOLVIMENTO (dados fictícios). Roda o seed mínimo (o mesmo dos testes) e acrescenta
 * 3 empreendimentos, mais clientes e vistoriadores e uma vistoria em cada status, com histórico.
 * As vistorias que já passaram do relatório ganham dados do formulário e um job "regerar": o worker
 * da API (npm run dev) gera os PDFs nos primeiros segundos.
 *
 * Senha de todos os usuários: SEED_PASSWORD (padrão: a do seed mínimo). Só para ambiente local.
 * Uso: npm run seed:dev   (ou npm run db:reset, que recria o banco e roda este seed)
 */
import '../src/config/dotenv';
import bcrypt from 'bcrypt';
import type postgres from 'postgres';
import { STATUS, type StatusVistoria } from '../src/domain/vistoriaStatus';
import { TERMOS_VERSAO } from '../src/domain/lgpd';
import { SENHA_PADRAO, seed, USUARIOS_SEED } from './seed';

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
type Sql = postgres.Sql<{}>;

const EMPREENDIMENTOS = [
  { nome: 'Residencial Jardim das Flores', construtora: 'Construtora Horizonte', cidade: 'Fortaleza', estado: 'CE', cep: '60000000', rua: 'Av. Beira Mar, 1200' },
  { nome: 'Edifício Mirante do Vale', construtora: 'Construtora Horizonte', cidade: 'São Paulo', estado: 'SP', cep: '01310000', rua: 'Rua Augusta, 500' },
  { nome: 'Condomínio Parque Verde', construtora: 'Alfa Engenharia', cidade: 'Recife', estado: 'PE', cep: '50000000', rua: 'Rua da Aurora, 80' },
];

// CPFs fictícios válidos (dígito verificador correto), só para dev
const CLIENTES = [
  { nome: 'Ana Souza', email: 'ana@civis.test', cpf: '52998224725' },
  { nome: 'Bruno Lima', email: 'bruno@civis.test', cpf: '15350946056' },
  { nome: 'Carla Mendes', email: 'carla@civis.test', cpf: '04700238054' },
  { nome: 'Diego Rocha', email: 'diego@civis.test', cpf: '39053344705' },
];
const VISTORIADORES = [
  { nome: 'Eduardo Pires', email: 'eduardo@civis.test', cpf: '28625587887' },
  { nome: 'Fernanda Alves', email: 'fernanda@civis.test', cpf: '86288366757' },
];

const horas = (h: number) => new Date(Date.now() + h * 3600 * 1000);

/** Uma vistoria por status, com datas e histórico coerentes. */
const CENARIOS: { status: StatusVistoria; tipo?: string; agendada?: number; inicio?: number; revisoes?: number; comVistoriador: boolean }[] = [
  { status: STATUS.aguardandoAgendamento, comVistoriador: false },
  { status: STATUS.agendada, agendada: 20, comVistoriador: false }, // no pool, lembrete nas próximas 24 h
  { status: STATUS.agendada, agendada: 72, comVistoriador: true },
  { status: STATUS.emAndamento, agendada: -2, inicio: -1, comVistoriador: true },
  { status: STATUS.aguardandoValidacao, agendada: -48, inicio: -47, comVistoriador: true },
  { status: STATUS.emRevisao, agendada: -96, inicio: -95, revisoes: 1, comVistoriador: true },
  { status: STATUS.emAnaliseAdmin, agendada: -200, inicio: -199, revisoes: 3, comVistoriador: true },
  { status: STATUS.validada, agendada: -120, inicio: -119, comVistoriador: true },
  { status: STATUS.finalizada, agendada: -400, inicio: -399, comVistoriador: true },
  { status: STATUS.finalizada, tipo: 'periodica', agendada: -30, inicio: -29, comVistoriador: true },
  { status: STATUS.cancelada, comVistoriador: false },
];

/** Status em que o relatório já existe: ganham dados do formulário e um job para gerar o PDF. */
const COM_RELATORIO: StatusVistoria[] = [STATUS.aguardandoValidacao, STATUS.emAnaliseAdmin, STATUS.validada, STATUS.finalizada];

export async function seedDev(sql: Sql, { senha = process.env.SEED_PASSWORD || SENHA_PADRAO, log = console.log } = {}) {
  await seed(sql, { senha, log });
  const hash = await bcrypt.hash(senha, Number(process.env.BCRYPT_SALT_ROUNDS) || 10);

  await sql.begin(async (trx) => {
    const tx = trx as unknown as Sql;
    const [{ id: idAdmin }] = await tx<{ id: number }[]>`SELECT id FROM usuario WHERE email = ${USUARIOS_SEED.admin.email}`;

    const clientes: number[] = [];
    for (const c of CLIENTES) {
      const [{ id }] = await tx<{ id: number }[]>`
        INSERT INTO usuario (email, senha_hash, papel) VALUES (${c.email}, ${hash}, 'cliente') RETURNING id`;
      await tx`INSERT INTO cliente (idcliente, nome, cpf, telefone, termos_aceitos_em, termos_versao)
               VALUES (${id}, ${c.nome}, ${c.cpf}, '85999990000', now(), ${TERMOS_VERSAO})`;
      clientes.push(id);
    }
    const vistoriadores: number[] = [];
    for (const v of VISTORIADORES) {
      const [{ id }] = await tx<{ id: number }[]>`
        INSERT INTO usuario (email, senha_hash, papel) VALUES (${v.email}, ${hash}, 'vistoriador') RETURNING id`;
      await tx`INSERT INTO funcionario (id, nome, cpf, telefone) VALUES (${id}, ${v.nome}, ${v.cpf}, '85988880000')`;
      vistoriadores.push(id);
    }
    const empreendimentos: number[] = [];
    for (const e of EMPREENDIMENTOS) {
      const [{ idempreendimento }] = await tx<{ idempreendimento: number }[]>`
        INSERT INTO empreendimento (nome, construtora, cidade, estado, cep, rua)
        VALUES (${e.nome}, ${e.construtora}, ${e.cidade}, ${e.estado}, ${e.cep}, ${e.rua}) RETURNING idempreendimento`;
      empreendimentos.push(idempreendimento);
    }

    let n = 0;
    for (const c of CENARIOS) {
      const idcliente = clientes[n % clientes.length];
      const idvistoriador = c.comVistoriador ? vistoriadores[n % vistoriadores.length] : null;
      const [{ idimovel }] = await tx<{ idimovel: number }[]>`
        INSERT INTO imovel (descricao, bloco, numero, idcliente, idempreendimento)
        VALUES (${n % 2 ? 'Apartamento 3 quartos' : 'Apartamento 2 quartos'}, ${String.fromCharCode(65 + (n % 3))},
                ${String(101 + n)}, ${idcliente}, ${empreendimentos[n % empreendimentos.length]})
        RETURNING idimovel`;
      const [{ idvistoria }] = await tx<{ idvistoria: number }[]>`
        INSERT INTO vistoria (idcliente, idimovel, idvistoriador, status, tipo, dataagendada, datahorainicio, datahorafim, revisoes)
        VALUES (${idcliente}, ${idimovel}, ${idvistoriador}, ${c.status}, ${c.tipo ?? 'entrega'},
                ${c.agendada === undefined ? null : horas(c.agendada)},
                ${c.inicio === undefined ? null : horas(c.inicio)},
                ${c.status === STATUS.finalizada ? horas((c.inicio ?? 0) + 24) : null},
                ${c.revisoes ?? 0})
        RETURNING idvistoria`;
      await tx`INSERT INTO vistoria_evento (idvistoria, acao, status_para, usuario_id, papel)
               VALUES (${idvistoria}, 'criar', ${STATUS.aguardandoAgendamento}, ${idAdmin}, 'admin')`;
      if (c.status !== STATUS.aguardandoAgendamento) {
        await tx`INSERT INTO vistoria_evento (idvistoria, acao, status_de, status_para, motivo)
                 VALUES (${idvistoria}, 'importar', ${STATUS.aguardandoAgendamento}, ${c.status}, 'Dados de demonstração (seed:dev).')`;
      }
      if (COM_RELATORIO.includes(c.status)) {
        for (const [comodo, qtd, estados] of [
          ['sala', 1, { Estrutura: 'Bom', Pintura: 'Razoável', Piso: 'Bom' }],
          ['quartos', 2, { Estrutura: 'Bom', Pintura: 'Ruim', InstalacaoEletrica: 'Bom' }],
          ['banheiros', 1, { InstalacaoHidraulica: 'Razoável', Piso: 'Bom' }],
        ] as const) {
          await tx`INSERT INTO vistoria_comodo (idvistoria, comodo, quantidade, estados, observacoes)
                   VALUES (${idvistoria}, ${comodo}, ${qtd}, ${tx.json(estados)}, ${comodo === 'quartos' ? 'Pintura descascando no quarto 2.' : null})`;
        }
        await tx`UPDATE vistoria SET condicoesclimaticas = 'Ensolarado', observacoes = 'Visita sem intercorrências.'
                 WHERE idvistoria = ${idvistoria}`;
        await tx`INSERT INTO relatorio_job (idvistoria, tipo, ator_id, ator_papel) VALUES (${idvistoria}, 'regerar', ${idAdmin}, 'admin')`;
      }
      n++;
    }
  });

  log(`seed:dev aplicado (${CLIENTES.length} clientes, ${VISTORIADORES.length} vistoriadores, ${EMPREENDIMENTOS.length} empreendimentos, ${CENARIOS.length} vistorias em todos os status)`);
  log('os PDFs das vistorias com relatório são gerados pelo worker da API (npm run dev) nos primeiros segundos');
}

if (require.main === module) {
  if (process.env.NODE_ENV === 'production') {
    console.error('seed:dev não pode rodar com NODE_ENV=production');
    process.exit(1);
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sql: Sql = require('../src/config/db');
  seedDev(sql)
    .then(() => sql.end())
    .catch(async (err: Error) => {
      console.error('Falha no seed:dev:', err.message);
      await sql.end();
      process.exit(1);
    });
}
