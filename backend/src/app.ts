import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import path from 'path';
import { logRequisicoes } from './config/logger';
import { requestId, rotaNaoEncontrada, tratarErros } from './middlewares/erro.middleware';
import { cabecalhosSeguranca } from './middlewares/seguranca.middleware';
import rotas from './routes';
import { verificarSaude } from './services/saude.service';

const app = express();

// S5: a sessão viaja em cookies; o CORS precisa liberar só as origens conhecidas, com credenciais.
// CORS_ORIGIN aceita uma lista separada por vírgula (ex.: "https://app.civis.com.br").
const origensPermitidas = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.set('trust proxy', process.env.TRUST_PROXY === 'true');
app.use(requestId);
app.use(logRequisicoes); // O5
app.use(cabecalhosSeguranca); // S4
app.disable('x-powered-by');
app.use(cors({ origin: origensPermitidas, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

// Avatares e imagens de empreendimento (backend/uploads). Relatórios e fotos da vistoria NÃO são
// servidos estaticamente (S2): ver GET /api/vistorias/:id/relatorio e /fotos/:idfoto.
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// O5: healthcheck (app + banco) para o balanceador/monitoramento; sem dados sensíveis
app.get('/health', async (_req, res) => {
  const saude = await verificarSaude();
  res.setHeader('Cache-Control', 'no-store');
  res.status(saude.status === 'ok' ? 200 : 503).json(saude);
});

app.use('/api', rotas);
app.use('/api', rotaNaoEncontrada);

// S7: tratamento central de erros (sempre por último)
app.use(tratarErros);

export = app;
