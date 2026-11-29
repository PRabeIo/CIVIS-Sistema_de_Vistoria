import { Router } from 'express';
import auth from '../middlewares/auth.middleware';
import { apenasAdmin } from '../middlewares/role.middleware';
import authRoutes from './auth.routes';
import clienteRoutes from './cliente.routes';
import empreendimentoRoutes from './empreendimento.routes';
import funcionarioRoutes from './funcionario.routes';
import imovelRoutes from './imovel.routes';
import relatorioRoutes from './relatorio.routes';
import vistoriaRoutes from './vistoria.routes';
import vistoriadorRoutes from './vistoriador.routes';

const router = Router();

// PÚBLICO
router.use('/auth', authRoutes);

// FUNCIONÁRIOS (LOGADOS) — permissões por rota dentro de funcionario.routes
router.use('/funcionarios', auth, funcionarioRoutes);

// ADMIN
router.use('/empreendimentos', auth, apenasAdmin, empreendimentoRoutes);
router.use('/vistoriadores', auth, apenasAdmin, vistoriadorRoutes);

// LOGADOS
router.use('/clientes', clienteRoutes);
router.use('/vistorias', auth, vistoriaRoutes);
router.use('/relatorio', auth, relatorioRoutes);
router.use('/imoveis', auth, imovelRoutes); // ADMIN e CLIENTE (permissões estão em imovel.routes)

export = router;
