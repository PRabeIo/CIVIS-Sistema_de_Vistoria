import { Router } from 'express';
import * as imovelController from '../controllers/imovel.controller';
import { apenasAdmin, apenasCliente } from '../middlewares/role.middleware';

const router = Router();

// ADMIN
router.post('/', apenasAdmin, imovelController.criar); // cria imóvel (+ vistoria inicial)
router.get('/', apenasAdmin, imovelController.listarPorEmpreendimento); // ?empreendimentoid=123
router.get('/orfaos', apenasAdmin, imovelController.listarOrfaos); // consistência: imóveis sem vistoria
router.get('/todos', apenasAdmin, imovelController.listarTodos);
router.put('/:idimovel', apenasAdmin, imovelController.atualizar);
router.get('/cliente/:idcliente', apenasAdmin, imovelController.listarVistoriasDoCliente);
router.get('/cliente/:idcliente/disponiveis', apenasAdmin, imovelController.listarDisponiveis); // aguardando agendamento

// CLIENTE
router.get('/me', apenasCliente, imovelController.listarMeusImoveis);
router.get('/me/:idimovel', apenasCliente, imovelController.buscarMeuImovelPorId);

// ADMIN (por id: fica por último para não capturar /me, /todos, /orfaos)
router.get('/:idimovel/vistorias', apenasAdmin, imovelController.vistorias); // F4
router.get('/:idimovel', apenasAdmin, imovelController.buscarPorId);
router.delete('/:idimovel', apenasAdmin, imovelController.deletar); // B6

export = router;
