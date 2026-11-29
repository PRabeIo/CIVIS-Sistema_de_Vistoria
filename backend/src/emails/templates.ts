// E1: templates dos e-mails (HTML simples + versão em texto). Todo valor vindo do banco é escapado.
import type { Mensagem } from '../services/email.service';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

interface Conteudo {
  assunto: string;
  titulo: string;
  /** Parágrafos em texto puro (escapados aqui). */
  paragrafos: string[];
  botao?: { texto: string; url: string };
  /** Linha final em cinza (ex.: "Se não foi você, ignore este e-mail."). */
  rodape?: string;
}

/** Monta HTML e texto a partir do mesmo conteúdo. */
export function montar(para: string, c: Conteudo): Mensagem {
  const ps = c.paragrafos.map((p) => `<p style="margin:0 0 12px">${esc(p)}</p>`).join('');
  const botao = c.botao
    ? `<p style="margin:20px 0"><a href="${esc(c.botao.url)}" style="background:#1e5aa8;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${esc(c.botao.texto)}</a></p>`
    : '';
  const rodape = c.rodape ? `<p style="margin:16px 0 0;color:#6b7280;font-size:13px">${esc(c.rodape)}</p>` : '';
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827">
<div style="max-width:560px;margin:24px auto;background:#fff;border-radius:8px;padding:24px">
<div style="font-weight:bold;color:#1e5aa8;font-size:18px;margin-bottom:16px">CIVIS</div>
<h1 style="font-size:20px;margin:0 0 16px">${esc(c.titulo)}</h1>${ps}${botao}${rodape}
</div></body></html>`;
  const texto = [c.titulo, '', ...c.paragrafos, ...(c.botao ? ['', `${c.botao.texto}: ${c.botao.url}`] : []), ...(c.rodape ? ['', c.rodape] : [])].join('\n');
  return { para, assunto: c.assunto, html, texto };
}

const formatarData = (d: Date | string | null | undefined): string =>
  d
    ? new Date(d).toLocaleString('pt-BR', {
        timeZone: process.env.APP_TIMEZONE || 'America/Sao_Paulo',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : 'a definir';

export interface DadosVistoriaEmail {
  idvistoria: number;
  unidade: string; // "Residencial X · Bloco A · Nº 101"
  dataagendada?: Date | string | null;
  nome: string; // destinatário
}

export const templates = {
  redefinicaoSenha: (para: string, nome: string, url: string) =>
    montar(para, {
      assunto: 'Redefinição de senha – CIVIS',
      titulo: 'Redefinir sua senha',
      paragrafos: [`Olá, ${nome}.`, 'Recebemos um pedido para redefinir a senha da sua conta. O link vale por 1 hora e só pode ser usado uma vez.'],
      botao: { texto: 'Criar nova senha', url },
      rodape: 'Se não foi você, ignore este e-mail: sua senha continua a mesma.',
    }),

  vistoriaCriada: (para: string, v: DadosVistoriaEmail, url: string) =>
    montar(para, {
      assunto: 'Sua vistoria está pronta para agendar',
      titulo: 'Agende sua vistoria',
      paragrafos: [`Olá, ${v.nome}.`, `Uma vistoria foi aberta para o imóvel ${v.unidade}. Escolha a data e o horário da visita.`],
      botao: { texto: 'Agendar vistoria', url },
    }),

  vistoriaAgendada: (para: string, v: DadosVistoriaEmail, url: string, reagendada = false, motivo?: string | null) =>
    montar(para, {
      assunto: reagendada ? 'Vistoria reagendada' : 'Vistoria agendada',
      titulo: reagendada ? 'A vistoria mudou de data' : 'Vistoria agendada',
      paragrafos: [
        `Olá, ${v.nome}.`,
        `A vistoria do imóvel ${v.unidade} está marcada para ${formatarData(v.dataagendada)}.`,
        ...(motivo ? [`Motivo: ${motivo}`] : []),
      ],
      botao: { texto: 'Ver vistoria', url },
    }),

  vistoriaAtribuida: (para: string, v: DadosVistoriaEmail, url: string) =>
    montar(para, {
      assunto: 'Nova vistoria atribuída a você',
      titulo: 'Vistoria atribuída',
      paragrafos: [`Olá, ${v.nome}.`, `O administrador atribuiu a você a vistoria do imóvel ${v.unidade} (data: ${formatarData(v.dataagendada)}).`],
      botao: { texto: 'Ver vistoria', url },
    }),

  relatorioPronto: (para: string, v: DadosVistoriaEmail, url: string) =>
    montar(para, {
      assunto: 'O relatório da sua vistoria está pronto',
      titulo: 'Relatório pronto para validação',
      paragrafos: [`Olá, ${v.nome}.`, `O relatório da vistoria do imóvel ${v.unidade} está disponível. Confira e valide (ou peça correções).`],
      botao: { texto: 'Validar relatório', url },
    }),

  relatorioValidado: (para: string, v: DadosVistoriaEmail, url: string) =>
    montar(para, {
      assunto: 'Relatório validado pelo cliente',
      titulo: 'Relatório validado',
      paragrafos: [`Olá, ${v.nome}.`, `O cliente validou o relatório da vistoria do imóvel ${v.unidade}. Você já pode finalizá-la.`],
      botao: { texto: 'Finalizar vistoria', url },
    }),

  correcaoPedida: (para: string, v: DadosVistoriaEmail, url: string, motivo: string | null, peloAdmin: boolean) =>
    montar(para, {
      assunto: 'Correção pedida no relatório',
      titulo: peloAdmin ? 'O administrador pediu uma nova revisão' : 'O cliente pediu correções',
      paragrafos: [`Olá, ${v.nome}.`, `O relatório da vistoria do imóvel ${v.unidade} precisa de correção.`, ...(motivo ? [`Motivo: ${motivo}`] : [])],
      botao: { texto: 'Corrigir relatório', url },
    }),

  analiseAdmin: (para: string, v: DadosVistoriaEmail, url: string, motivo: string | null) =>
    montar(para, {
      assunto: 'Vistoria aguardando sua análise',
      titulo: 'Revisões esgotadas',
      paragrafos: [
        `Olá, ${v.nome}.`,
        `O cliente rejeitou de novo o relatório da vistoria do imóvel ${v.unidade} e o limite de revisões acabou. Decida entre nova revisão, encerrar ou cancelar.`,
        ...(motivo ? [`Último motivo: ${motivo}`] : []),
      ],
      botao: { texto: 'Analisar vistoria', url },
    }),

  vistoriaCancelada: (para: string, v: DadosVistoriaEmail, url: string, motivo: string | null) =>
    montar(para, {
      assunto: 'Vistoria cancelada',
      titulo: 'Vistoria cancelada',
      paragrafos: [`Olá, ${v.nome}.`, `A vistoria do imóvel ${v.unidade} foi cancelada.`, ...(motivo ? [`Motivo: ${motivo}`] : [])],
      botao: { texto: 'Ver vistoria', url },
    }),

  vistoriaConcluida: (para: string, v: DadosVistoriaEmail, url: string) =>
    montar(para, {
      assunto: 'Vistoria concluída',
      titulo: 'Vistoria concluída',
      paragrafos: [`Olá, ${v.nome}.`, `A vistoria do imóvel ${v.unidade} foi concluída. O relatório final continua disponível no sistema.`],
      botao: { texto: 'Ver vistoria', url },
    }),

  lembrete: (para: string, v: DadosVistoriaEmail, url: string) =>
    montar(para, {
      assunto: 'Lembrete: vistoria amanhã',
      titulo: 'Sua vistoria é amanhã',
      paragrafos: [`Olá, ${v.nome}.`, `Lembrete: a vistoria do imóvel ${v.unidade} está marcada para ${formatarData(v.dataagendada)}.`],
      botao: { texto: 'Ver vistoria', url },
    }),
};
