import { Router } from 'express';
import * as vistoriadorController from '../controllers/vistoriador.controller';

const router = Router();

router.get('/', vistoriadorController.listar);
router.get('/:id', vistoriadorController.buscarPorId);

// (D1) Para tirar alguém do papel de vistoriador, troque o cargo em PUT /funcionarios/:id.

export = router;
