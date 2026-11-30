# CIVIS – Planning de Reformulação para Produto

> Objetivo: levar o CIVIS de projeto acadêmico/portfólio a um produto utilizável em produção — seguro, coerente no fluxo, consistente no design e operável (deploy, testes, monitoramento).
>
> Baseado na análise completa do código feita em 25/11/2026 (branch `main`, commit `7924985`).
>
> **Progresso:** Fase 0 concluída · **Fase 1 concluída** (S1–S12 · B1–B14 · D1). **Fase 2 do MVP concluída** (D2–D5, F1–F5, F7, F8, R1, R2, R4, E1–E3). **Fase 3:** U1–U10. **Fase 4:** O1–O5, com a configuração de produção da VPS pronta (O6). **TypeScript:** T1–T5. Próximo: P2 que dá para fazer localmente (D6, F6, R5, R3, U11, U12), depois publicar na VPS (O6) e ligar monitoramento e backup (O7, O8). Detalhes no [checklist](#checklist-de-acompanhamento).

---

## Sumário

- [Decisões tomadas](#decisões-tomadas)
- [Visão geral das fases](#visão-geral-das-fases)
- [Escopo do MVP (lançamento)](#escopo-do-mvp-lançamento)
- [Convenções](#convenções)
- [Fase 0 – Preparação](#fase-0--preparação)
- [Fase 1 – Segurança e bugs bloqueantes](#fase-1--segurança-e-bugs-bloqueantes)
- [Fase 2 – Fluxo de negócio e modelo de dados](#fase-2--fluxo-de-negócio-e-modelo-de-dados)
- [Fase 3 – Produto, design e UX](#fase-3--produto-design-e-ux)
- [Fase 4 – Operação e qualidade](#fase-4--operação-e-qualidade)
- [Trilha transversal – Migração para TypeScript](#trilha-transversal--migração-para-typescript)
- [Backlog futuro (pós-lançamento)](#backlog-futuro-pós-lançamento)
- [Máquina de estados alvo da vistoria](#máquina-de-estados-alvo-da-vistoria)
- [Riscos e decisões em aberto](#riscos-e-decisões-em-aberto)
- [Definição de "pronto para produção"](#definição-de-pronto-para-produção)

---

## Decisões tomadas

| # | Tema | Decisão | Impacto no plano |
|---|---|---|---|
| DEC-1 | Identidade dos usuários | **Unificar** `cliente` e `funcionario` numa tabela `usuario` com perfis 1:1. | D1 sobe para a **Fase 1**, antes de S5 (sessão) e S6 (e-mail único). |
| DEC-2 | Atribuição do vistoriador | **Admin atribui opcionalmente**; sem atribuição, a vistoria fica no **pool** e qualquer vistoriador assume. | Define F5. |
| DEC-3 | Rejeição do relatório | Volta para **Em Revisão** com motivo obrigatório; **máximo de 2 revisões**, depois escala para o admin. | Define F2. |
| DEC-4 | Dados existentes | O banco tem **só dados de teste**. | O banco pode ser recriado do zero: sem script de migração de dados, sem janela de manutenção. LGPD (S11) continua P2. |
| DEC-5 | Linguagem | Migrar backend e frontend para **TypeScript (strict)**, de forma **incremental**: todo arquivo criado ou reescrito a partir da Fase 1 já nasce em TS. | Trilha T1–T6, que corre junto das Fases 1–4. T1 entra antes de D1. |
| DEC-6 | Hospedagem | **VPS própria com Docker Compose**: Postgres, API, front (nginx) e Caddy (HTTPS automático) no mesmo servidor e domínio. Arquivos privados em disco (volume). Sem serviços gerenciados de terceiros (BaaS) no caminho dos dados. **Um único `.env`** na raiz para back, front e compose. | O6, O8 e S2 reescritos; driver de storage remoto removido. |

---

## Visão geral das fases

| Fase | Foco | Estimativa | Depende de |
|---|---|---|---|
| 0 | Preparação (limpeza, Docker do Postgres, base de testes) | 3–4 dias | — |
| 1 | Unificação de usuários, segurança e bugs que quebram o sistema | 2 semanas | 0 |
| 2 | Fluxo de negócio, modelo de dados, e-mails, relatório | 2–2,5 semanas | 1 |
| 3 | Design system, UX, telas novas, mobile do vistoriador | 3 semanas | 1 (pode correr em paralelo com 2 a partir da metade) |
| 4 | Operação: migrations, CI, deploy, observabilidade | 1 semana | 2 |
| T | Migração para TypeScript (trilha transversal, junto das Fases 1–4) | +1–1,5 semana diluída | 0 |

**Total estimado:** 9–11,5 semanas (incluindo a trilha TypeScript) para 1 desenvolvedor em tempo integral (o dobro em meio período). O MVP (seção abaixo) sai em cerca de 7–8 semanas.

Prioridades: **P0** = bloqueia uso/expõe dados · **P1** = necessário para lançar · **P2** = desejável no lançamento · **P3** = pós-lançamento.

---

## Escopo do MVP (lançamento)

Entra no lançamento **tudo que é P0 e P1**, exceto o que está marcado abaixo como adiado.

| Entra | Adiado para depois do lançamento |
|---|---|
| Fase 0 inteira | S11 (LGPD completo), S12 |
| Fase 1 inteira (S1–S10, D1, B1–B14) | D6, F6, F7 |
| Fase 2: D2–D5, F1–F5, F8, R1, R2, E1–E3 | R3 (layout avançado do PDF), R4, R5 |
| Fase 3: U1–U10 | E4, E5, E6 |
| Fase 4: O1–O6 | U11–U14, O7–O10 |
| TypeScript: T1–T5 | T6 (remover `allowJs`, zero `.js` em `src`) |

Regra: uma tarefa adiada só entra no MVP se outra sair, para o prazo não crescer.

---

## Convenções

- Cada tarefa tem **ID**, prioridade, arquivos afetados e **critério de aceite**.
- **Git:** trabalho direto na `main`, **poucos commits, cada um juntando uma fase ou tema inteiro**, com mensagem curta dizendo o que foi feito e sem códigos de tarefa (ex.: `feat: sessão segura com cookies`, não `... (S5)`). Sem branches remotas nem PRs por enquanto; o commit e o push são feitos pelo desenvolvedor.
- **Sem atribuição de IA nos commits:** nenhuma linha `Co-Authored-By` ou "Generated with" (configurado em `attribution` no settings do Claude Code). Um commit assim já chegou à `main` uma vez e precisou de reescrita do histórico.
- Antes de cada commit: `typecheck`, `lint`, `test` e `build` verdes nos dois projetos.
- Nenhuma tarefa é dada como concluída sem teste automatizado cobrindo o comportamento (a partir da Fase 0).
- **TypeScript (DEC-5):** a partir da Fase 1, todo arquivo novo ou reescrito em uma tarefa é `.ts`/`.tsx`. Arquivo só tocado de leve (1–2 linhas) pode continuar `.js` até a sua fase.
- **Erros da API** (S7): `{ "erro": { "codigo": "STRING", "mensagem": "texto", "campos"?: {...} }, "error": "texto" }`. O campo `error` (texto) é legado e sai quando todas as telas usarem o `apiFetch` (B3). No frontend, ler sempre com `mensagemDeErro(data)`. No backend, lançar `AppError(status, codigo, mensagem)`; os controllers não têm `try/catch` (o Express 5 encaminha o erro para o handler central).
- **Entrada** (S9): todo controller valida `body`/`params`/`query` com os schemas de `backend/src/validacao/`. CPF, telefone e CEP são salvos só com dígitos; e-mail em minúsculas.

---

## Fase 0 – Preparação

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| F0.1 | P0 | Remover arquivos de teste commitados em `backend/uploads/clientes/` e `backend/uploads/funcionarios/` (imagens reais/teste) e revisar `.gitignore`. | `git ls-files backend/uploads` mostra só `.gitkeep`. |
| F0.2 | P1 | Remover dependências não usadas: `openai`, `node-fetch` (Node 18+ tem `fetch`), `pg` (manter só `postgres`), `path-to-regexp`. Avaliar troca de `react-input-mask-next` (alpha). | `npm ls` limpo; app sobe normalmente. |
| F0.3 | P1 | Remover código morto: controllers "LEGADO" em `vistoria.controller.js`, `atualizarCargo` sem rota (ou criar rota), o cliente de storage antigo do front, `NotificarClientePage` placeholder em `App.jsx`. | Nenhum import/export órfão (verificar com ESLint `no-unused-vars`). |
| F0.4 | P1 | Renomear pastas com espaço/`(OFF)` e o arquivo `MeuImovel .jsx` (espaço antes da extensão). Páginas OFF: mover para `frontend/src/_arquivadas/` ou apagar, e tirar do router. | Nenhum caminho com espaço ou parênteses em `frontend/src`. |
| F0.5 | P1 | Configurar ESLint + Prettier no backend (hoje só o frontend tem). | `npm run lint` passa nos dois projetos. |
| F0.6 | P1 | **Docker Compose do Postgres** (adiantado de O2): um serviço `db` para desenvolvimento e um `db-test` para os testes. Sem Testcontainers, que é pesado no Windows. | `docker compose up db` sobe o banco local. |
| F0.7 | P1 | Base de testes: **Vitest + Supertest** no backend usando o `db-test`; **Vitest + Testing Library** no frontend. | `npm test` roda ao menos 1 teste de login e 1 de rota protegida. |
| F0.8 | P1 | Como o banco só tem dados de teste (DEC-4), **recriar o schema do zero** a partir das migrations (O1 adiantado no mínimo necessário) em vez de evoluir o `script.sql`. | Banco local e de teste criados só por migrations. |
| F0.9 | P2 | Documentar as variáveis do front (`VITE_API_URL`). *Hoje: `.env` único na raiz (DEC-6).* | Documentado no README. |

---

## Fase 1 – Segurança e bugs bloqueantes

**Ordem dentro da fase:** T1 (setup TypeScript, ver trilha T) → D1 (unificação de usuários) → S1, S6, S7, S9 → S5 (sessão) → demais itens de segurança → bugs B1–B14.

### 1-pré. Unificação de usuários (D1, movida da Fase 2 por DEC-1)

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| D1 | P0 | Criar tabela `usuario` (`id`, `email` CITEXT único, `senha_hash`, `papel` ∈ {admin, vistoriador, cliente}, `ativo`, `criado_em`, `ultimo_login_em`). `cliente` e `funcionario` viram perfis com FK 1:1 para `usuario`. As tabelas `administrador` e `vistoriador` saem, e o cargo passa a ser o `papel`. Login, cadastro e `/me` passam a usar `usuario`. Sem migração de dados (DEC-4): o seed recria admin, vistoriadores e clientes de teste. | Login consulta uma só tabela; e-mail é único por construção; testes de login dos 3 papéis passam. |

### 1A. Segurança

| ID | Prio | Tarefa | Arquivos | Critério de aceite |
|---|---|---|---|---|
| S1 | P0 | **Parar de retornar o hash da senha.** Trocar `SELECT *`/`RETURNING *` por listas explícitas de colunas (criar constantes `CLIENTE_PUBLICO`, `FUNCIONARIO_PUBLICO`). | `cliente.service.js`, `funcionario.service.js`, `administrador.service.js` | Teste garante que nenhuma resposta de `/clientes`, `/funcionarios`, `/clientes/cadastro`, `/administradores` contém `senha`. |
| S2 | P0 | **Relatórios privados.** Storage privado (fora de qualquer pasta pública), entregue só pela API em `GET /vistorias/:id/relatorio` (com checagem de acesso). Remover `express.static('/relatorios')` e apagar o PDF local após upload (ou gerar só em memória). Nome do arquivo com UUID. | `app.js`, `relatorio.service.js`, novo endpoint em `vistoria.routes.js` | URL antiga pública deixa de funcionar; cliente de outra vistoria recebe 404; PDF não fica em disco. |
| S3 | P0 | **Uploads seguros.** Middleware de upload único (`utils/upload.js`) com `fileFilter` (apenas `image/jpeg`, `image/png`, `image/webp`), checagem de *magic bytes* (pacote `file-type`), `limits.fileSize` (ex.: 5 MB avatar, 10 MB foto de vistoria, máx. 30 arquivos), nome gerado por UUID (nunca `originalname`). Trocar `upload.any()` por `upload.fields()` com os cômodos conhecidos. | `*.routes.js` com multer | Upload de `.html`/`.svg` retorna 400; arquivo > limite retorna 413. |
| S4 | P0 | **Hardening HTTP.** `helmet`, CORS restrito por `CORS_ORIGIN` (env), `express-rate-limit` em `/auth/login` (ex.: 5 tentativas/15 min por IP+email) e `/clientes/cadastro`, `express.json({ limit: '1mb' })`. | `app.js` | Sexta tentativa de login errada retorna 429. |
| S5 | P1 | **Sessão revogável.** Access token curto (15 min) + refresh token (7 dias) em cookie `httpOnly; Secure; SameSite=Strict`, armazenado com hash no banco (tabela `sessao`). No `auth.middleware`, cargo lido do banco (ou cache curto) em vez de confiar no payload. Logout invalida o refresh. Excluir/rebaixar funcionário invalida as sessões dele. | `auth.*`, `auth.middleware.js`, `services/api.js` | Funcionário removido perde acesso em ≤ 15 min; token não fica em `localStorage`. |
| S6 | P0 | **E-mail único global.** Resolvido pela constraint única de `usuario.email` (D1); tratar o erro de violação como 409 com mensagem clara. | services de cadastro | Cadastro com e-mail já usado por qualquer papel retorna 409. |
| S7 | P0 | **Middleware central de erros.** Remover `detalhes: err.message` das respostas; logar internamente com id de correlação e retornar mensagem genérica em 500. Criar classe `AppError(status, codigo, mensagem)`. | todos os controllers, `app.js` | Erro de SQL nunca aparece no corpo da resposta. |
| S8 | P1 | **Proteção de administradores.** Impedir que o admin exclua a si mesmo ou o último admin; remover/proteger `DELETE /administradores/:id` (duplica `DELETE /funcionarios/:id`). Criar script de **seed do primeiro admin** (`npm run seed:admin`, lendo de env). | `administrador.*`, `funcionario.service.js`, novo `scripts/seed-admin.js` | Teste: excluir último admin retorna 409. |
| S9 | P0 | **Validação de entrada com `zod`.** Schemas por rota (body, params, query). CPF validado com dígito verificador e salvo só com dígitos; telefone normalizado; e-mail normalizado (lowercase/trim); **política de senha única** (mín. 8, letra + número) aplicada em cadastro, troca de senha, criação e edição de funcionário. | novo `middlewares/validate.js`, `schemas/*.js` | Mensagens consistentes; CPF inválido retorna 400. |
| S10 | P1 | **Validar env na inicialização** (`JWT_SECRET` ≥ 32 chars, `DATABASE_URL`, `GEMINI_API_KEY` opcional com fallback). | `server.js`, novo `config/env.js` | Servidor não sobe com env incompleto e diz qual variável falta. |
| S11 | P2 | **LGPD.** Termo de uso + política de privacidade no cadastro (checkbox obrigatório com data de aceite salva), endpoint de exportação/exclusão dos próprios dados, mascarar CPF nas listagens (`***.456.789-**`). | cadastro, perfil, novas páginas estáticas | Aceite registrado em `cliente.termos_aceitos_em`. |
| S12 | P2 | Sanitizar o texto livre (`observacoes`) antes de mandar ao Gemini (limite de tamanho, remoção de instruções óbvias) e manter a validação de schema da resposta. | `relatorioAI.service.js` | Observação com 10 000 caracteres é cortada/recusada. |

### 1B. Bugs que quebram funcionalidades

> **Correção mínima nas telas que a Fase 3 vai substituir.** `VistoriaDetalhes`, `VistoriaDataEntryPage`, `IniciarVistoriaDetalhesPage`, `VistoriasAgendadas` e `NovaVistoria` serão trocadas por U6/U7. Nelas, B3, B7, B8 e B10 se limitam a trocar para `apiFetch`, corrigir links e usar o `Navbar` comum, sem ajuste visual ou de estrutura.

| ID | Prio | Bug | Correção | Arquivo |
|---|---|---|---|---|
| B1 | P0 | Editar funcionário sempre falha (código de service colado no controller, variáveis indefinidas). | Reescrever controller `atualizar(req, res)` chamando `funcionarioService.atualizar(id, req.body, req.file?.filename)`; mover limpeza de upload para o service. Permitir troca de cargo via `atualizarCargo` no mesmo fluxo. | `backend/src/controllers/funcionario.controller.js:47` |
| B2 | P0 | `GET /vistoriadores/:id` sempre 500 (`vistoriaService` não importado, busca vistoria em vez de vistoriador). | Usar `vistoriadorService.buscarPorId`. | `backend/src/controllers/vistoriador.controller.js:17` |
| B3 | P0 | Telas admin usam `fetch` sem token (401): `EditarCliente`, `EditarFuncionario`, `NovaVistoria`, `VistoriasAgendadas`, além de `Login` e `CadastroLogin` com URL fixa. | Migrar **todas** as chamadas para `apiFetch`. | `frontend/src/pages/**` |
| B4 | P0 | `NovaVistoria` chama `POST /api/vistorias` (rota inexistente) e é redundante com a criação de imóvel. | Remover a tela ou transformá-la em "Solicitar nova vistoria para imóvel existente" (ver Fase 2, F4). | `NovaVistoria.jsx`, `Home.jsx` (admin) |
| B5 | P0 | Lista de clientes usa `cli.id` (API devolve `idcliente`): editar abre `/editar-cliente/undefined`, exclusão não atualiza lista. | Usar `idcliente`. | `frontend/src/pages/HomeAdm/Clientes/Clientes.jsx:137` |
| B6 | P0 | Excluir imóvel chama `DELETE /imoveis/:id`, rota inexistente. | Criar rota (admin) com regra: bloquear se houver vistoria em andamento; soft delete (Fase 2). | `imovel.routes.js`, `Imoveis.jsx:66` |
| B7 | P0 | `VistoriasAgendadas` lê `:id` de rota sem parâmetro. | Reescrever como listagem real de vistorias (ver Fase 3, U6). | `VistoriasAgendadas.jsx` |
| B8 | P0 | Botão "Sair" das navbars antigas não limpa token. | Remover navbars inline e usar o componente `Navbar` em todas as páginas. | `EditarFuncionario`, `NovaVistoria`, `EditarImovel`, `IniciarVistoriaDetalhesPage`, `SolicitarNovaVistoria` |
| B9 | P0 | Imports com caixa errada (`'../../Home.css'` vs `home.css`) quebram build em Linux. | Padronizar nomes e rodar `vite build` em CI Linux. | vários |
| B10 | P1 | `navigate("/home-cliente")` e links para `/minhas-vistorias`, `/meus-imoveis`, `/vistorias-agendadas`, `/vistoriador/historico` (rotas OFF ou de outro perfil). | Centralizar rotas em `routes.js` (constantes) e corrigir todos os links. | vários |
| B11 | P0 | Upload do relatório ao storage não verifica resposta → URL quebrada salva e status avança. | Checar `response.ok`; só atualizar status após sucesso; em falha, retornar 502 e manter `Em Andamento`. | `relatorio.service.js:354` |
| B12 | P1 | `assinatura.png` não existe; data do relatório = data de geração. | Assinatura opcional por vistoriador (upload no perfil) e usar `datahorainicio` da vistoria no PDF. | `relatorio.service.js` |
| B13 | P0 | Servidor só sobe se o Ethereal responder (`await initEmail()` sem `catch`). | Inicializar e-mail de forma tolerante (ver Fase 2, E1). | `server.js:13` |
| B14 | P1 | Atualizações do admin passam `undefined` ao `postgres` (ex.: `atualizarCliente` sem telefone) → 500. | Coberto pela validação S9 + `COALESCE`/merge explícito. | `cliente.service.js:54` |

**Entrega da Fase 1:** todas as telas existentes funcionam ponta a ponta para os 3 perfis, sem vazamento de dados, com testes de integração nas rotas críticas (login, cadastro, CRUD admin, ciclo completo da vistoria).

---

## Fase 2 – Fluxo de negócio e modelo de dados

### 2A. Modelo de dados

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| ~~D1~~ | — | Movida para a Fase 1 (DEC-1). | — |
| D2 | P1 | **Soft delete** (`ativo`/`deleted_at`) em cliente, funcionário, empreendimento e imóvel. Exclusão bloqueada (409) quando há vistoria não finalizada. Revisar FKs `ON DELETE SET NULL/CASCADE` que hoje geram órfãos e vistorias invisíveis. | Excluir empreendimento com imóveis ativos retorna 409; vistorias antigas continuam visíveis no histórico. |
| D3 | P1 | **Persistir dados da vistoria.** Usar/redesenhar `relatoriotecnico` como `vistoria_comodo` (vistoria, comodo, quantidade, estados por item, observações) e `vistoria_foto` (vistoria, comodo, storage_path). O PDF passa a ser *derivado* dos dados (pode ser regerado). | Regerar relatório sem reenviar formulário. |
| D4 | P1 | Remover ou usar de verdade: `condicoesclimaticas`, `imprevistos`, `vistoriasrealizadas` (incrementar ao finalizar ou calcular por `COUNT`). | Nenhuma coluna morta. |
| D5 | P1 | Tabela `vistoria_evento` (auditoria): quem, quando, de qual status para qual, motivo. | Linha do tempo da vistoria visível na tela de detalhes. |
| D6 | P2 | Índices adicionais: `vistoria(idvistoriador, status)`, `vistoria(dataagendada)`; `UNIQUE (idempreendimento, bloco, numero)` em imóvel. | Cadastro de imóvel duplicado retorna 409. |

### 2B. Fluxo da vistoria

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| F1 | P0 | **Máquina de estados central** (`domain/vistoriaStatus.js`): mapa de transições permitidas × papel. Todas as ações (`agendar`, `iniciar`, `gerarRelatorio`, `validar`, `rejeitar`, `finalizar`, `cancelar`, `reagendar`) passam por ela e gravam evento (D5). Admin não pode mais setar status arbitrário via `PUT /vistorias/:id`. | Teste unitário cobre cada transição válida e inválida. Ver [diagrama](#máquina-de-estados-alvo-da-vistoria). |
| F2 | P0 | **Rejeição com motivo e retorno (DEC-3).** Cliente informa motivo obrigatório; vistoria volta para `Em Revisão` (vistoriador corrige e reenvia relatório) em vez de encerrar. Máximo de **2 revisões** (`MAX_REVISOES=2`, configurável por env); na terceira rejeição, a vistoria vai para `Em Análise do Admin`, que decide entre reatribuir o vistoriador, cancelar ou finalizar. | Vistoriador vê o motivo e gera nova versão; terceira rejeição notifica o admin. |
| F3 | P1 | **Reagendamento real.** Remover a rota "desativada" atual (aceita status errados) e implementar: cliente ou vistoriador reagenda **antes** do início, com data futura validada, motivo e notificação. | `PUT /reagendar` em `Aguardando Validação` retorna 409. |
| F4 | P1 | **Nova vistoria para imóvel existente** (ex.: vistoria de saída/periódica), criada pelo admin ou solicitada pelo cliente; campo `tipo` (entrega, periódica, saída). | Imóvel pode ter várias vistorias; telas mostram a mais recente + histórico. |
| F5 | P1 | **Atribuição de vistoriador (DEC-2).** Admin pode atribuir ou trocar o vistoriador a qualquer momento antes de `Em Andamento`; sem atribuição, a vistoria fica no pool e o primeiro vistoriador que iniciar assume (comportamento atual, mantido atômico). Bloquear conflito de horário (mesmo vistoriador com duas vistorias num intervalo de 2 h). | Admin atribui pelo painel; conflito de horário retorna 409; vistoria atribuída some do pool dos outros. |
| F6 | P2 | **Agendamento com regras**: horário comercial, antecedência mínima (ex.: 24 h), dias úteis; fuso configurável (`APP_TIMEZONE`) usado igual no backend e frontend (hoje: São Paulo × Fortaleza e `-03:00` fixo). | Datas exibidas iguais em todas as telas. |
| F7 | P2 | **Cancelamento** pelo admin (com motivo). | Status `Cancelada`, evento registrado. |
| F8 | P1 | **Onboarding do cliente** que se cadastra sozinho: vincular imóveis por CPF já cadastrado pelo admin, ou tela explicando "aguarde o cadastro do seu imóvel pela construtora". | Cliente novo não cai em tela vazia sem explicação. |

### 2C. Relatório

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| R1 | P1 | Versionamento do relatório (`relatorio` com versão, url/storage_path, gerado_por_ia, hash SHA-256 do PDF). | Cliente vê versão atual e anteriores. |
| R2 | P1 | Geração assíncrona (fila simples com `pg-boss` ou job em tabela) para não segurar a requisição durante a IA + PDF; frontend acompanha status. | Requisição responde em < 1 s; status "gerando" visível. |
| R3 | P2 | Layout do PDF profissional: capa, identificação (imóvel, cliente, vistoriador, data), sumário de severidade, fotos com legenda por cômodo, assinatura, rodapé com hash/QR de verificação. | Revisado com um PDF de exemplo aprovado. |
| R4 | P2 | Modelo de IA configurável por env (`GEMINI_MODEL`), timeout e retry; métrica de uso de fallback. | Troca de modelo sem deploy de código. |
| R5 | P2 | Compressão/redimensionamento das fotos (`sharp`) antes de embutir no PDF. | PDF com 20 fotos < 10 MB. |

### 2D. Notificações e contas

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| E1 | P1 | **E-mail real** (Resend, SES ou SMTP) com provider configurável; Ethereal só em dev. Templates HTML. Envio fora do fluxo da requisição (fila/try-catch), sem derrubar o servidor. | Em dev, link do Ethereal no log; em prod, e-mail entregue. |
| E2 | P1 | Disparar e-mails nos eventos: imóvel/vistoria criada (cliente), vistoria agendada (cliente + vistoriador), relatório pronto (cliente), validada/rejeitada (vistoriador), lembrete 24 h antes. | Cada transição relevante gera um e-mail (teste com mock). |
| E3 | P1 | **Esqueci minha senha** (token de uso único, expira em 1 h, guardado com hash). | Fluxo completo testado. |
| E4 | P2 | Verificação de e-mail no cadastro público. | Conta não verificada não loga (ou loga com aviso). |
| E5 | P2 | Primeiro acesso de funcionário criado pelo admin: convite por e-mail para definir senha (em vez de admin definir a senha). | Admin nunca conhece a senha do funcionário. |
| E6 | P3 | Notificações in-app (sino na navbar). | — |

---

## Fase 3 – Produto, design e UX

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| U1 | P1 | **Design system**: tokens em CSS variables (cores, tipografia, espaçamento, raio, sombra), modo claro (escuro opcional). Componentes base: `Button`, `Input`, `Select`, `Textarea`, `Card`, `Badge` (status da vistoria com cor por status), `Modal`, `ConfirmDialog`, `Toast`, `Table` responsiva, `EmptyState`, `Skeleton`, `PageHeader`. | Nenhuma página usa cor/medida fixa fora dos tokens. |
| U2 | P1 | **Layout único** por perfil (`AppLayout` com `Navbar` + conteúdo + rodapé) e roteamento com `ProtectedRoute` + `RoleRoute`. Remover todas as navbars inline. Reduzir os ~30 CSS por página para estilos de componente + poucos estilos de página. | Um só componente de navegação; CSS total reduzido pela metade. |
| U3 | P1 | **Trocar os 122 `alert()`/`confirm()`/`prompt("SIM")`** por toasts e `ConfirmDialog` (exclusões com digitação do nome do item, quando destrutivo). | `grep alert(` retorna 0. |
| U4 | P1 | **Camada de dados no frontend**: `apiFetch` com `VITE_API_URL`, tratamento global de 401 (refresh/logout automático), TanStack Query para cache, loading e erro. Contexto de auth (`AuthProvider`) no lugar de leituras soltas de `localStorage`. | Sessão expirada sempre leva ao login com aviso. |
| U5 | P1 | **Formulários** com `react-hook-form` + `zod` (mesmos schemas do backend, pacote compartilhado opcional), máscaras de CPF/telefone/CEP num só utilitário, busca de endereço por CEP (ViaCEP). | Erros exibidos por campo, sem `alert`. |
| U6 | P1 | **Painel do administrador** (substitui Home estática + `VistoriasAgendadas`): KPIs (aguardando agendamento, agendadas hoje/semana, em andamento, aguardando validação, rejeitadas), lista de vistorias com filtros (status, empreendimento, vistoriador, período), busca e paginação no backend. | Admin acompanha todas as vistorias numa tela. |
| U7 | P1 | **Detalhe da vistoria unificado** (uma tela, ações conforme papel e status): dados do imóvel, linha do tempo (D5), relatório(s), fotos, ações disponíveis. Substitui `VistoriaDetalhes`, `VistoriaDataEntryPage` e `IniciarVistoriaDetalhesPage`. | Uma rota `/vistorias/:id` para os 3 perfis. |
| U8 | P1 | **Área do cliente na Home** (as telas "Meus imóveis" e "Minhas vistorias" eram protótipos com dados fixos e foram apagadas: a Home já lista os imóveis com a vistoria atual). Melhorar o card: botão do próximo passo conforme o status ("Agendar vistoria", "Validar relatório", "Ver relatório"), agendando/validando aquela vistoria direto, sem select genérico; histórico das vistorias anteriores de cada imóvel; busca funcionando; tirar a paginação falsa. | Cliente faz o ciclo inteiro a partir do card do imóvel e vê todas as vistorias dele. |
| U9 | P1 | **Vistoriador em campo (mobile-first)**: agenda do dia, formulário por cômodo em passos com salvamento automático no servidor (não só no `localStorage`), captura pela câmera (`capture="environment"`), compressão no cliente, pré-visualização e remoção de fotos, indicador de envio. | Fluxo completo utilizável em celular de 375 px. |
| U10 | P1 | **Histórico do vistoriador** (página hoje OFF). | Lista paginada de vistorias finalizadas. |
| U11 | P2 | **Acessibilidade**: `button`/`Link` no lugar de `a href="#"` e `div onClick`; `label htmlFor` em todos os campos (Login lê `e.target.elements[0]`); foco visível; contraste AA; navegação por teclado no menu mobile. | Lighthouse Accessibility ≥ 90 nas telas principais. |
| U12 | P2 | **Performance**: otimizar imagens de `public/assets` (WebP, tamanhos), *lazy loading* de rotas (`React.lazy`), remover `framer-motion` se pouco usado. | Lighthouse Performance ≥ 85 na home. |
| U13 | P2 | Página inicial (landing) revisada: proposta de valor, como funciona (3 perfis), CTA de login; página 404. | — |
| U14 | P2 | PWA para o vistoriador (instalável, cache do app shell). Offline completo fica no backlog. | App instalável no Android. |

---

## Fase 4 – Operação e qualidade

| ID | Prio | Tarefa | Critério de aceite |
|---|---|---|---|
| O1 | P1 | **Migrations versionadas**: *base feita na Fase 0 (F0.8)*, com runner próprio, `migrate`, `seed` e `db:reset`. Falta: seed de desenvolvimento mais rico (vários empreendimentos, clientes e vistorias em todos os status), um teste de que as migrations rodam do zero no CI. | `npm run db:reset` cria um ambiente completo do zero; o CI aplica as migrations num banco vazio. |
| O2 | P1 | **Docker Compose**: *Postgres (`db`, `db-test`) feito na Fase 0 (F0.6)*. Falta: serviços de backend e frontend no compose e Dockerfile de produção do backend (`npm run build` + `node dist/server.js`). | `docker compose up` sobe tudo. |
| O3 | P1 | **CI (GitHub Actions)**: lint, testes backend com Postgres de serviço, testes frontend, `vite build` em Linux, `npm audit` (nível high), rodando em todo push na `main`. | Pipeline verde em todo push; vermelho é corrigido antes de qualquer outra tarefa. |
| O4 | P1 | **Cobertura mínima**: services de vistoria (máquina de estados), auth, permissões por papel (matriz papel × rota), relatório (IA mockada). | ≥ 70% em `services/` e `domain/`. |
| O5 | P1 | **Logs estruturados** (`pino`) com id de requisição; nunca logar senha/token/CPF completo. **Healthcheck** `GET /health` (app + banco). | Logs em JSON em produção. |
| O6 | P1 | **Deploy numa VPS** (DEC-6): `docker-compose.prod.yml` com Postgres, API, front e Caddy (HTTPS automático via Let's Encrypt), só as portas 80/443 abertas, front e API no mesmo domínio, migrations na subida, `.env` único com os valores de produção. Ambiente de homologação = outra pasta/VPS com outro `.env`. | Sistema no ar no domínio, com HTTPS e o primeiro admin criado. |
| O7 | P2 | **Monitoramento de erros** (Sentry no front e back) e alerta de indisponibilidade. | Erro em produção chega ao Sentry. |
| O8 | P2 | **Backup** do banco (`pg_dump` diário) e dos volumes `civis-storage` e `civis-uploads`, copiados para fora da VPS (outro servidor ou armazenamento de objetos), com retenção definida; teste de restauração documentado. | Restauração testada uma vez. |
| O9 | P2 | **Documentação da API** (OpenAPI/Swagger gerado ou escrito) e README atualizado (setup, arquitetura, fluxo, decisões). | `/docs` disponível em produção. |
| O10 | P3 | Dependabot/Renovate para dependências. | — |

---

## Trilha transversal – Migração para TypeScript

> **Por que incremental:** as Fases 1–3 já reescrevem quase todo o código (usuários, máquina de estados, telas novas). Converter antes seria tipar código que vai para o lixo; converter depois seria reescrever duas vezes. Com `allowJs`, JS e TS convivem e cada tarefa converte o que toca.

**Como fica a stack:**
- **Backend:** `tsc` só para checagem e build (`dist/`); `tsx` para rodar em dev (`tsx watch src/server.ts`) e para os scripts (`migrate`, `seed`). Vitest já entende TS sem configuração extra. Módulos passam de CommonJS para ESM na conversão de cada arquivo (T3).
- **Frontend:** Vite já compila `.tsx`; adicionar `tsc --noEmit` como checagem. `@types/react` já está instalado.
- **Tipos de domínio:** os schemas `zod` (S2/U5) são a fonte única: `type Vistoria = z.infer<typeof vistoriaSchema>`. Status da vistoria como `as const` (mesma lista do `CHECK` do banco).
- **Banco:** `postgres.js` tipado por consulta (`` sql<Vistoria[]>`...` ``). Gerar tipos a partir do schema (ex.: `kanel`) é opcional, avaliado em T2.

| ID | Prio | Tarefa | Quando | Critério de aceite |
|---|---|---|---|---|
| T1 | P1 | **Setup nos dois projetos**: `typescript`, `tsconfig.json` com `strict: true`, `allowJs: true`, `checkJs: false`; `typescript-eslint` no ESLint; scripts `typecheck` (`tsc --noEmit`) e, no backend, `build` (`tsc`) e `dev` com `tsx`. | Início da Fase 1, antes de D1 | `npm run typecheck` passa nos dois projetos; app sobe em dev; testes continuam verdes. |
| T2 | P1 | **Tipos de domínio e contrato da API**: tipos de `Usuario`, `Papel`, `Vistoria`, `StatusVistoria`, `Imovel`, `Empreendimento`, payload do JWT (`req.usuario` tipado via `declare module 'express'`), formato de erro padrão. Avaliar pacote compartilhado `shared/` (schemas zod usados pelo back e pelo front). | Junto de D1 e S2 | Nenhum `any` explícito nos tipos de domínio; front e back usam os mesmos nomes de status. |
| T3 | P1 | **Backend por camada**: `config` → `middlewares` → `services` → `controllers` → `routes` → `app`/`server` → `scripts`. Cada arquivo reescrito nas Fases 1–2 já sai em TS; os que sobrarem são convertidos ao fim da Fase 2. | Fases 1–2 | Nenhum `.js` em `backend/src/`; build gera `dist/` e `npm start` roda `node dist/server.js`. |
| T4 | P1 | **Frontend por camada**: `config`, `services/api`, `AuthProvider` e hooks (U4) primeiro; componentes do design system (U1) e telas novas (U6–U10) já em `.tsx`. Props de componentes tipadas. | Fase 3 | Camada de dados e componentes base 100% TS. |
| T5 | P1 | **CI**: `typecheck` entra no pipeline (O3). | Fase 4 (com O3) | Push com erro de tipo deixa o pipeline vermelho. |
| T6 | P2 | **Fim da migração**: converter as telas restantes, remover `allowJs`, ativar `noUncheckedIndexedAccess`, proibir `any` (`@typescript-eslint/no-explicit-any: error`). Testes também em `.ts`. | Pós-MVP | Zero `.js`/`.jsx` em `src/` e `tests/` (exceto configs). |

---

## Backlog futuro (pós-lançamento)

- Multi-empresa (várias construtoras/imobiliárias, isolamento por `tenant_id`).
- Modo offline completo do vistoriador (IndexedDB + sincronização).
- Assinatura digital do relatório pelo cliente (aceite com registro de IP/data) ou integração ICP-Brasil.
- Checklist configurável por tipo de imóvel/empreendimento (cômodos e itens hoje fixos no código).
- Comparação entre vistorias (entrada × saída) com destaque das diferenças.
- Análise das fotos por IA (detecção de trincas/infiltrações) como sugestão ao vistoriador.
- Agenda integrada (Google Calendar / ICS) e notificações por WhatsApp.
- Relatórios gerenciais (tempo médio por etapa, taxa de rejeição por vistoriador/empreendimento).

---

## Máquina de estados alvo da vistoria

```mermaid
stateDiagram-v2
    [*] --> AguardandoAgendamento: admin cria imóvel / nova vistoria
    AguardandoAgendamento --> Agendada: cliente agenda
    Agendada --> Agendada: reagendar (antes do início, com motivo)
    Agendada --> EmAndamento: vistoriador inicia
    EmAndamento --> GerandoRelatorio: vistoriador envia dados
    GerandoRelatorio --> AguardandoValidacao: PDF pronto
    GerandoRelatorio --> EmAndamento: falha na geração
    AguardandoValidacao --> Validada: cliente aprova
    AguardandoValidacao --> EmRevisao: cliente rejeita (revisões < 2)
    AguardandoValidacao --> EmAnaliseAdmin: cliente rejeita pela 3ª vez
    EmRevisao --> GerandoRelatorio: vistoriador corrige e reenvia
    EmAnaliseAdmin --> EmRevisao: admin reatribui / pede nova revisão
    EmAnaliseAdmin --> Finalizada: admin encerra com parecer
    EmAnaliseAdmin --> Cancelada: admin cancela
    Validada --> Finalizada: vistoriador finaliza
    AguardandoAgendamento --> Cancelada: admin cancela
    Agendada --> Cancelada: admin cancela
    Finalizada --> [*]
    Cancelada --> [*]
```

| Ação | Quem pode | De → Para |
|---|---|---|
| agendar | cliente dono | Aguardando Agendamento → Agendada |
| reagendar | cliente dono, vistoriador atribuído, admin | Agendada → Agendada |
| atribuir | admin | (qualquer antes de Em Andamento) |
| iniciar | vistoriador atribuído ou do pool | Agendada → Em Andamento |
| enviar relatório | vistoriador atribuído | Em Andamento / Em Revisão → Gerando Relatório |
| validar | cliente dono | Aguardando Validação → Validada |
| rejeitar | cliente dono | Aguardando Validação → Em Revisão (ou Em Análise do Admin na 3ª rejeição) |
| decidir revisão | admin | Em Análise do Admin → Em Revisão / Finalizada / Cancelada |
| finalizar | vistoriador atribuído | Validada → Finalizada |
| cancelar | admin | Aguardando Agendamento / Agendada → Cancelada |

> Como o banco será recriado do zero (DEC-4), o status passa a ser `VARCHAR` + `CHECK` (mais fácil de evoluir que um enum do Postgres) já na primeira migration.

---

## Riscos e decisões em aberto

| # | Decisão / risco | Recomendação |
|---|---|---|
| 1 | D1 mexe em login, cadastro e todos os `/me` logo no início. | Fazer D1 antes de qualquer outra tarefa da Fase 1, com testes de login dos 3 papéis como rede de segurança. |
| 2 | Banco recriado do zero (DEC-4) apaga os dados de teste atuais. | Seed com dados fictícios realistas (O1) pronto antes de recriar o banco. |
| 3 | O estado `Em Análise do Admin` (DEC-3) cria uma tela nova para o admin. | Entra no painel U6 como filtro/aba, sem tela separada. |
| 4 | Cookies `httpOnly` exigem front e back no mesmo domínio-pai (ou configuração `SameSite=None; Secure`). | Resolvido no O6: front e API no mesmo domínio, atrás do Caddy (`/api` vai para a API). |
| 5 | Custo e disponibilidade da IA (Gemini). | Manter o fallback determinístico; registrar quando ele é usado; IA nunca bloqueia o fluxo. |
| 6 | LGPD: o PDF contém dados pessoais e fotos. | Storage privado entregue só pela API com checagem de acesso; política de retenção definida com o "cliente" do produto. |
| 7a | TypeScript em paralelo às outras fases pode atrasar tarefas de produto. | Converter só o que a tarefa já reescreve; tipagem perfeita (T6) fica pós-MVP. `any` temporário é permitido com comentário `// TODO(ts)`. |
| 7 | Escopo: o projeto pode crescer demais. | Lançar após Fases 1, 2 (P0/P1) e 3 (P1); o resto entra em iterações. |

---

## Definição de "pronto para produção"

Conferido em 29/11/2026 (cada item diz o que comprova ou o que falta):

- [x] Nenhuma resposta da API expõe senha, hash, token ou erro interno. *(só `usuario.service` lê `senha_hash`; erro central sem SQL/stack; testes em usuario, sessao, erros-validacao, bugs e painel)*
- [x] Relatórios e fotos só são acessíveis por quem tem permissão. *(storage privado; arquivos-seguranca e coleta testam outro usuário → 404 e sem sessão → 401)*
- [x] Todos os fluxos dos 3 perfis funcionam ponta a ponta, cobertos por testes de integração. *(vistoria-status: fluxo completo, revisões, reagendamento, cancelamento; coleta, atribuicao, nova-vistoria; não há E2E no navegador)*
- [x] Transições de status passam exclusivamente pela máquina de estados e ficam auditadas. *(gatilho no banco recusa UPDATE de status por fora; cada transição grava `vistoria_evento`)*
- [ ] E-mails transacionais reais e recuperação de senha funcionando. *(código pronto com `EMAIL_DRIVER=smtp`; falta provedor real no deploy)*
- [x] Nenhum `alert()`, nenhuma URL `localhost` fixa, nenhuma navbar duplicada. *(teste semAlert; `localhost` só como padrão de dev em `config.ts`, o `.env` de produção define `VITE_SERVER_URL`; navbar só no AppLayout)*
- [ ] Telas principais utilizáveis em celular (375 px), Lighthouse Acessibilidade ≥ 90. *(375 px conferido no navegador; Lighthouse ainda não rodado)*
- [ ] Migrations + seed criam o ambiente do zero; CI verde; publicado na VPS com HTTPS. *(migrations do zero no CI e seed-dev testado; compose de produção pronto; falta ver o CI verde e publicar)*
- [ ] Logs estruturados, healthcheck, monitoramento de erros e backup verificados. *(pino + `/health` prontos; falta Sentry (O7) e backup (O8))*
- [x] Backend e frontend em TypeScript strict, com `typecheck` no CI. *(todo o código do app; `allowJs` desligado no front; só testes antigos em JS)*
- [x] README e documentação da API atualizados. *(README revisado; rotas em `docs/API.md`)*

---

## Checklist de acompanhamento

### Fase 0
- [x] F0.1 · [x] F0.2 · [x] F0.3 · [x] F0.4 · [x] F0.5 · [x] F0.6 · [x] F0.7 · [x] F0.8 · [x] F0.9
- Notas da execução:
  - Portas do Docker: 55432 (`db`) e 55433 (`db-test`), configuráveis por `CIVIS_DB_PORT`/`CIVIS_DB_TEST_PORT`, para não colidir com outros Postgres da máquina.
  - Migrations com runner próprio (`backend/scripts/migrate.js`, só usa `postgres`), em vez de node-pg-migrate/dbmate. `script.sql` foi removido; `0001_baseline.sql` é a nova fonte e já usa `status` VARCHAR + CHECK.
  - B1 e B2 foram corrigidos junto com o F0.5, porque o ESLint (`no-undef`) bloqueava o lint. Cada um tem teste.
  - Ficou para depois: `react-input-mask-next` (alpha) continua no projeto e entra na Fase 3 com os formulários (react-hook-form). Os 2 warnings de `react-hooks/exhaustive-deps` (Navbar, AgendarVistoria) também ficam para a Fase 3.
  - As páginas OFF foram para `frontend/src/_arquivadas/` e saíram do router e do menu ("Histórico" do vistoriador). Na Fase 3 (U8), `MeuImovel`, `MinhasVistorias` e `ImovelDetalhado` foram apagadas: eram protótipos com dados fixos e a Home do cliente já cobre o que mostravam.

### Fase 1
- [x] D1
- [x] S1 · [x] S2 · [x] S3 · [x] S4 · [x] S5 · [x] S6 · [x] S7 · [x] S8 · [x] S9 · [x] S10 · [x] S11 · [x] S12
- [x] B1 · [x] B2 · [x] B3 · [x] B4 · [x] B5 · [x] B6 · [x] B7 · [x] B8 · [x] B9 · [x] B10 · [x] B11 · [x] B12 · [x] B13 · [x] B14

- Notas do D1:
  - Migration `0002_usuario_unificado.sql`: tabela `usuario`; `cliente.idcliente` e `funcionario.id` passam a ser o `usuario.id` (FK 1:1, `ON DELETE CASCADE`); `administrador` e `vistoriador` removidas; `vistoria.idvistoriador` referencia `funcionario`. Os nomes de coluna dos perfis foram mantidos para não quebrar os JOINs; padronizar fica para a Fase 2.
  - JWT agora é `{ sub: usuario.id, papel }`. Tokens antigos são recusados (401) e o `apiFetch` do frontend limpa a sessão e manda para o login.
  - Contrato da API mantido: login devolve `usuario.{id, tipo, cargo, nome, email}` e funcionário continua com `cargo` (derivado do papel). O frontend não precisou mudar.
  - Trocar o `cargo` em `PUT /funcionarios/:id` muda o papel (substitui o antigo `atualizarCargo`). `DELETE /vistoriadores/:id` e `/administradores` saíram.
  - Usuário com `ativo = false` não faz login (403). Ainda não há tela para desativar; isso entra com o painel do admin.
  - Em TypeScript (DEC-5): `domain/papel`, `domain/erros`, `config/transacao`, os services `usuario`, `auth`, `cliente`, `funcionario` e `vistoriador`, `auth.controller`, os middlewares `auth` e `role`, o seed e os testes novos. Os controllers de cliente e funcionário seguem em JS até o S1/S2.
  - Testes: `tests/setup.ts` registra o hook CJS do `tsx` para os `require()` dos `.js` acharem os `.ts` (sai no fim do T3).
  - S6 (e-mail único) foi resolvido junto, pela constraint e pela tradução do erro para 409.
- Notas de S1, S7 e S9:
  - **S1:** o hash já não saía depois do D1 (a senha mora em `usuario` e os perfis usam listas explícitas de colunas). Os `SELECT *` que sobraram são de empreendimento, imóvel e vistoria, sem dados sensíveis. Há teste garantindo que nenhuma listagem contém `senha`.
  - **S7:** `AppError` + handler central (`middlewares/erro.middleware.ts`) com `X-Request-Id`. Erros de Postgres (único, FK, formato), JSON malformado e multer viram 4xx; o resto vira 500 genérico com o `requestId` (o detalhe só vai para o log). O campo `detalhes` foi removido de todas as respostas.
  - **S9:** zod 4. A política de senha (mín. 8, letra + número) vale para cadastro, troca de senha e funcionários. Exclusões exigem `confirmacao: "SIM"` validado. O `numeric.middleware` saiu: ids inválidos agora dão 400.
  - **Todos os controllers em TypeScript** (T3 avançou): `auth`, `cliente`, `funcionario`, `vistoriador`, `vistoria`, `imovel`, `empreendimento` e `relatorio`. Os services de vistoria, imóvel, empreendimento e relatório seguem em JS até a Fase 2.
  - Efeito visível no frontend: CPF e telefone aparecem sem máscara nas telas que não formatam a exibição (a lista de clientes já formata), até o U5.
- Notas do S5:
  - Migration `0003_sessao.sql`. Access token JWT `{ sub, sid }` de 15 min no cookie `civis_at` (path `/api`); refresh opaco de 7 dias no cookie `civis_rt` (path `/api/auth`), guardado como SHA-256 e **rotacionado** a cada `/auth/refresh`. Os dois cookies são `httpOnly` e `SameSite=Strict` (`Secure` em produção).
  - O `auth.middleware` consulta a sessão e o papel no banco a cada requisição, então a revogação é **imediata** (melhor que os 15 min do critério). Revogam sessões: logout; troca de senha (mantém a sessão atual); senha redefinida pelo admin; mudança de papel; exclusão (cascade); `ativo = false`.
  - CORS restrito a `CORS_ORIGIN` com credenciais (adianta parte do S4). Variáveis novas no `example.env`; `JWT_EXPIRES_IN` deixou de existir.
  - Frontend: `apiFetch` envia os cookies e, em 401, renova uma vez e repete (renovações simultâneas são compartilhadas). Os botões "Sair" chamam `POST /auth/logout`. As 13 chamadas `fetch` diretas ganharam `credentials: "include"` (convertê-las para `apiFetch` continua no B3).
  - Corrigido junto: recarregar uma página protegida mandava para o login (o `App.jsx` lia o usuário num `useEffect`, depois do primeiro redirecionamento).
  - Verificado no navegador (front em :5173, API em :3001): login pela tela, recarregar `/clientes`, tela com `fetch` direto, refresh e "Sair".
  - Ainda não há detecção de reuso de refresh roubado (o antigo só deixa de valer); fica para o backlog de segurança.
- Notas de S2, S3 e S4:
  - **S2:** migration `0004_relatorio_privado.sql` renomeia `relatorio_url` → `relatorio_arquivo` (chave no storage). PDF gerado só em memória, chave `relatorios/vistoria-<id>/<uuid>.pdf`, upload com checagem da resposta. `services/storage.service.ts` grava em disco (`backend/storage/`, depois configurável por `STORAGE_DIR`). `GET /vistorias/:id/relatorio` confere o acesso (mesma regra do detalhe da vistoria) e envia o PDF. A API devolve `relatorio_url` como caminho protegido (`/vistorias/:id/relatorio`); o frontend monta o endereço com `urlDaApi()`. `express.static('/relatorios')` e a pasta saíram. O admin não define mais `relatorio_url` à mão.
  - **S3:** `utils/upload.ts` único: só JPEG/PNG/WebP, checagem de *magic bytes* própria (sem `file-type`, que é só ESM), nome UUID com extensão pelo tipo, limites (avatar 5 MB, empreendimento 10 MB, fotos da vistoria 10 MB cada, até 10 por cômodo e 30 no total). O relatório usa `upload.fields()` com os cômodos conhecidos. Arquivo recusado é apagado. Os `<input type="file">` aceitam só esses formatos.
  - **S4:** `helmet` (CSP `default-src 'none'`, CORP `same-site` para o front exibir `/uploads`), sem `X-Powered-By`, rate limit no login (5 falhas/15 min por IP+e-mail), no cadastro público (10/h por IP) e no refresh. Limites ajustáveis por env. O CORS restrito já tinha entrado no S5.
  - Rotas de cliente, funcionário, empreendimento e relatório passaram para TS.
  - Verificado no navegador: link "Visualizar Relatório" aponta para a API, o PDF chega com sessão (200, `%PDF`), sem sessão dá 401, `/relatorios/*` dá 404 e as imagens de `/uploads` continuam carregando no front.
- Notas de S8 e S10:
  - **S8:** o admin não exclui nem rebaixa a própria conta (409 `ACAO_SOBRE_SI_MESMO`), e o último admin ativo não pode ser excluído nem rebaixado (409 `ULTIMO_ADMIN`). A checagem trava as linhas dos admins na transação (`SELECT ... FOR UPDATE`), então duas remoções simultâneas não deixam o sistema sem admin. A rota duplicada `DELETE /administradores/:id` já não existia desde o D1 (há teste garantindo 404). `npm run seed:admin` (`src/cli/seed-admin.ts`, também em `dist/` para produção via `seed:admin:prod`) cria o primeiro admin a partir de `ADMIN_NOME/EMAIL/CPF/SENHA`, com a mesma validação do cadastro, e não faz nada se já existe admin.
  - **S10:** `config/env.ts` valida o env com zod antes de carregar o app (`server.js`): `DATABASE_URL` postgres, `JWT_SECRET` ≥ 32, números e opções válidos, `CORS_ORIGIN` obrigatório e `COOKIE_SECURE` ≠ false em produção. Variável vazia conta como ausente. Sem `GEMINI_API_KEY` só avisa (fallback sem IA). Lista todas as variáveis com problema e encerra com código 1. Os módulos continuam lendo `process.env`.
  - Verificado rodando `node dist/server.js`: sem env lista `DATABASE_URL` e `JWT_SECRET`; com env válido sobe normalmente.
  - Atenção: um `.env` com `JWT_SECRET` curto (como o antigo `sua_chave_jwt`) agora impede o servidor de subir; gere uma chave nova.
- Notas de B3–B14:
  - **B3:** nenhuma tela usa mais `fetch` direto (login, cadastro, editar cliente/funcionário, relatório e as telas removidas/reescritas). O campo legado `error` saiu das respostas e do `mensagemDeErro`; o 401/403 do `role.middleware` também passou para o formato `{ erro: { codigo, mensagem } }`.
  - **B4:** `NovaVistoria` removida (rota, card da Home e links). Criar vistoria para imóvel existente fica no F4.
  - **B5:** lista de clientes usa `idcliente` (editar e excluir).
  - **B6:** `GET` e `DELETE /imoveis/:id` (admin). A exclusão apaga junto as vistorias que ainda não começaram e responde 409 `IMOVEL_COM_HISTORICO` se houver vistoria em andamento, realizada ou com relatório. Soft delete continua na Fase 2. A tela `EditarImovel`, que só mexia num mock do `localStorage`, agora usa a API (editar e excluir).
  - **B7:** `VistoriasAgendadas` virou a listagem de vistorias do admin (`GET /vistorias` agora traz cliente, imóvel, empreendimento e vistoriador, sem a chave do storage) com filtro por status e link para os detalhes. Item "Vistorias" no menu do admin. Painel completo com KPIs, busca e paginação continua no U6.
  - **B8:** `EditarCliente`, `EditarFuncionario`, `EditarImovel`, `VistoriasAgendadas`, `SolicitarNovaVistoria` e `IniciarVistoriaDetalhesPage` usam a `Navbar` (o "Sair" encerra a sessão no servidor).
  - **B9:** imports `Home.css` corrigidos. `npm run check:imports` (`frontend/scripts/checar-imports.mjs`) confere a caixa de todo import relativo e roda antes do `vite build`, então o build quebra no Windows também, como quebraria no Linux.
  - **B10:** `src/rotas.js` centraliza os endereços (App.jsx e menus usam as constantes). O teste `src/rotas.test.js` lê todo `navigate(...)`/`to=` do código e falha se algum apontar para rota inexistente ou de outro papel; ele achou 18 links quebrados (`/home-cliente`, `/minhas-vistorias`, `/meus-imoveis`, `/nova-vistoria`...). Os demais links continuam como texto, protegidos pelo teste.
  - **B11:** a checagem do upload já tinha entrado no S2; agora, se o storage falhar, a API responde 502 `STORAGE_INDISPONIVEL` e a vistoria continua "Em Andamento".
  - **B12:** a data do relatório é o `datahorainicio` da vistoria. Assinatura opcional do vistoriador: migration `0005_assinatura_vistoriador.sql` (imagem no banco, não em `/uploads`, que é público), `GET/PUT/DELETE /funcionarios/me/assinatura` (só vistoriador, PNG/JPEG até 1 MB) e card "Assinatura" no perfil do vistoriador. Fotos do relatório passaram a aceitar só JPEG/PNG (o PDFKit não desenha WebP e as fotos sumiam do PDF sem aviso).
  - **B13:** o servidor sobe antes do e-mail; se o Ethereal falhar, só o envio fica indisponível (erro claro em vez de travar).
  - **B14:** coberto pelo S9 + `COALESCE`; testes garantem que editar só o nome não apaga telefone e que campo vazio não altera. O `PUT /clientes/:id` do admin passou a aceitar redefinir a senha (o formulário pedia e o backend ignorava).
  - Testes: `backend/tests/bugs.test.ts` (17 novos, 111 no total) e `frontend/src/rotas.test.js` (16 no total).
  - Verificado no navegador: lista de vistorias e detalhes como admin, editar cliente (id certo, telefone salvo), admin tentando se rebaixar (mensagem do S8), editar imóvel (salva e a exclusão é bloqueada com vistoria em andamento), assinatura enviada e exibida no perfil do vistoriador, navbar padrão nas telas do vistoriador e do cliente.
- Notas de S11 e S12 (adiantados a pedido, apesar de pós-MVP):
  - **S11:** migration `0006_lgpd.sql` (`cliente.termos_aceitos_em`, `termos_versao`, `anonimizado_em`). O cadastro público exige `aceiteTermos: true` (checkbox com links para `/termos` e `/privacidade`, páginas públicas novas); cliente criado pelo admin fica sem aceite (base legal: contrato com a construtora). `TERMOS_VERSAO` em `backend/src/domain/lgpd.ts` e `frontend/src/utils/lgpd.js`. `GET /clientes/me/dados` devolve um JSON (perfil, imóveis, vistorias, sessões) como anexo; `DELETE /clientes/me` exige senha + "EXCLUIR": sem vistorias apaga, com vistorias concluídas anonimiza (nome, CPF `anon-<id>`, telefone, foto, e-mail, senha, `ativo = false`, sessões revogadas) e some da listagem do admin, com vistoria agendada/em curso responde 409 `VISTORIA_EM_ABERTO`. Card "Privacidade e dados" no perfil do cliente. CPF mascarado nas listagens de clientes e funcionários e no detalhe da vistoria visto pelo vistoriador.
  - **S12:** `schemas.relatorioGeracao` valida os cômodos (só os 5 conhecidos, quantidade 0–50, estados da lista, observações até 2000 caracteres → 400). `domain/textoIA.ts` limpa o texto antes do prompt (caracteres invisíveis, marcadores como ``` e `<|...|>`, linhas com instruções óbvias viram `[trecho removido]`, corte no limite); o PDF usa o texto original. O prompt delimita os dados e manda ignorar instruções dentro deles. A resposta da IA é recusada se a severidade sair de 0–3 ou o formato não bater, e textos/listas longos são cortados. O nome do vistoriador deixou de ir para a IA (minimização).
  - Pendente: textos legais são modelo (preencher empresa, contato do encarregado e prazo de retenção, revisar com jurídico); clientes criados pelo admin ainda não aceitam os termos no primeiro acesso.
  - Testes: `backend/tests/lgpd-ia.test.ts` (21 novos, 132 no total). Verificado no navegador: cadastro com o checkbox, download dos dados, exclusão da conta (sai e some do banco), lista de clientes com CPF mascarado e página de privacidade.

### Fase 2
- [x] D2 · [x] D3 · [x] D4 · [x] D5 · [ ] D6
- [x] F1 · [x] F2 · [x] F3 · [x] F4 · [x] F5 · [ ] F6 · [x] F7 · [x] F8

- Notas do R2:
  - Migration `0013_relatorio_job.sql`: fila em tabela (`relatorio_job`: tipo `gerar`/`regerar`, status `pendente → processando → concluido/erro`, tentativas, erro), com índice único parcial (um job ativo por vistoria). Sem `pg-boss`: o worker roda no próprio processo da API (`processarFila`), acordado logo após cada pedido e a cada 5 s pelo `server.js`; pega jobs com `FOR UPDATE SKIP LOCKED` (várias instâncias não disputam) e recupera jobs parados em "processando" há mais de 10 min (processo caiu no meio).
  - `POST /relatorio/gerar` grava dados e fotos (D3) e responde **202** na hora; o worker gera o PDF, salva a versão e faz a transição (o e-mail "relatório pronto" sai daí). Regerar (admin) também é 202. Envio com geração em andamento → 409 `RELATORIO_EM_GERACAO`. Se a vistoria mudou antes do worker, o job termina em `erro` sem mexer em nada; falha de storage (B11) também vira `erro` com a vistoria intacta.
  - O status `Gerando Relatório` do diagrama não foi criado: a vistoria fica em "Em Andamento"/"Em Revisão" até o PDF ficar pronto, e o "gerando" aparece pela fila. `GET /vistorias/:id` devolve `geracao` (último job).
  - Telas: componente `AvisoGeracao` ("Gerando o relatório...", com recarga a cada 2 s, ou o erro da última geração) no detalhe do vistoriador e no do admin/cliente; o envio do formulário vai direto para o detalhe da vistoria; "Regerar relatório" some enquanto há geração.
  - Testes: helper `tests/helpers/relatorio.ts` (`aguardarGeracao`) e 4 novos em `relatorio-dados.test.ts` (resposta < 1 s, 409, job travado, vistoria que mudou); os testes que geravam relatório passaram a esperar a fila (217 no total). Verificado no navegador: admin regera, aviso aparece e some sozinho com a versão nova.

- Notas de E1, E2 e E3:
  - **E1:** `services/email.service.ts` substitui `enviarEmail.js` (que nunca era chamado). `EMAIL_DRIVER`: `smtp` (produção; Resend, SES etc. via SMTP: `SMTP_HOST/PORT/SECURE/USER/PASS`, `EMAIL_FROM`), `ethereal` (padrão em dev, link no log) ou `log` (padrão nos testes; em dev imprime o texto com os links no console). Em produção o `env.ts` exige `smtp` e `APP_URL` (base dos links). Templates HTML + texto em `src/emails/templates.ts`, com tudo escapado. Envio em segundo plano (`emSegundoPlano`): falha só vai para o log, nunca desfaz nem atrasa a ação; o conteúdo não é logado em produção.
  - **E2:** `services/notificacao.service.ts`, chamado pela máquina de estados **depois do commit** (`transicionar`) e na criação de vistoria: criada → cliente (agendar); agendada → cliente + vistoriador; reagendada → o outro participante, com o motivo; atribuída → vistoriador; relatório pronto → cliente; validado → vistoriador; rejeitado → vistoriador (ou todos os admins ativos quando as revisões acabam); nova revisão pelo admin → vistoriador; cancelada → cliente + vistoriador; finalizada/encerrada → cliente. Usuário inativo/excluído não recebe. **Lembrete 24 h antes:** `enviarLembretes()` a cada 15 min no `server.js`, marca `vistoria.lembrete_enviado_em` antes de enviar (sem duplicar com várias instâncias); reagendar zera a marca (migration `0012_email_senha.sql`).
  - **E3:** `POST /auth/esqueci-senha` (resposta sempre igual, exista ou não o e-mail; limite de 5/h por IP + e-mail, `RATE_LIMIT_SENHA_MAX`) e `POST /auth/redefinir-senha`. Token de 32 bytes só no e-mail; no banco, o SHA-256 (`redefinicao_senha`), uso único, 1 h, pedido novo invalida os anteriores, redefinir encerra todas as sessões; excluído/inativo não recebe. Telas `/esqueci-senha` e `/redefinir-senha?token=` (link "Esqueci minha senha" no login).
  - Teste: estado da caixa de saída em `globalThis` (o app via `require` e o teste via `import` carregam cópias diferentes do módulo).
  - Pendente: E4/E5 (verificação de e-mail, convite do funcionário) continuam P2. O e-mail de "relatório pronto" não leva o PDF anexo (o link exige login, de propósito).
  - Testes: `backend/tests/email-senha.test.ts` (11 novos) + 1 no `admin-env.test.ts` (213 no total). Verificado no navegador: pedido pela tela, link do log, nova senha e login com ela.

- Notas de D3, D4 e R1:
  - Migration `0011_dados_vistoria_relatorio.sql`: tabelas `vistoria_comodo` (quantidade, `estados` JSONB por item, observações), `vistoria_foto` (chave no storage privado) e `relatorio` (versão, chave, SHA-256, `gerado_por_ia`, quem gerou). PDFs anteriores viram a versão 1 (sem hash). `relatoriotecnico` saiu.
  - **D3:** `relatorio.service` reescrito em TS. `POST /relatorio/gerar` grava o formulário e envia as fotos ao storage (`fotos/vistoria-<id>/<uuid>`), e só então monta o PDF **a partir do banco**. Na revisão, o cômodo enviado sem fotos mantém as fotos já gravadas (não precisa reenviar tudo). `POST /vistorias/:id/relatorio/regerar` (admin) gera uma versão nova a partir dos dados gravados, sem mudar o status (`Aguardando Validação`, `Validada`, `Finalizada` ou `Em Análise do Admin`), com evento `regerarRelatorio` no histórico; sem dados gravados → 409 `SEM_DADOS`. `storage.ler()` novo.
  - **D4:** `imovel.vistoriasrealizadas` saiu e é calculada (vistorias finalizadas). `condicoesclimaticas` e `imprevistos` passaram a ser usadas: a tela "Iniciar vistoria" já tinha esses campos (e "Observações gerais"), mas eles ficavam só no navegador; agora vão no envio do relatório (`dadosGerais`, validados no schema), são gravados na vistoria e aparecem no PDF (e, limpos, no contexto da IA).
  - **R1:** a versão nasce na mesma transação da mudança de status (`transicionar` ganhou o gancho `depois`). `GET /vistorias/:id/relatorios` lista as versões (atual primeiro) e `GET /vistorias/:id/relatorio?versao=N` entrega uma anterior, com a mesma regra de acesso. Tela de detalhe: "Versões do relatório" (links, data, IA ou não, início do hash) e botão "Regerar relatório" para o admin.
  - Pendente: fotos substituídas ficam órfãs no storage (limpeza entra com a política de retenção); remover uma foto específica entra no U9.
  - Testes: `backend/tests/relatorio-dados.test.ts` (7 novos, 201 no total). Verificado no navegador: relatório gerado com dados gerais, admin regera (versão 2 atual, versão 1 baixável) e histórico com "Relatório regerado".

- Notas do D2:
  - Migration `0010_soft_delete.sql`: `excluido_em` em `usuario`, `empreendimento` e `imovel`. As FKs `imovel → empreendimento/cliente` e `vistoria → cliente/imovel/funcionario` passaram de `CASCADE`/`SET NULL` para `RESTRICT`: nada some mais em cascata nem deixa vistoria sem dono.
  - **Cliente** (admin): 409 `VISTORIA_EM_ABERTO` se há vistoria não finalizada/cancelada; senão `ativo = false`, `excluido_em`, sessões revogadas. **Funcionário**: além das regras do S8, 409 se tem vistoria em aberto atribuída (reatribuir antes pelo F5). **Empreendimento**: 409 `EMPREENDIMENTO_COM_IMOVEIS` se há imóveis ativos. **Imóvel**: 409 se há vistoria já iniciada e não concluída; as que não começaram são canceladas com evento "Imóvel excluído." (substitui o `IMOVEL_COM_HISTORICO` do B6).
  - Excluídos somem das listagens e das buscas por id do admin (404), do "meus imóveis" do cliente e do login (403); não podem receber imóvel nem atribuição. As vistorias antigas continuam no detalhe, nas listas e no histórico com os nomes.
  - LGPD (S11): a exclusão física da própria conta só acontece sem vistorias **e** sem imóveis; senão anonimiza.
  - Limitação: e-mail e CPF de um excluído continuam reservados (cadastrar de novo dá 409). Reativar pelo admin fica para o painel (U6).
  - Testes: `backend/tests/soft-delete.test.ts` (7 novos, 194 no total); B6 e o teste de exclusão de cliente atualizados para a exclusão lógica. Não verificado no navegador (as telas chamam os mesmos endpoints).

- Notas do F8:
  - **Sem vínculo automático por CPF:** a conta do cliente cadastrado pela construtora já existe (CPF único). "Vincular" um cadastro público a ela só pelo CPF deixaria quem sabe o CPF de alguém tomar a conta dessa pessoa. Por isso o cadastro público com CPF já usado responde 409 `CPF_EM_USO` com uma mensagem que explica como entrar na conta existente (e-mail informado à construtora; a construtora redefine a senha). Um vínculo seguro depende de confirmar o e-mail (E3/E4/E5).
  - Home do cliente sem imóveis mostra "Seu cadastro está pronto" com os próximos passos (a construtora cadastra o imóvel no CPF → agendar → validar) em vez de uma lista vazia; a paginação falsa some nesse caso.
  - Teste: `usuario.test.ts` confere o código e a mensagem. Verificado no navegador: cadastro de um cliente novo e a Home com as boas-vindas.

- Notas do F4:
  - Migration `0009_tipo_vistoria.sql`: `vistoria.tipo` (`entrega`, `periodica`, `saida`, padrão `entrega`) e o índice único parcial `vistoria_uma_aberta_por_imovel` (uma vistoria não finalizada/cancelada por imóvel). `criarVistoria` confere antes e responde 409 `VISTORIA_EM_ABERTO`; o índice cobre requisições simultâneas (o handler de erros traduz a violação para o mesmo código).
  - `POST /vistorias` (admin, qualquer tipo, qualquer imóvel) e `POST /vistorias/solicitar` (cliente, só `periodica`/`saida`, só imóvel próprio — outro → 404). Ambos travam o imóvel (`FOR UPDATE`), nascem em `Aguardando Agendamento` para o cliente do imóvel e gravam o evento `criar` com o motivo. O cadastro do imóvel continua criando a vistoria de entrega.
  - `GET /imoveis/:id/vistorias` (admin) lista todas as vistorias do imóvel. As listagens trazem `tipo`; "meus imóveis" (`/imoveis/me`) e `/imoveis/todos` trazem a vistoria mais recente (por id), `tipo_vistoria` e `total_vistorias`.
  - Telas: "Editar Imóvel" (admin) mostra as vistorias do imóvel com link para o detalhe e o formulário "Nova vistoria" (some quando há vistoria em aberto); cliente tem "Nova Vistoria" no menu (`/solicitar-vistoria`), que lista só imóveis sem vistoria em aberto e leva ao agendamento; o tipo aparece no detalhe, na lista do admin e no agendamento. `utils/tipoVistoria.js` concentra os rótulos.
  - Corrigido junto: a lista de agendamento do cliente mostrava "Bloco , Nº " vazio (a consulta não trazia bloco e número).
  - Testes: `backend/tests/nova-vistoria.test.ts` (11 novos, 187 no total) e `frontend/src/utils/tipoVistoria.test.js`. Verificado no navegador: cliente solicita vistoria de saída e a agenda; admin vê as duas vistorias do imóvel e o aviso de vistoria em aberto.

- Notas do F5:
  - Ação `atribuir` na máquina de estados (admin, de `Aguardando Agendamento` ou `Agendada`, status não muda, observação opcional, evento no histórico). `PUT /vistorias/:id/atribuir` com `idvistoriador` (ou `null` para devolver ao pool); vistoriador inexistente/inativo → 400, mesmo vistoriador → 409 `SEM_MUDANCA`.
  - **Conflito de horário:** o mesmo vistoriador não pode ter duas vistorias `Agendada`/`Em Andamento` a menos de 2 h (`CONFLITO_DE_HORARIO`, 409). Conferido ao atribuir, ao agendar e ao reagendar (quando já há vistoriador), dentro da transação da máquina (`transicionar` ganhou o gancho `conferir`) e com `pg_advisory_xact_lock` por vistoriador, para duas atribuições simultâneas não passarem juntas. Iniciar a partir do pool não confere (a vistoria começa na hora).
  - Pool: a listagem `/vistorias/disponiveis` já filtrava `idvistoriador IS NULL`; agora há teste garantindo que a vistoria atribuída some para os outros e que só o atribuído a inicia.
  - Telas: painel "Vistoriador responsável" no detalhe do admin (aparece quando a API oferece `atribuir`); a lista de vistorias do admin mostra "Pool (sem vistoriador)"; o histórico não repete o status quando ele não muda.
  - Testes: `backend/tests/atribuicao.test.ts` (12 novos, 176 no total). Verificado no navegador: atribuição pelo admin e evento no histórico.

- Notas de F2 e F3:
  - Migration `0008_revisao_reagendamento.sql`: status novos `Em Revisão` e `Em Análise do Admin`, coluna `vistoria.revisoes`; `Vistoria Rejeitada` e `Vistoria Reagendada` saem do CHECK (linhas antigas convertidas, com evento no histórico).
  - **F2:** `rejeitar` exige motivo e soma 1 em `revisoes`; até `MAX_REVISOES` (env, padrão 2, validado no `env.ts`) vai para `Em Revisão`, depois para `Em Análise do Admin`. Destino calculado pela própria máquina (`para` pode ser função). `gerarRelatorio` aceita `Em Revisão` (o PDF novo substitui o anterior; versões ficam para o R1). O detalhe traz `motivo_revisao` (último motivo de rejeição/pedido de revisão). Decisões do admin: `PUT /vistorias/:id/pedir-revisao` (motivo, `idvistoriador` opcional para reatribuir — valida que é vistoriador ativo), `PUT /vistorias/:id/encerrar` (parecer) e `cancelar` (agora também a partir da análise).
  - **F3:** `PUT /vistorias/:id/reagendar` liberado para cliente dono, vistoriador da vistoria e admin; só `Agendada → Agendada`, data futura e motivo obrigatório. `PUT /reagendar` em `Aguardando Validação` → 409 (critério do Planning).
  - Telas: Validar Vistoria tem o campo do motivo (botão Rejeitar só habilita com ele) e diz para onde a vistoria foi; tela do vistoriador mostra "Correção pedida" e o botão "Corrigir Relatório"; Home do vistoriador põe as vistorias em revisão no topo; detalhe do admin tem o painel "Análise do administrador" (parecer, troca de vistoriador, devolver/encerrar); Home do admin avisa quantas vistorias aguardam análise e abre a lista já filtrada; "Reagendar Vistoria" do cliente lista as agendadas e pede o motivo.
  - Pendente: a "notificação" da 3ª rejeição e do reagendamento é só na tela (aviso na Home do admin); e-mail entra no E2. Reagendar pelo vistoriador/admin está na API, sem botão próprio ainda.
  - Testes: 11 novos em `vistoria-status.test.ts` (164 no total). Verificado no navegador: cliente rejeita com motivo, vistoriador vê a correção pedida e consegue editar, 3ª rejeição gera o aviso na Home do admin, painel de análise devolve para revisão.
- Notas de F1, D5 e F7:
  - **F1:** `backend/src/domain/vistoriaStatus.ts` tem a tabela `TRANSICOES` (ação → papéis, responsável, status de origem, destino e se exige motivo) e funções puras (`verificarTransicao`, `acoesDisponiveis`). `services/transicao.service.ts` aplica a regra com `SELECT ... FOR UPDATE`, muda o status e grava o evento na mesma transação. Erros: 404 se não existe ou o usuário não é o responsável (não revela a vistoria), 403 se o papel não pode, 409 `TRANSICAO_INVALIDA` se o status não permite. Agendar, reagendar, iniciar, gerar relatório, validar, rejeitar, finalizar e cancelar passam por ela; o relatório confere a transição antes de chamar IA/PDF. `PUT /vistorias/:id` (admin) não aceita mais `status` (400). `GET /vistorias/:id` devolve `acoes` para a tela mostrar só os botões válidos.
  - Comportamento mantido até as próximas tarefas: `reagendar` agora só sai de `Rejeitada` (antes aceitava também `Aguardando Validação`, que pulava a validação); a tela "Reagendar Vistoria" lista as vistorias rejeitadas. F2 refaz a rejeição (motivo obrigatório, `Em Revisão`, limite de revisões), F3 troca o reagendamento por "Agendada → Agendada com motivo" e F5 adiciona a atribuição pelo admin — todos mudam só a tabela e as telas.
  - **D5:** migration `0007_vistoria_evento.sql`: tabela `vistoria_evento` (ação, status de/para, usuário, papel, motivo, data), evento `importar` para as vistorias que já existiam e evento `criar` na criação do imóvel. Um gatilho recusa `UPDATE` de status sem a marca `civis.transicao` posta pela máquina (migrations futuras que corrijam status precisam de `set_config('civis.transicao','on',true)`). `GET /vistorias/:id/eventos` com a mesma regra de acesso do detalhe. Componente `HistoricoVistoria` nas telas de detalhe (admin/cliente) e do vistoriador.
  - **F7** (adiantado, era P2): status `Vistoria Cancelada` no CHECK, `PUT /vistorias/:id/cancelar` (admin, motivo obrigatório, só antes do início) e botão "Cancelar vistoria" no detalhe do admin.
  - Rejeição aceita `motivo` opcional (a tela pergunta); fica no histórico.
  - Testes: `backend/tests/vistoria-status.test.ts` (21 novos, 153 no total): cada ação × cada status × cada papel, fluxo completo pela API com o histórico esperado, 409/404/403, PUT do admin sem status, gatilho do banco e cancelamento. Verificado no navegador: histórico e cancelamento como admin.
- [x] R1 · [x] R2 · [ ] R3 · [x] R4 · [ ] R5
- [x] E1 · [x] E2 · [x] E3 · [ ] E4 · [ ] E5 · [ ] E6

### Fase 3
- [x] U1 · [x] U2 · [x] U3 · [x] U4 · [x] U5 · [x] U6 · [x] U7 · [x] U8 · [x] U9 · [x] U10 · [ ] U11 · [ ] U12 · [ ] U13 · [ ] U14

- Notas do U1:
  - **Feito:** `src/ui/` em TypeScript: `tokens.css` (cores da marca e de estado com contraste AA, tipografia, espaço de 4 px, raio, sombra e foco visível), `ui.css` (só tokens) e os componentes `Button` (variantes), `Badge`/`StatusBadge` (cor por status da vistoria, tabela única em `statusVistoria.ts`, mesmos status do backend), `Card`, `PageHeader`, `EmptyState`, `ConfirmDialog` (Esc/clique fora cancelam, foco no Cancelar, opção de digitar o nome para liberar exclusões destrutivas, U3) e `ToastProvider`/`useToast` (envolve o app em `main.jsx`). Os testes do front passaram a aceitar `.ts/.tsx`.
  - **Primeiro uso:** no detalhe da vistoria, o status usa `StatusBadge` e "Cancelar vistoria" troca `prompt` + `alert` por `ConfirmDialog` com campo de motivo + toast. Verificado no navegador.
  - **Fechamento:** todas as folhas e telas foram para os tokens (com o U2). Tokens novos para as cores da marca que só a página inicial, a navbar e o login usavam (`--cor-destaque`, `--cor-marca-noite`, `--cor-marca-ceu`, `--cor-marca-sol`, `--cor-sobreposicao`); sombras e anéis de foco viraram `--sombra-*`/`--foco`. Borda vermelha de campo inválido saiu do `style={{}}` e virou `aria-invalid` + CSS (melhor para leitor de tela). Botões feitos à mão (detalhe da vistoria, coleta de dados, versões do relatório) passaram a ser `.ui-botao`.
  - Componentes novos em `ui/campos.tsx`: `Input`, `Select`, `Textarea` (rótulo ligado por `htmlFor`, dica e erro por `aria-describedby`, `aria-invalid`), `Table` (vira cards no celular com o título da coluna como rótulo) e `Skeleton` (respeita `prefers-reduced-motion`). O `ConfirmDialog` faz o papel de `Modal`.
  - Critério testado em `layout/cssOrcamento.test.js`: nenhuma cor fixa (hex/rgba) fora de `ui/tokens.css` e nenhuma em `style={{}}`; só sobraram dois `style` dinâmicos (imagem de fundo do empreendimento e largura da barra de progresso).
  - Ressalva: ainda há medidas em px (≈200) nas folhas da coleta de dados, do relatório e da página inicial. As duas primeiras serão substituídas no U7/U9 (detalhe unificado e vistoriador em campo); converter agora seria retrabalho.
  - Testes: `ui/campos.test.tsx` (6) e os de cor no `cssOrcamento.test.js`. 63 testes no front.
  - Testes: `src/ui/ui.test.tsx` (9 novos, 27 no front).
  - Atenção: depois de `npm install`/`npm audit fix` no front, reinicie o `npm run dev` (o Vite em execução perde os próprios arquivos e a tela fica em branco).
- Notas do U3:
  - `ui/avisos.ts`: `avisar.sucesso/erro/info(msg)` (toasts) e `await confirmar(texto | { titulo, mensagem, textoConfirmar, perigoso, digitarParaConfirmar })` (abre o `ConfirmDialog` e resolve `true`/`false`). O `AvisosHost` (montado pelo `ToastProvider`) liga as duas à tela; várias confirmações seguidas entram em fila e aparecem uma de cada vez. Dá para chamar de qualquer função, sem hook, então a troca nas 31 telas foi de uma linha por chamada.
  - Todos os `alert()`, `window.confirm()` e `prompt()` saíram das telas. Sucesso vira toast verde, erro e validação vermelho, "Sessão expirada" e "Sem alterações" azul (info).
  - Exclusão de cliente e de funcionário: as duas perguntas antigas (`confirm` + digitar "SIM") viraram um diálogo só, que pede o nome da pessoa para liberar o botão. O backend continua recebendo `confirmacao: "SIM"`.
  - Geração do relatório: a lista de campos em branco aparece no diálogo (com quebras de linha) e o botão diz "Gerar mesmo assim".
  - `_arquivadas/` ficou de fora (não entra no build nem no lint).
  - Testes: `ui.test.tsx` (+5: tipos de toast, confirmar/cancelar, fila, nome digitado, sem provider) e `semAlert.test.ts`, que lê o texto de todo o `src/` e falha se alguém voltar a usar `alert(`/`confirm(`/`prompt(` (é o critério de aceite automatizado). 34 testes no front.
  - Verificado no navegador: senha errada no login mostra toast vermelho; "Excluir" em Clientes abre o diálogo com o botão bloqueado até digitar o nome; Esc fecha sem excluir.
- Notas do U4:
  - `src/auth/`: `sessao.ts` é o único lugar que lê/grava o usuário no `localStorage` (tipo, id, cargo; aceita o formato legado `type` e descarta lixo). `AuthProvider` + `useAuth()` (`usuario`, `entrar`, `sair`) substituem as leituras soltas em `App`, `Login`, `Navbar`, `VistoriaDetalhes` e os `handleLogout` de 17 telas. Logout em outra aba também sai nesta (evento `storage`).
  - `services/api.js` virou `api.ts` (T4). Em 401 sem renovação possível, `encerrarSessao()` limpa o usuário, marca "sessão expirada" no `sessionStorage` e manda para `/login`, que mostra "Sua sessão expirou. Entre de novo para continuar." Os 21 blocos `if (err.message.includes("token"))` copiados nas telas saíram (o tratamento é global).
  - TanStack Query (`@tanstack/react-query` 5): `services/consultas.ts` com `criarQueryClient()` (erro de carregamento vira toast com a mensagem da tela, 1 nova tentativa, sem refetch ao focar a janela), chaves em `chaves` e os hooks `useClientes`, `useFuncionarios`, `useEmpreendimentos`, `useAtualizarLista`. As três listas do admin já usam; as outras telas migram aos poucos, junto com o U2.
  - Bug achado pelo teste: um `avisar` disparado no `useEffect` de montagem (ex.: o aviso de sessão expirada) se perdia, porque o `AvisosHost` era montado depois das telas. Agora ele vem antes, e os efeitos dele rodam primeiro.
  - Testes: `auth/auth.test.tsx` (7), `services/consultas.test.tsx` (4), `api.test.ts` (+2) e Navbar com o provider. 47 testes no front.
  - Verificado no navegador: revoguei a sessão no servidor com o app aberto, cliquei em "Funcionários" e caí no login com o aviso; login, lista de clientes pelo cache e "Sair" funcionando.
- Notas do U2:
  - **Feito:** `layout/AppLayout.tsx` (Navbar + conteúdo + rodapé com Termos e Privacidade) e `layout/RotasProtegidas.tsx` (`ProtectedRoute`: sem login → `/login`, guardando de onde veio; `RoleRoute`: papel errado → `/home`). O `App.jsx` virou rotas aninhadas: públicas soltas e, dentro de `ProtectedRoute` → `AppLayout`, um `RoleRoute` por papel; a home escolhe a tela pelo papel (`HomePorPapel`).
  - As 27 telas que montavam a própria `<Navbar>` não montam mais, e os `handleLogout`/`onLogout` que só serviam a ela saíram. Telas que não tinham navegação (detalhe da vistoria, relatório) ganharam a mesma barra.
  - CSS: as cinco listagens do admin (clientes, funcionários, imóveis, empreendimentos, vistorias) passaram a usar uma folha só, `pages/styles/listaAdmin.css`, só com tokens (Clientes.css, Funcionarios.css e Imoveis.css saíram; Empreendimentos.css ficou com a miniatura). Também saíram as regras de classes que nenhuma tela usa mais (sobras das navbars antigas e de telas arquivadas). Total: 6.160 → 4.983 linhas. Conferido no navegador no desktop e no celular (cards, sem rolagem lateral).
  - Formulários: `pages/styles/formulario.css` (raiz `.form-admin`, só tokens) atende Cadastrar Imóvel, Cadastrar Empreendimento, Agendar, Validar, Reagendar e Solicitar Vistoria, com uma variante de card estreito; os botões dessas telas passaram a ser os do design system (`ui-botao`). Saíram 5 folhas por página e todo o estilo inline com cor fixa de Reagendar/Solicitar. Total: 4.983 → 4.136 linhas.
  - Homes: `pages/styles/homePainel.css` (raiz `.home-painel`) junta as três homes. A folha antiga da home do admin tinha regras globais (`body`, `.main-content`, `.titulo-centralizado`, `.form-container input` com fundo preto) que vazavam para outras telas; saíram, e as telas que dependiam delas foram conferidas no navegador (inicial, login, cadastro, detalhe da vistoria, homes). Total: 4.136 → 3.644 linhas.
  - Perfis: `perfil.css` e `editarPerfil.css` viraram uma folha só. Cadastro/edição de cliente, funcionário e imóvel saíram do `cadastro.css` para `formulario.css` (variante `.form-pilha`, uma coluna); o "Excluir" do Editar Imóvel voltou a ser vermelho. `Login.css` (login, cadastro, recuperar senha) foi reescrito escopado em `.login-page`; o reset `* { margin: 0; padding: 0 }` que estava nele valia para o app todo e foi para `index.css`, e a regra global `.form-group select` com fundo escuro saiu. Total: 3.644 → 3.208 linhas.
  - Detalhe da vistoria e tela de dados do vistoriador: status e botões passaram a ser os do design system (`StatusBadge`, `.ui-botao`), e `vistoriaDetalhes.css` foi reescrito com tokens (saíram ~100 linhas de cores de status repetidas e um ajuste por `translateY(462px)` que posicionava o botão do relatório à mão). Total: 3.208 → **2.965 linhas (de 6.160: −52%)**. Critério do U2 atingido.
  - Teste `layout/cssOrcamento.test.js`: o CSS total não pode passar de 3.080 linhas, e nenhuma folha de página pode ter seletor global que vaze para outras telas (`body`, `*`, `.form-group`, `.titulo-centralizado`, `.btn`…). Lê do disco porque no Vitest o `?raw` de CSS chega vazio. 55 testes no front.
  - Testes: `layout/layout.test.tsx` (sem login → login; papel errado → home; layout com uma navegação só e rodapé; nenhuma tela importa a `Navbar`). 51 testes no front.
  - Verificado no navegador: home do admin, lista de vistorias e detalhe com a mesma barra e o rodapé no fim da página.
- Notas do U5:
  - **Base pronta:** `react-hook-form` 7 + `zod` 4 + `@hookform/resolvers`. `validacao/regras.ts` repete as regras do backend (`comum.ts`/`schemas.ts`: CPF pelos dígitos verificadores, e-mail, telefone com DDD, política de senha, nome até 100) e acrescenta a confirmação de senha; os testes usam os mesmos casos do backend. Não virou pacote compartilhado: exigiria mexer no build dos dois projetos e no Docker; fica anotado no topo do arquivo que uma mudança de regra precisa ser feita nos dois lados.
  - `services/api.ts` agora lança `ErroApi` (continua sendo `Error`, com `status`, `codigo` e `campos`); `validacao/formulario.ts` põe cada erro de campo da API no campo certo (`aplicarErrosDaApi`) e aplica máscara sem perder o `register` (`comMascara`).
  - Máscaras num só lugar: `utils/mascaras.ts` (`mascarar*` para digitação, `formatar*` para exibição, que preserva o CPF mascarado da LGPD). Saíram as cópias de `somenteDigitos`/`formatarCPF`/`formatarTelefone`/`formatarCEP` de 6 telas.
  - Busca de CEP: `services/cep.ts` (ViaCEP; só o CEP sai do navegador; falha ou CEP inexistente → a pessoa digita à mão). No Cadastrar Empreendimento, o CEP completo preenche estado, cidade e rua. Corrigido junto: um efeito apagava a cidade toda vez que o estado mudava, o que também apagaria a cidade vinda do CEP.
  - **Migrados:** Cadastrar Cliente e Cadastrar Funcionário viraram um componente só (`components/FormularioPessoa`, ~120 linhas no lugar de ~600), com `Input`/`Select` do design system, erro em cada campo, `aria-invalid` e erro da API no campo (ex.: e-mail já cadastrado).
  - Cadastro público (`CadastroLogin`) migrado: ~330 → ~140 linhas, erro de cada campo (inclusive o aceite dos termos) e a logo, que apontava para `src/pages/...` (caminho que não existe no build de produção), agora usa `/assets/...`.
  - Backend: os 409 de e-mail e CPF repetidos passaram a trazer `campos` (`{ email }` / `{ cpf }`), então o formulário mostra o erro embaixo do campo; no cadastro público, a mensagem do F8 (como entrar na conta criada pela construtora) aparece embaixo do CPF. Testes do backend cobrindo os dois casos.
  - Edição de cliente e de funcionário pelo admin: o `FormularioPessoa` ganhou modo de edição (`id`): carrega com máscara, senha em branco mantém a atual (preenchida segue a política e precisa bater com a confirmação), salva com PUT. `EditarCliente`/`EditarFuncionario` viraram 8 linhas cada. Verificado no navegador (cliente salvo sem mudanças; funcionário com o cargo carregado).
  - Agendar e Reagendar viraram um componente (`components/FormularioAgendamento`, modos `agendar`/`reagendar`) com `validacao/agendamento.ts`: vistoria, data e hora obrigatórias, nada no passado (erro na hora), motivo obrigatório no reagendamento; sem vistorias, a tela explica e desliga o botão. Bug corrigido: o "hoje" do campo de data vinha de `toISOString()` (UTC), então das 21h à meia-noite no Brasil o calendário já bloqueava o dia de hoje.
  - Cadastrar Imóvel migrado (lista de clientes pelo cache do TanStack Query, erro em cada campo, envia `idcliente` como número).
  - **Fechamento:** Editar Imóvel (exclusão com `ConfirmDialog`, `Skeleton` no carregamento) e Cadastrar Empreendimento (CEP preenche estado/cidade/rua; estado, cidade e rua exigidos pela tela, CEP opcional) migrados. Os três "Editar perfil" (cliente, admin, vistoriador), cópias de ~440 linhas que só mudavam a URL, viraram `components/FormularioPerfil` (~250 linhas): dados e senha em dois formulários, telefone opcional como no backend (a tela antiga exigia), senha atual errada (`SENHA_INCORRETA`) aparece no campo, e o vistoriador recebe o card da assinatura por `extra`.
  - Testes do fechamento: `FormularioPerfil.test.tsx`, `CadastrarEmpreendimento.test.jsx`, `EditarImovel.test.jsx` e regras novas em `regras.test.ts` (100 no front). Verificado no navegador: senha atual errada no perfil do vistoriador e CEP 01001-000 no cadastro de empreendimento.
  - Testes: `mascaras.test.ts`, `regras.test.ts`, `cep.test.ts`, `FormularioPessoa.test.tsx`, `CadastroLogin.test.jsx` os do agendamento e `CadastrarImovel.test.jsx` (28 novos, 91 no front). Verificado no navegador: erros por campo no Cadastrar Cliente e CEP 01001-000 preenchendo SP / São Paulo / Praça da Sé.

- Notas do U6:
  - **Backend:** `GET /vistorias` (admin) agora filtra, busca e pagina no banco: `status`, `idempreendimento`, `vistoriador` (id ou `pool` = sem vistoriador), `de`/`ate` (dia da data agendada no fuso de Brasília, `APP_TIMEZONE`), `busca` (cliente, empreendimento, unidade, vistoriador ou nº da vistoria; `%` e `_` literais), `pagina`/`porPagina` (até 100). Resposta `{ itens, total, pagina, porPagina }` (antes era um array com tudo). `GET /vistorias/painel` devolve as contagens: aguardando agendamento, agendadas hoje e nos próximos 7 dias, em andamento, aguardando validação, rejeitadas e em análise do admin. Código em `services/painel.service.ts`; o `listarTodas` antigo saiu.
  - **Front:** `HomeAdm/Painel/PainelAdmin.tsx` é a home do admin (no lugar da Home estática e de "Vistorias agendadas", que foram apagadas; o menu troca "Home" + "Vistorias" por "Painel"). Indicadores clicáveis filtram a lista; filtros por status, empreendimento, vistoriador (ou sem vistoriador) e período; busca espera parar de digitar; paginação de 20. Os filtros ficam na URL e o "Voltar" do detalhe da vistoria volta para a lista filtrada (antes ia sempre para `/home`). O aviso do F2 (vistorias esperando análise) continua no topo.
  - CSS: `painel.css` só com tokens; para caber no orçamento do U2, saíram as regras da Home antiga e classes sem uso (`form-dica`, `form-erro`, `full-width-field`, `lista-sub`).
  - Testes: `backend/tests/painel.test.ts` (5: paginação, filtros, fuso de Brasília às 23h30, busca literal, validação e permissão, indicadores) e `PainelAdmin.test.tsx` (4). 235 no backend, 104 no front. Verificado no navegador (desktop e 375 px): indicador filtrando, busca na URL, voltar do detalhe mantendo o filtro.

- Notas do U7:
  - `/vistorias/:id` (`pages/Vistoria/VistoriaPage.tsx`) é o detalhe único dos três papéis, no lugar de `VistoriaDetalhes` (cliente/admin) e `VistoriaDataEntryPage` (vistoriador), que foram apagadas. Mostra imóvel, endereço, cliente, vistoriador, datas (agendada, início, conclusão), o próximo passo em palavras, relatório e versões, linha do tempo (D5) e só os botões que o backend libera em `acoes`.
  - Ações na própria tela (`AcoesVistoria.tsx`): cliente valida ou pede correção (diálogo com motivo obrigatório no campo) e agenda/reagenda pelo formulário, que agora abre com a vistoria escolhida (`?vistoria=ID`) e volta para ela; vistoriador inicia (PUT + coleta de dados), continua/corrige o relatório e finaliza; admin atribui, analisa e cancela (motivo no campo, não mais por toast).
  - Os endereços antigos (`/vistoria-detalhes/:id`, `/cliente/vistoria/:id`, `/vistoriador/vistoria/:id`) redirecionam para o novo, então links de e-mails já enviados continuam funcionando. Os e-mails novos levam a `/vistorias/:id`, inclusive "agende sua vistoria" e "relatório pronto" (antes iam para telas com lista de seleção).
  - Ficou de fora: `IniciarVistoriaDetalhesPage` (dados gerais da coleta) continua separada, porque é o começo do fluxo do vistoriador em campo e será refeita no U9. Fotos da vistoria aparecem só no PDF: a API não tem listagem de fotos (U9).
  - Testes: `VistoriaPage.test.tsx` (6: dados e próximo passo, pedir correção com motivo, link de agendar com a vistoria, iniciar, cancelar pelo admin, redirecionamento de endereço antigo) e +1 no `FormularioAgendamento.test.tsx`; teste de e-mail do backend confere o link novo. 111 no front, 235 no backend. Verificado no navegador como admin (endereço antigo redirecionando, versões, histórico) e cliente (validar/pedir correção).

- Notas do U8:
  - A Home do cliente virou `HomeCliente.tsx`: um card por imóvel com a vistoria atual (status, tipo, data que importa agora) e o botão do próximo passo: "Agendar vistoria" (abre o formulário já com aquela vistoria), "Validar relatório" (leva ao detalhe, onde valida ou pede correção) ou "Ver relatório" (PDF). "Ver detalhes" abre `/vistorias/:id`.
  - Histórico: "N vistorias anteriores" em cada card (de `/vistorias/minhas`, agrupadas por imóvel, sem repetir a atual), com link para o detalhe de cada uma. Antes só a última vistoria do imóvel aparecia.
  - Busca funcionando (empreendimento, descrição, bloco, número; sem acento e sem maiúsculas) e a paginação falsa saiu. No lugar dos botões genéricos "Agendar"/"Validar", um aviso do que está pendente ("1 vistoria para agendar e 1 relatório para validar").
  - As telas "Agendar Vistoria" e "Validar Vistoria" com lista de seleção continuam no menu como caminho alternativo; dá para tirá-las do menu depois, se ninguém sentir falta.
  - Testes: `HomeCliente.test.tsx` (4: próximo passo por status, histórico, busca, boas-vindas). 115 no front. Verificado no navegador com o cliente do seed.

- Notas do U10:
  - `GET /vistorias/historico` (vistoriador): as vistorias que ele finalizou, com busca e paginação. Usa a mesma consulta do painel do admin (`painel.service.ts`) com status e vistoriador fixos no servidor (o que vier na query é ignorado). A listagem passou a trazer `datahorafim`.
  - Tela `HomeVistoriador/Historico/HistoricoVistoriador.tsx` em `/vistoriador/historico`, com "Histórico" de volta no menu do vistoriador: data de conclusão, imóvel, cliente, tipo, link para o relatório e para o detalhe. A página "OFF" antiga (dados fixos) foi apagada de `_arquivadas/`.
  - Testes: +1 em `backend/tests/painel.test.ts` (só as dele, só finalizadas, paginação, 403 para admin e cliente) e `HistoricoVistoriador.test.tsx` (2). 236 no backend, 117 no front.

- Notas do U9:
  - **Backend (coleta no servidor):** `GET/PUT /vistorias/:id/coleta` (rascunho: dados gerais + cômodos, mesmas regras do envio do relatório), `POST /vistorias/:id/fotos` (uma foto por vez, JPEG/PNG conferidos pelo conteúdo, até 10 por cômodo), `DELETE /vistorias/:id/fotos/:idfoto` (apaga também do storage: `storage.remover`, nos dois drivers), `GET /vistorias/:id/fotos/:idfoto` (mesma regra de acesso do detalhe) e `POST /vistorias/:id/coleta/enviar` (gera o relatório com o que já está salvo; recusa sem nenhum cômodo). Só o vistoriador da vistoria, e só alterável Em Andamento ou Em Revisão (`COLETA_FECHADA`). Código em `services/coleta.service.ts`. As listas do vistoriador passaram a trazer rua e cidade.
  - **Front:** `HomeVistoriador/Coleta/ColetaVistoria.tsx` em `/vistoriador/coleta/:id`, no lugar de "Iniciar vistoria" (dados gerais só no localStorage) e "Criar relatório" (cômodos e todas as fotos num envio só), que foram apagadas; os endereços antigos redirecionam. Um passo por vez (dados gerais, cada cômodo, revisão), salvamento automático 1,2 s depois da última mudança com indicador ("Salvo às 10:32", erro com "Tentar de novo"), câmera traseira (`capture="environment"`), compressão no aparelho (máx. 1600 px, JPEG 0,8: uma imagem de 3000×2000 virou 110 KB), miniatura, remoção e estado de cada envio ("Enviando…", "Falhou. Tentar de novo"). A revisão lista itens sem avaliação antes de enviar.
  - **Agenda:** a home do vistoriador (`HomeVistoriador.tsx`) virou a agenda: em andamento/correções (botão "Continuar"/"Corrigir" direto para a coleta), atrasadas, hoje (por horário, com endereço e as sem vistoriador), próximas e as que esperam o cliente. Finalizadas ficam no Histórico (U10).
  - Rascunhos antigos guardados no localStorage pelas telas removidas não são importados (eram só do aparelho; o fluxo novo salva no servidor). O endpoint antigo `POST /relatorio/gerar` continua funcionando (testes e compatibilidade), mas nenhuma tela usa mais.
  - CSS: saíram as folhas da coleta antiga (~670 linhas); `rotas.test.js` passou a ler também `.ts/.tsx`.
  - Testes: `backend/tests/coleta.test.ts` (4) e o `remover` no teste do storage; `ColetaVistoria.test.tsx` (5, inclui a compressão) e `HomeVistoriador.test.tsx` (2). 241 no backend, 124 no front. Verificado no navegador em 375 px com uma vistoria criada pela API no banco local: agenda, salvamento automático, foto (compressão real) e envio até a versão 1 do relatório.

### Fase 4
- [x] O1 · [x] O2 · [x] O3 · [x] O4 · [x] O5 · [ ] O6 · [ ] O7 · [ ] O8 · [ ] O9 · [ ] O10
- Notas de VPS e `.env` único (DEC-6, preparação do O6):
  - **Sem serviços gerenciados:** o driver de storage remoto saiu (código, variáveis, validação do env e testes). `storage.service.ts` grava só em disco, na pasta `STORAGE_DIR` (padrão `backend/storage/`; na VPS, o volume `civis-storage`). Relatórios e fotos continuam saindo só pela API, com checagem de acesso.
  - **`.env` único na raiz:** `backend/src/config/dotenv.ts` carrega `../../../.env` (vale para `src/` e `dist/`); `scripts/migrate.js`, os seeds e o `seed-admin` usam o mesmo arquivo; o Vite lê da raiz (`envDir: '..'`) e só expõe as `VITE_*`; o compose lê o mesmo `.env`. Saíram `backend/example.env` e `frontend/.env.example`; o modelo é o `example.env` da raiz, com os valores de produção e um bloco "DESENVOLVIMENTO LOCAL" no fim que os sobrescreve. Os testes não leem o `.env` (só o `vitest.config.mjs`).
  - **Produção:** `docker-compose.prod.yml` (projeto `civis`): Postgres sem porta exposta, API com `NODE_ENV=production` e `TRUST_PROXY`, front em nginx e Caddy (`deploy/Caddyfile`) em 80/443 com HTTPS automático, HSTS e roteamento `/api`, `/uploads`, `/health` → API. Sem `POSTGRES_PASSWORD`, `DOMINIO` ou `ACME_EMAIL` o compose recusa subir. README ganhou a seção "Deploy em produção (VPS)" (primeira subida, atualização e backup manual).
  - Verificado: `docker compose config` dos dois arquivos, API compilada (`node dist/server.js`) subindo com o `.env` da raiz (`/health` ok), migrations pelo mesmo arquivo, build do front lendo as `VITE_*` da raiz. 244 testes no backend, 125 no front. **Não testado:** a subida completa do compose de produção com domínio real (depende da VPS).

- Notas de O4 e R4:
  - **O4:** `@vitest/coverage-v8`; `npm run test:coverage` exige 70% de linhas e instruções em `src/services` e `src/domain` (o CI roda esse script no lugar do `npm test`). Hoje: 73% linhas, 70,6% instruções, 70,6% funções, 59% ramos. Relatório HTML em `backend/coverage/` (ignorado no git).
  - Testes novos (`ia-storage-imovel.test.ts`, 9): o storage (salvar, ler, inexistente, falha, chave inválida); IA com cliente falso; listagens e edição de imóveis.
  - **R4** (adiantado, era P2): `GEMINI_MODEL` (troca de modelo sem deploy), `GEMINI_TIMEOUT_MS` (padrão 30 s) e `GEMINI_TENTATIVAS` (padrão 2; JSON inválido também conta como falha), validados no `env.ts`. A métrica de uso do fallback é o `relatorio.gerado_por_ia` de cada versão, e cada fallback gera um `warn` no log (O5). `definirClienteIA()` troca o cliente nos testes.
  - 230 testes no total.

- Notas de O1 e O2:
  - **O1:** `npm run seed:dev` (`scripts/seed-dev.ts`): o seed mínimo + 3 empreendimentos, 4 clientes, 2 vistoriadores e 11 vistorias cobrindo **todos os status** (uma no pool para as próximas 24 h, para o lembrete), com histórico; as que já têm relatório recebem dados do formulário e um job `regerar`, e o worker gera os PDFs. `npm run db:reset` agora usa este seed; os testes continuam no seed mínimo. Teste `seed-dev.test.ts` confere todos os status e os PDFs gerados pela fila.
  - **O2:** `backend/Dockerfile` (build com `tsc`, imagem final só com dependências de produção, usuário `node`, `HEALTHCHECK` no `/health`, aplica as migrations na subida) e `frontend/Dockerfile` (vite build + nginx com fallback da SPA). `docker compose up --build` sobe banco + API (http://localhost:3001) + front (http://localhost:8080), com e-mail em log e storage em volume. Verificado: imagens construídas, `/health` ok com migrations conferidas, SPA respondendo em rota interna.
  - **Corrigido junto:** o `npm run build` não copiava `src/assets` (o fundo do PDF sumia em produção) e deixava arquivos velhos em `dist/`; agora limpa `dist` e copia os assets.
  - Teste do lembrete isolado das vistorias de outros arquivos (o vitest não roda os arquivos em ordem alfabética).

- Notas de O3, O5 e T5:
  - **O3/T5:** `.github/workflows/ci.yml` em todo push e PR na `main`: backend (lint, typecheck, testes com Postgres 17 de serviço, build, `npm audit --audit-level=high`) e frontend (lint, typecheck, testes, `vite build` em Linux, audit). As migrations rodam do zero em todo teste (`globalSetup`), o que já cobre o "CI aplica as migrations num banco vazio" do O1. **Ainda não rodou no GitHub:** roda no primeiro push.
  - Para o audit passar: `npm audit fix` nos dois projetos (body-parser, multer, path-to-regexp, proxy-addr, protobufjs...) e `nodemailer` 7 → 10 (major; a API usada não mudou, testes verdes).
  - **O5:** `pino` + `pino-http` (`src/config/logger.ts`): JSON por linha com `req.id` (o mesmo do `X-Request-Id`), método, caminho **sem query string**, status, tempo e usuário (id/papel). 5xx = error, 4xx = warn. `redact` oculta senha, token, refresh, CPF, assinatura, `Authorization`, cookies e `Set-Cookie`. Nível por `LOG_LEVEL` (silencioso nos testes). Os `console.*` da API viraram `logger` (CLI e validação do env continuam no console). O uso do fallback da IA agora é logado (`warn`, risco 5 / R4).
  - **`GET /health`** (fora de `/api`, sem log de acesso): `{ status, banco, uptime_s, versao }`, 503 se o banco não responde em 2 s, `Cache-Control: no-store`.
  - Testes: `backend/tests/saude-logs.test.ts` (3 novos, 220 no total). Verificado no servidor de dev: linha de log de uma requisição com query string (a query não aparece) e o `/health`.

### Trilha TypeScript
- [x] T1 · [x] T2 · [x] T3 · [x] T4 · [x] T5 · [ ] T6
- Notas do T2:
  - Tipos de domínio no backend: `Papel`, `Cargo`, `StatusVistoria`, `TipoVistoria`, `AcaoVistoria`, `Ator`, `VistoriaEstado` (domain), `UsuarioRow`, `Empreendimento`, `RelatorioIA`/`AchadoComodo`, as respostas do painel (`ItemVistoria`, `Pagina`) e `req.usuario` (`types/express.d.ts`); erro sempre `{ erro: { codigo, mensagem, campos? } }` com `CodigoErro` fechado. Nenhum `any` em `domain/`.
  - Pacote compartilhado avaliado e descartado por ora (mexeria no build dos dois projetos e no Docker; ver U5). No lugar, `backend/tests/contrato-front.test.ts` lê do front os status, os tipos de vistoria, os cômodos e os estados da coleta e falha se divergirem do backend (conferido mudando um status no front: o teste quebrou).
  - Ficou de fora: tipar cada linha das consultas antigas de vistoria e imóvel (`sql<T[]>`) e gerar tipos a partir do schema (`kanel`); entram junto com o T6.
- Notas do T4:
  - Front: camada de dados (`services/api`, `consultas`, `cep`), auth, design system (`ui/`), validação e os componentes compartilhados já eram TS; agora também `main`, `App`, `rotas`, `utils/` (`navConfig`, `tipoVistoria`, `geracaoRelatorio`, `lgpd`, `estadosECidades`) e `components/` (Navbar, histórico, versões e aviso de geração do relatório). As telas novas do U5–U10 já saíram em `.tsx`. As telas antigas também já são `.tsx`, com `allowJs` desligado no front e `any` proibido; do T6 faltam os testes em TypeScript e o `noUncheckedIndexedAccess`.
  - Navbar: os itens viraram `<Link>` com `aria-current="page"` e o botão do menu ganhou `aria-expanded` (antes `<a href="#">` + `navigate`, que leitor de tela e "abrir em nova aba" não entendiam); o logo também é um link.
  - Teste novo no `Navbar.test.jsx` (links e `aria-current`). 125 no front.
- Notas do T3:
  - Os 12 `.js` que sobravam em `backend/src` viraram TypeScript: `app`, `server`, `config/db`, `utils/file.util`, as rotas `index`, `vistoria`, `imovel` e `vistoriador`, e os services `vistoria`, `imovel`, `empreendimento` e `relatorioAI`. Nenhum `.js` em `backend/src`; `npm run dev` roda `src/server.ts` e `npm start` continua `node dist/server.js`.
  - Módulos carregados com `require` em código CommonJS (rotas, `app`, `db`) usam `export =`, como os já convertidos. Os erros antigos (`new Error` + `statusCode`) viraram `AppError` com o mesmo status e o mesmo código que o middleware já devolvia (`REGRA_DE_NEGOCIO`/`NAO_ENCONTRADO`); `db.begin` virou `emTransacao` (os tipos do postgres.js não deixam chamar `begin`).
  - **Bug corrigido:** a chamada à IA mandava `generationConfig`, que o SDK `@google/genai` ignora; temperatura 0,2 e topP 0,8 agora vão em `config` (o relatório da IA fica menos variável). A resposta da IA ganhou tipo (`RelatorioIA`) e o `any` do gerador de PDF saiu.
  - Docker: `scripts/migrate.js` carrega `src/config/db` com tsx e, com Node puro (imagem), o compilado em `dist/`; o Dockerfile não copia mais o `db.js` antigo. Verificado rodando `node scripts/migrate.js` numa pasta sem `src/` (igual à imagem) e subindo `node dist/server.js` e `tsx src/server.ts` (`/health` ok nos dois).
  - 241 testes e cobertura (84% instruções, 88% linhas em `services`/`domain`) verdes.
- Notas do T1:
  - TypeScript 6, `strict`, `allowJs` sem `checkJs`. Backend: `tsconfig.json` (checagem de `src`, `scripts` e `tests`) e `tsconfig.build.json` (`src` → `dist`). `nodemon` foi trocado por `tsx watch`.
  - O backend continua CommonJS em tempo de execução até o fim do T3. Os `.ts` usam sintaxe `import`/`export`, compilada para `require`.
  - **Interop enquanto houver `.js` consumidores:** um módulo convertido que ainda é usado via `require` deve manter o formato de exportação (`export =` para quem hoje faz `module.exports = x`, ou exports nomeados). `export default` só depois que todos os consumidores forem TS.
  - Arquivos já em TS: `backend/src/types/express.d.ts` (`req.usuario`), `backend/tests/helpers/auth.ts`, `frontend/src/config.ts`, `frontend/src/vite-env.d.ts`.
