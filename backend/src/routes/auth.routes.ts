import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import auth from '../middlewares/auth.middleware';
import { limiteEsqueciSenha, limiteLogin, limiteRefresh } from '../middlewares/seguranca.middleware';

const router = Router();

router.post('/login', limiteLogin, authController.login);
router.post('/refresh', limiteRefresh, authController.refresh);
router.post('/logout', authController.logout);
router.post('/esqueci-senha', limiteEsqueciSenha, authController.esqueciSenha); // E3
router.post('/redefinir-senha', limiteRefresh, authController.redefinirSenha); // E3 (limite contra força bruta)
router.get('/me', auth, authController.me);

export = router;
