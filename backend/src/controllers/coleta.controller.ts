// U9: coleta em campo (rascunho no servidor, fotos uma a uma, envio para gerar o relatório).
import type { Request, Response } from 'express';
import { AppError } from '../domain/erros';
import * as coletaService from '../services/coleta.service';
import * as relatorioService from '../services/relatorio.service';
import * as storage from '../services/storage.service';
import * as vistoriaService from '../services/vistoria.service';
import { paramsId, validar } from '../validacao/comum';
import * as schemas from '../validacao/schemas';
import { ou404, usuarioDe } from './_http';

const idDe = (req: Request) => validar(paramsId('idvistoria', 'ID da vistoria'), req.params).idvistoria;
const ator = (req: Request) => ({ sub: usuarioDe(req).sub, papel: usuarioDe(req).papel });

/** GET /vistorias/:id/coleta */
export async function carregar(req: Request, res: Response) {
  return res.status(200).json(await coletaService.carregar(idDe(req), ator(req)));
}

/** PUT /vistorias/:id/coleta — salvamento automático */
export async function salvar(req: Request, res: Response) {
  const dados = validar(schemas.coletaRascunho, req.body);
  return res.status(200).json(await coletaService.salvarRascunho(idDe(req), ator(req), dados));
}

/** POST /vistorias/:id/fotos (multipart: foto + comodo) */
export async function adicionarFoto(req: Request, res: Response) {
  const { comodo } = validar(schemas.fotoColeta, req.body);
  if (!req.file) throw new AppError(400, 'ARQUIVO_AUSENTE', 'Envie a foto.');
  return res.status(201).json(await coletaService.adicionarFoto(idDe(req), ator(req), comodo, req.file));
}

/** DELETE /vistorias/:id/fotos/:idfoto */
export async function removerFoto(req: Request, res: Response) {
  const { idvistoria, idfoto } = validar(schemas.paramsFoto, req.params);
  return res.status(200).json(await coletaService.removerFoto(idvistoria, ator(req), idfoto));
}

/** GET /vistorias/:id/fotos/:idfoto — quem pode ver a vistoria pode ver as fotos dela. */
export async function verFoto(req: Request, res: Response) {
  const { idvistoria, idfoto } = validar(schemas.paramsFoto, req.params);
  ou404(await vistoriaService.buscarPorIdComAcesso(idvistoria, usuarioDe(req)), 'Vistoria não encontrada ou sem permissão.');
  const foto = ou404(await coletaService.chaveDaFoto(idvistoria, idfoto), 'Foto não encontrada.');
  const acesso = ou404(await storage.acesso(foto.chave), 'Arquivo da foto não encontrado.');
  res.setHeader('Cache-Control', 'private, max-age=300');
  if (acesso.tipo === 'url') return res.redirect(302, acesso.url);
  res.setHeader('Content-Type', foto.tipo);
  return res.sendFile(acesso.caminho);
}

/** POST /vistorias/:id/coleta/enviar — gera o relatório com o que já está salvo. */
export async function enviar(req: Request, res: Response) {
  return res.status(202).json(await relatorioService.gerarDaColeta(idDe(req), ator(req)));
}
