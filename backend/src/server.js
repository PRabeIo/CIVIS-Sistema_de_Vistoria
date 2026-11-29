require('dns').setDefaultResultOrder('ipv4first');
process.env.TZ = 'America/Sao_Paulo';

require('dotenv').config();

// S10: valida o env antes de carregar o resto (encerra com a lista do que falta).
require('./config/env').carregarEnv();

const app = require('./app');
const { logger } = require('./config/logger');

const PORT = process.env.PORT || 3001;

const { iniciarEmail } = require('./services/email.service');
const { enviarLembretes } = require('./services/notificacao.service');
const { processarFila } = require('./services/relatorio.service');

app.listen(PORT, () => logger.info({ porta: Number(PORT) }, 'servidor no ar'));

// B13: o e-mail é opcional para subir a API. Se o provedor (Ethereal em dev) falhar ou demorar,
// o servidor segue no ar e só o envio de e-mails fica indisponível.
iniciarEmail().catch((err) => {
  logger.warn({ err }, 'envio de e-mails indisponível');
});

// E2: lembrete 24 h antes da vistoria (a cada 15 min; a marca no banco evita envio duplicado).
const LEMBRETE_INTERVALO_MS = 15 * 60 * 1000;
const rodarLembretes = () =>
  enviarLembretes().catch((err) => logger.error({ err }, 'falha ao enviar lembretes'));
setInterval(rodarLembretes, LEMBRETE_INTERVALO_MS).unref();
setTimeout(rodarLembretes, 10_000).unref();

// R2: worker da fila de relatórios (também é acordado a cada pedido; aqui pega o que sobrou,
// inclusive jobs que ficaram pela metade se o processo caiu).
setInterval(() => {
  processarFila().catch((err) => logger.error({ err }, 'falha no worker de relatórios'));
}, 5000).unref();

