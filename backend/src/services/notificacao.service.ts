// E2: e-mails disparados pelas ações da vistoria. Roda depois do commit, em segundo plano:
// falha de e-mail nunca desfaz nem atrasa a ação (só vai para o log).
import db from '../config/db';
import { templates, type DadosVistoriaEmail } from '../emails/templates';
import { STATUS, type AcaoEvento } from '../domain/vistoriaStatus';
import { emSegundoPlano, enviar, urlDoApp } from './email.service';

interface Contexto {
  idvistoria: number;
  status: string;
  dataagendada: Date | null;
  unidade: string;
  cliente: { id: number; nome: string; email: string } | null;
  vistoriador: { id: number; nome: string; email: string } | null;
}

async function carregar(idvistoria: number): Promise<Contexto | null> {
  const [r] = await db`
    SELECT v.idvistoria, v.status, v.dataagendada,
           concat_ws(' · ', e.nome, 'Bloco ' || NULLIF(i.bloco, ''), 'Nº ' || NULLIF(i.numero, '')) AS unidade,
           c.idcliente, c.nome AS nomecliente, uc.email AS emailcliente,
           f.id AS idvist, f.nome AS nomevist, uf.email AS emailvist
    FROM vistoria v
    JOIN imovel i ON i.idimovel = v.idimovel
    LEFT JOIN empreendimento e ON e.idempreendimento = i.idempreendimento
    LEFT JOIN cliente c ON c.idcliente = v.idcliente
    LEFT JOIN usuario uc ON uc.id = c.idcliente AND uc.ativo
    LEFT JOIN funcionario f ON f.id = v.idvistoriador
    LEFT JOIN usuario uf ON uf.id = f.id AND uf.ativo
    WHERE v.idvistoria = ${idvistoria}
  `;
  if (!r) return null;
  return {
    idvistoria: r.idvistoria,
    status: r.status,
    dataagendada: r.dataagendada,
    unidade: r.unidade || `Vistoria #${r.idvistoria}`,
    cliente: r.emailcliente ? { id: r.idcliente, nome: r.nomecliente, email: r.emailcliente } : null,
    vistoriador: r.emailvist ? { id: r.idvist, nome: r.nomevist, email: r.emailvist } : null,
  };
}

const dados = (c: Contexto, nome: string): DadosVistoriaEmail => ({
  idvistoria: c.idvistoria,
  unidade: c.unidade,
  dataagendada: c.dataagendada,
  nome,
});

// Telas de cada papel (mesmos caminhos de frontend/src/rotas.js). U7: o detalhe é um só para os três
// papéis; os endereços antigos continuam redirecionando no front (e-mails já enviados).
const detalhe = (id: number) => urlDoApp(`/vistorias/${id}`);
const url = {
  cliente: detalhe,
  // U7: o e-mail leva direto à vistoria, onde o cliente agenda ou valida (sem procurar numa lista)
  agendar: detalhe,
  validar: detalhe,
  vistoriador: detalhe,
  admin: detalhe,
};

async function admins(): Promise<{ nome: string; email: string }[]> {
  return db<{ nome: string; email: string }[]>`
    SELECT f.nome, u.email FROM usuario u JOIN funcionario f ON f.id = u.id
    WHERE u.papel = 'admin' AND u.ativo`;
}

/** Monta e envia os e-mails de uma ação. `atorId`: quem agiu não recebe aviso da própria ação. */
async function notificar(acao: AcaoEvento, idvistoria: number, motivo: string | null, atorId: number | null) {
  const c = await carregar(idvistoria);
  if (!c) return;
  const { cliente: cli, vistoriador: vist } = c;
  const outro = (p: { id: number } | null) => p && p.id !== atorId;

  switch (acao) {
    case 'criar':
      if (cli) enviar(templates.vistoriaCriada(cli.email, dados(c, cli.nome), url.agendar(c.idvistoria)));
      break;
    case 'agendar':
    case 'reagendar': {
      // agendar: o cliente recebe a confirmação; reagendar: só quem não fez a mudança é avisado
      const reag = acao === 'reagendar';
      const avisa = (p: { id: number } | null) => (reag ? outro(p) : Boolean(p));
      if (avisa(cli)) enviar(templates.vistoriaAgendada(cli!.email, dados(c, cli!.nome), url.cliente(c.idvistoria), reag, motivo));
      if (avisa(vist)) enviar(templates.vistoriaAgendada(vist!.email, dados(c, vist!.nome), url.vistoriador(c.idvistoria), reag, motivo));
      break;
    }
    case 'atribuir':
      if (vist) enviar(templates.vistoriaAtribuida(vist.email, dados(c, vist.nome), url.vistoriador(c.idvistoria)));
      break;
    case 'gerarRelatorio':
      if (cli) enviar(templates.relatorioPronto(cli.email, dados(c, cli.nome), url.validar(c.idvistoria)));
      break;
    case 'validar':
      if (vist) enviar(templates.relatorioValidado(vist.email, dados(c, vist.nome), url.vistoriador(c.idvistoria)));
      break;
    case 'rejeitar':
      if (c.status === STATUS.emAnaliseAdmin) {
        for (const a of await admins()) enviar(templates.analiseAdmin(a.email, dados(c, a.nome), url.admin(c.idvistoria), motivo));
      } else if (vist) {
        enviar(templates.correcaoPedida(vist.email, dados(c, vist.nome), url.vistoriador(c.idvistoria), motivo, false));
      }
      break;
    case 'pedirRevisao':
      if (vist) enviar(templates.correcaoPedida(vist.email, dados(c, vist.nome), url.vistoriador(c.idvistoria), motivo, true));
      break;
    case 'cancelar':
      if (cli) enviar(templates.vistoriaCancelada(cli.email, dados(c, cli.nome), url.cliente(c.idvistoria), motivo));
      if (vist) enviar(templates.vistoriaCancelada(vist.email, dados(c, vist.nome), url.vistoriador(c.idvistoria), motivo));
      break;
    case 'finalizar':
    case 'encerrar':
      if (cli) enviar(templates.vistoriaConcluida(cli.email, dados(c, cli.nome), url.cliente(c.idvistoria)));
      break;
    default:
      break; // iniciar, regerarRelatorio...: sem e-mail
  }
}

/** Agenda os e-mails da ação (chamar depois do commit). */
export function aposAcao(acao: AcaoEvento, idvistoria: number, motivo: string | null = null, atorId: number | null = null): void {
  emSegundoPlano(`notificação "${acao}" da vistoria ${idvistoria}`, () => notificar(acao, idvistoria, motivo, atorId));
}

/**
 * E2: lembrete das vistorias agendadas para as próximas 24 h (uma vez por agendamento).
 * A marca é gravada antes do envio (UPDATE ... RETURNING), então duas instâncias não mandam em dobro.
 */
export async function enviarLembretes(): Promise<number> {
  const marcadas = await db<{ idvistoria: number }[]>`
    UPDATE vistoria SET lembrete_enviado_em = now()
    WHERE status = ${STATUS.agendada} AND lembrete_enviado_em IS NULL
      AND dataagendada > now() AND dataagendada <= now() + interval '24 hours'
    RETURNING idvistoria
  `;
  for (const { idvistoria } of marcadas) {
    const c = await carregar(idvistoria);
    if (!c) continue;
    if (c.cliente) enviar(templates.lembrete(c.cliente.email, dados(c, c.cliente.nome), url.cliente(idvistoria)));
    if (c.vistoriador) enviar(templates.lembrete(c.vistoriador.email, dados(c, c.vistoriador.nome), url.vistoriador(idvistoria)));
  }
  return marcadas.length;
}
