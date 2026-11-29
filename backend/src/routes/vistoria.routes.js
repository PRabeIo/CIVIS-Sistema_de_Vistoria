const express = require('express');
const router = express.Router();

const vistoriaController = require('../controllers/vistoria.controller');
const coletaController = require('../controllers/coleta.controller');
const { uploadImagemEmMemoria, IMAGENS_PDF } = require('../utils/upload');
const { apenasAdmin, apenasVistoriador, apenasCliente } = require('../middlewares/role.middleware');

/**
 * CLIENTE
 */
router.get('/minhas', apenasCliente, vistoriaController.minhas);
router.get('/minhas/pendentes-agendamento', apenasCliente, vistoriaController.pendentesAgendamentoMe);
router.get('/minhas/pendentes-validacao', apenasCliente, vistoriaController.pendentesValidacaoMe);
router.get('/minhas/aguardando-validacao', apenasCliente, vistoriaController.aguardandoValidacaoMe);

router.post('/solicitar', apenasCliente, vistoriaController.criarParaImovel); // F4
router.put('/:idvistoria/agendar', apenasCliente, vistoriaController.agendar);
router.put('/:idvistoria/rejeitar', apenasCliente, vistoriaController.rejeitar);
router.put('/:idvistoria/validar', apenasCliente, vistoriaController.validar);

/**
 * VISTORIADOR
 */
router.get('/disponiveis', apenasVistoriador, vistoriaController.disponiveisVistoriador);
router.get('/minhas-vistoriador', apenasVistoriador, vistoriaController.minhasVistoriador);
router.get('/historico', apenasVistoriador, vistoriaController.historicoVistoriador); // U10
router.put('/:idvistoria/iniciar', apenasVistoriador, vistoriaController.iniciar);
router.put('/:idvistoria/finalizar', apenasVistoriador, vistoriaController.finalizar);
// U9: coleta em campo — rascunho salvo no servidor e fotos enviadas uma a uma (só JPEG/PNG, vão para o PDF)
router.get('/:idvistoria/coleta', apenasVistoriador, coletaController.carregar);
router.put('/:idvistoria/coleta', apenasVistoriador, coletaController.salvar);
router.post('/:idvistoria/coleta/enviar', apenasVistoriador, coletaController.enviar);
router.post('/:idvistoria/fotos', apenasVistoriador, ...uploadImagemEmMemoria('foto', { maxMB: 10, tipos: IMAGENS_PDF }), coletaController.adicionarFoto);
router.delete('/:idvistoria/fotos/:idfoto', apenasVistoriador, coletaController.removerFoto);

/**
 * ADMIN
 */
router.get('/', apenasAdmin, vistoriaController.listar); // U6: filtros e paginação
router.get('/painel', apenasAdmin, vistoriaController.painel); // U6: indicadores
router.post('/', apenasAdmin, vistoriaController.criarParaImovel); // F4
router.put('/:idvistoria/cancelar', apenasAdmin, vistoriaController.cancelar);
router.put('/:idvistoria/pedir-revisao', apenasAdmin, vistoriaController.pedirRevisao);
router.put('/:idvistoria/encerrar', apenasAdmin, vistoriaController.encerrar);
router.put('/:idvistoria/atribuir', apenasAdmin, vistoriaController.atribuir);
router.post('/:idvistoria/relatorio/regerar', apenasAdmin, vistoriaController.regerarRelatorio); // D3
router.put('/:idvistoria', apenasAdmin, vistoriaController.atualizar);
router.delete('/:idvistoria', apenasAdmin, vistoriaController.deletar);

/**
 * TODOS OS PAPÉIS (a máquina de estados confere quem pode)
 */
// F3: cliente dono, vistoriador da vistoria ou admin, antes do início
router.put('/:idvistoria/reagendar', vistoriaController.reagendar);

/**
 * POR ID
 */
// S2: relatório privado (cliente dono, vistoriador da vistoria ou admin)
router.get('/:idvistoria/relatorio', vistoriaController.relatorio);
// R1: versões do relatório (mesma regra de acesso)
router.get('/:idvistoria/relatorios', vistoriaController.versoesRelatorio);
// D5: histórico de status (mesma regra de acesso do detalhe)
router.get('/:idvistoria/eventos', vistoriaController.eventos);
// U9: fotos da vistoria (mesma regra de acesso do detalhe)
router.get('/:idvistoria/fotos/:idfoto', coletaController.verFoto);
router.get('/:idvistoria', vistoriaController.buscarPorId);



module.exports = router;
