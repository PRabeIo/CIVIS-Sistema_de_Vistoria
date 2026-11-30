// Ponto de entrada da API. A ordem importa: fuso e .env antes de qualquer módulo que os leia,
// e a validação do env (S10) antes de carregar o app.
import dns from 'dns';

dns.setDefaultResultOrder('ipv4first');
process.env.TZ = 'America/Sao_Paulo';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- precisa rodar antes dos imports abaixo
require('./config/dotenv'); // .env único na raiz do repositório
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('./config/env').carregarEnv(); // encerra com a lista do que falta

/* eslint-disable @typescript-eslint/no-require-imports -- carregados só depois do env validado */
const app: typeof import('./app') = require('./app');
const { logger }: typeof import('./config/logger') = require('./config/logger');
const { iniciarEmail }: typeof import('./services/email.service') = require('./services/email.service');
const { enviarLembretes }: typeof import('./services/notificacao.service') = require('./services/notificacao.service');
const { processarFila }: typeof import('./services/relatorio.service') = require('./services/relatorio.service');
/* eslint-enable @typescript-eslint/no-require-imports */

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => logger.info({ porta: Number(PORT) }, 'servidor no ar'));

// B13: o e-mail é opcional para subir a API. Se o provedor (Ethereal em dev) falhar ou demorar,
// o servidor segue no ar e só o envio de e-mails fica indisponível.
iniciarEmail().catch((err: unknown) => {
  logger.warn({ err }, 'envio de e-mails indisponível');
});

// E2: lembrete 24 h antes da vistoria (a cada 15 min; a marca no banco evita envio duplicado).
const LEMBRETE_INTERVALO_MS = 15 * 60 * 1000;
const rodarLembretes = () => enviarLembretes().catch((err: unknown) => logger.error({ err }, 'falha ao enviar lembretes'));
setInterval(rodarLembretes, LEMBRETE_INTERVALO_MS).unref();
setTimeout(rodarLembretes, 10_000).unref();

// R2: worker da fila de relatórios (também é acordado a cada pedido; aqui pega o que sobrou,
// inclusive jobs que ficaram pela metade se o processo caiu).
setInterval(() => {
  processarFila().catch((err: unknown) => logger.error({ err }, 'falha no worker de relatórios'));
}, 5000).unref();
