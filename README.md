# CIVIS – Sistema de Vistorias Imobiliárias

Sistema web full-stack para gerenciamento completo de vistorias imobiliárias, com autenticação por perfil, controle de fluxo de vistoria e geração de relatórios técnicos por IA.

Desenvolvido com foco em organização, rastreabilidade e automação do processo de vistoria entre administradores, clientes e vistoriadores.

> Projeto em evolução para virar produto; ainda não está publicado. O andamento está em [Planning.md](Planning.md).

## Sumário

- [Visão Geral](#visão-geral)
- [Prints do Sistema](#prints-do-sistema)
- [Tipos de Usuário](#tipos-de-usuário)
- [Fluxo completo da vistoria](#fluxo-completo-da-vistoria)
- [Status da vistoria](#status-da-vistoria-enum-banco)
- [Arquitetura do Sistema](#arquitetura-do-sistema)
- [Autenticação e Segurança](#autenticação-e-segurança)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Banco de Dados](#banco-de-dados)
- [API REST](#api-rest)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Como rodar localmente](#como-rodar-localmente)
- [Deploy em produção (VPS)](#deploy-em-produção-vps)
- [Uploads e Relatórios](#uploads-e-relatórios)
- [Regras de negócio](#regras-de-negócio-implementadas)
- [Roadmap](#roadmap-próximas-melhorias)
- [Stack Tecnológico](#stack-tecnológico)
- [Status do Projeto](#status-do-projeto)
- [Objetivo do Projeto](#objetivo-do-projeto)
- [Considerações Finais](#considerações-finais)

---

## Visão Geral

O processo de vistoria de imóveis, quando realizado de forma manual, costuma gerar atrasos, falhas de comunicação e retrabalho entre as partes envolvidas.

O CIVIS resolve esse problema por meio de uma plataforma digital que centraliza e automatiza todo o fluxo de vistorias, permitindo:

- Cadastro de imóveis e empreendimentos
- Agendamento de vistorias
- Execução guiada pelo vistoriador
- Validação pelo cliente
- Relatórios técnicos gerados com IA
- Controle completo de status

O sistema segue arquitetura full-stack desacoplada com API REST, sessões revogáveis em cookies httpOnly e armazenamento privado de relatórios e fotos (em disco, entregues só pela API). Em produção roda numa VPS com Docker Compose: Postgres, API, front e Caddy com HTTPS automático.

---

## Prints do Sistema

Telas com dados fictícios (`npm run seed:dev`).

### Painel do administrador
![Painel do administrador com indicadores e lista de vistorias](prints/admin-painel.jpg)

### Imóveis do cliente, com o próximo passo de cada um
![Cards dos imóveis do cliente](prints/cliente-imoveis.jpg)

### Detalhe da vistoria (validação do relatório)
![Detalhe de uma vistoria aguardando validação](prints/vistoria-detalhe.jpg)

### Agenda do vistoriador
![Agenda do vistoriador](prints/vistoriador-agenda.jpg)

### Coleta em campo, no celular
<img src="prints/vistoriador-coleta-celular.jpg" alt="Coleta em campo no celular" width="320">

### Agendamento pelo cliente
![Formulário de agendamento](prints/cliente-agendar.jpg)

### Gestão de empreendimentos
![Lista de empreendimentos](prints/admin-empreendimentos.jpg)

### Página inicial e login
![Página inicial](prints/pagina-inicial.jpg)
![Tela de login](prints/login.jpg)

---

## Tipos de Usuário

ADMINISTRADOR
- Cria funcionários (administrador e vistoriador)
- Cria empreendimentos com imagem
- Cria imóveis vinculando cliente
- Ao criar imóvel → vistoria é criada automaticamente
- Gerencia o sistema

VISTORIADOR
- Visualiza vistorias disponíveis
- Assume vistoria agendada
- Inicia vistoria
- Preenche dados e gera o relatório técnico
- Finaliza após validação do cliente

CLIENTE
- Visualiza seus imóveis e vistorias
- Agenda vistoria
- Visualiza relatório
- Pode validar ou rejeitar a vistoria realizada

---

## Fluxo completo da vistoria

1. Administrador cria empreendimento
2. Administrador cria imóvel 
3. Sistema cria vistoria automaticamente  
4. Cliente agenda a data da vistoria  
5. Vistoriador inicia vistoria  
6. Vistoriador faz a coleta em campo (cômodo por cômodo, com fotos; o rascunho fica salvo no servidor) e envia, o que gera o relatório técnico  
7. Sistema aguarda validação do cliente  
8. Cliente valida ou rejeita  
9. Se validar → vistoriador finaliza  
10. Se rejeitar (com motivo) → a vistoria volta para **Em Revisão**: o vistoriador vê o motivo, corrige e reenvia o relatório. Depois de `MAX_REVISOES` rejeições (padrão 2), a seguinte vai para **Em Análise do Admin**, que devolve para revisão (podendo trocar o vistoriador), encerra com parecer ou cancela
11. Antes do início, cliente, vistoriador ou admin podem reagendar (nova data futura + motivo), e o admin pode cancelar (com motivo)

Todas as mudanças de status passam pela **máquina de estados** (`backend/src/domain/vistoriaStatus.ts`),
que define a transição permitida para cada ação e quem pode executá-la (papel + dono/vistoriador
atribuído). Ação fora de ordem responde **409 `TRANSICAO_INVALIDA`**. Cada transição grava uma linha
em `vistoria_evento` (quem, quando, de qual status para qual, motivo), exibida como **Histórico** na
tela de detalhes. No banco, um gatilho recusa qualquer `UPDATE` de status feito por fora da máquina.

| Ação (rota `PUT /api/vistorias/:id/...`) | Quem | De → Para |
|---|---|---|
| `agendar` | cliente dono | Aguardando Agendamento → Agendada |
| `reagendar` (motivo obrigatório) | cliente dono, vistoriador atribuído ou admin | Agendada → Agendada (nova data) |
| `iniciar` | vistoriador atribuído ou do pool | Agendada → Em Andamento |
| `POST /api/relatorio/gerar` | vistoriador atribuído | Em Andamento / Em Revisão → Aguardando Validação |
| `validar` | cliente dono | Aguardando Validação → Validada |
| `rejeitar` (motivo obrigatório) | cliente dono | Aguardando Validação → Em Revisão (ou Em Análise do Admin depois de `MAX_REVISOES`) |
| `pedir-revisao` (motivo; `idvistoriador` opcional) | admin | Em Análise do Admin → Em Revisão |
| `encerrar` (parecer obrigatório) | admin | Em Análise do Admin → Finalizada |
| `finalizar` | vistoriador atribuído | Validada → Finalizada |
| `cancelar` (motivo obrigatório) | admin | Aguardando Agendamento / Agendada / Em Análise do Admin → Cancelada |

`GET /api/vistorias/:id` devolve também `acoes` (o que o usuário logado pode fazer agora) e
`GET /api/vistorias/:id/eventos` devolve o histórico. O `PUT /api/vistorias/:id` do admin edita
datas e observações, mas não o status.

---

## Status da vistoria (coluna `status`, VARCHAR + CHECK)

- **Aguardando Agendamento da Vistoria**: aguardando agendamento do cliente
- **Vistoria Agendada** : vistoria marcada pelo cliente.
- **Em Andamento**: vistoriador iniciou e está coletando dados.
- **Aguardando Validação**: relatório técnico gerado e enviado ao cliente.
- **Em Revisão**: cliente rejeitou com motivo; o vistoriador corrige e reenvia o relatório.
- **Em Análise do Admin**: o cliente rejeitou além do limite de revisões; o admin decide.
- **Vistoria Validada**: cliente aprovou; vistoriador pode finalizar.
- **Vistoria Finalizada**: vistoria concluída pelo vistoriador.
- **Vistoria Cancelada**: cancelada pelo administrador antes do início.

---

## Arquitetura do Sistema

O backend segue arquitetura em camadas (Layered Architecture), com separação clara entre camada HTTP, regras de negócio e persistência.

- `routes` → rotas (`/api/...`) e middlewares de cada uma
- `controllers` → camada HTTP: valida a entrada (zod), chama os services e devolve JSON
- `services` → regras de negócio e acesso ao banco (SQL com postgres.js)
- `domain` → máquina de estados da vistoria, papéis, códigos de erro, LGPD
- `validacao` → schemas zod de entrada
- `middlewares` → sessão, papéis, segurança (helmet, limites) e tratamento central de erros
- `config` → ambiente, banco, transação e logger (pino)

### Arquitetura Frontend

- React 19 + Vite, TanStack Query para dados do servidor, react-hook-form + zod nos formulários
- Design system em `src/ui` (Input, Select, Table, StatusBadge, toasts e diálogos de confirmação)
- Um único layout com navbar (`src/layout/AppLayout.tsx`), itens por perfil em `src/utils/navConfig.ts`
- Endereços das telas centralizados em `src/rotas.ts`; rotas antigas redirecionam para as novas
- Utilizável em celular (375 px); um teste limita o tamanho do CSS e proíbe cores fora dos tokens

---

## Autenticação e Segurança

O sistema utiliza autenticação baseada em JWT com controle de acesso por perfil de usuário.

### Autenticação
- Uma tabela `usuario` para todos os perfis; e-mail único.
- O login abre uma **sessão revogável** (tabela `sessao`) e grava dois cookies `httpOnly` + `SameSite=Strict`:
  - `civis_at`: access token (JWT de 15 min com o id da sessão), enviado para `/api`;
  - `civis_rt`: refresh token opaco (7 dias, guardado no banco só como hash), enviado só para `/api/auth`.
- Nenhum token fica no `localStorage`; o frontend chama a API com `credentials: "include"` e, em 401, renova a sessão uma vez (`POST /api/auth/refresh`, com rotação do refresh).
- O middleware confere a sessão no banco a cada requisição: logout, troca de senha, mudança de papel, desativação ou exclusão cortam o acesso na hora.
- Rotas: `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`.
- Clientes de API (scripts, testes) podem enviar o access token em `Authorization: Bearer`.

### Controle de acesso (RBAC)
- Rotas protegidas por middleware de autenticação
- Verificação de perfil por cargo:
  - Administrador
  - Vistoriador
  - Cliente

### Segurança aplicada
- Senhas criptografadas com bcrypt
- JWT com expiração configurada
- Variáveis sensíveis num `.env` fora do Git (o front só recebe as `VITE_*`)
- Validação de dados no backend
- Uploads controlados pelo servidor
- Rotas críticas protegidas por autenticação e autorização
- Tratamento de sessão expirada no frontend (auto logout)

### Privacidade (LGPD)
- Cadastro público exige aceitar os termos de uso e a política de privacidade (`/termos` e `/privacidade`); data e versão do aceite ficam em `cliente.termos_aceitos_em` / `termos_versao`. Os textos são um **modelo**: preencha os trechos entre colchetes e revise com o jurídico antes do lançamento.
- O cliente baixa os próprios dados (`GET /api/clientes/me/dados`) e exclui a conta (`DELETE /api/clientes/me`, com senha e a palavra `EXCLUIR`) no perfil. Sem vistorias, a conta é apagada; com vistorias concluídas, os dados pessoais são anonimizados e as vistorias ficam com a construtora; com vistoria agendada ou em andamento, a exclusão é recusada (409).
- Listagens mostram o CPF mascarado (`***.456.789-**`); o CPF completo só aparece no detalhe para o admin e no perfil do próprio usuário.
- A IA (Gemini) não recebe nome, CPF nem contato: só a avaliação dos cômodos. As observações livres são limitadas a 2000 caracteres e passam por limpeza (caracteres invisíveis, marcadores de prompt e frases que tentam dar ordens ao modelo) antes de ir para o prompt.

Se a sessão expirar e o refresh falhar, o frontend volta para o login.

---

## Estrutura do Projeto

```bash  
CIVIS/
 ├── backend/
 │   ├── src/              # TypeScript
 │   │   ├── routes/ controllers/ services/
 │   │   ├── domain/ validacao/ middlewares/
 │   │   ├── config/ emails/ utils/ cli/
 │   │   ├── app.ts
 │   │   └── server.ts
 │   ├── migrations/       # schema do banco (SQL, em ordem)
 │   ├── scripts/          # migrate, seed
 │   ├── tests/            # integração (Vitest + supertest + Postgres)
 │   ├── uploads/          # avatares e imagens de empreendimento (públicos)
 │   └── storage/          # relatórios e fotos (privado, fora do Git; STORAGE_DIR)
 │
 ├── frontend/
 │   └── src/
 │       ├── pages/        # telas por perfil (HomeAdm, HomeCliente, HomeVistoriador, Vistoria...)
 │       ├── ui/           # design system
 │       ├── layout/ auth/ services/ utils/ validacao/
 │       ├── rotas.ts
 │       └── main.tsx
 │
 ├── docs/API.md           # referência das rotas
 ├── diagramas/
 ├── deploy/Caddyfile      # proxy reverso com HTTPS (produção)
 ├── example.env           # modelo do .env único (back, front e compose)
 ├── docker-compose.yml    # desenvolvimento local
 └── docker-compose.prod.yml  # produção na VPS
```  

---

## Banco de Dados

PostgreSQL 17

Tabelas principais:
- usuario: identidade única de todos (e-mail único, senha, papel `admin` | `vistoriador` | `cliente`, ativo)
- cliente: perfil 1:1 do usuário cliente (`idcliente` = `usuario.id`)
- funcionario: perfil 1:1 de admin e vistoriador (`id` = `usuario.id`)
- empreendimento
- imovel
- vistoria, vistoria_evento (histórico/auditoria), vistoria_comodo e vistoria_foto (coleta em campo)
- relatorio (versões do PDF) e relatorio_job (fila da geração em segundo plano)
- sessao e redefinicao_senha

O schema é criado **só por migrations** (`backend/migrations/*.sql`), aplicadas em ordem pelo
`backend/scripts/migrate.js`, que registra cada uma em `schema_migrations`.

```bash
docker compose up -d db          # Postgres local na porta 55432
cd backend
npm run migrate                  # aplica as migrations pendentes
npm run seed                     # dados de teste (admin, vistoriador, cliente…)
npm run db:reset                 # recria o schema do zero + seed (só dev)
npm run seed:admin               # cria o primeiro admin a partir de ADMIN_* (produção)
```

Usuários do seed: `admin@civis.test`, `vistoriador@civis.test` e `cliente@civis.test`. A senha é
`SEED_PASSWORD` ou o padrão definido em `backend/scripts/seed.ts`.

Em produção as migrations rodam sozinhas quando a API sobe (ver [Deploy](#deploy-em-produção-vps)).

---

## API REST

A API segue padrão REST sob o prefixo:

/api/

Principais grupos de rotas:

- /auth → autenticação e login
- /clientes → gestão de clientes
- /funcionarios → gestão de funcionários (admin)
- /empreendimentos → gestão de empreendimentos
- /imoveis → imóveis vinculados a clientes
- /vistorias → fluxo completo da vistoria, painel do admin, coleta em campo, fotos e relatórios
- /relatorio → geração do relatório
- /vistoriadores → lista de vistoriadores (admin)

Todas as rotas, exceto login, cadastro, refresh e recuperação de senha, exigem sessão: o cookie
`civis_at` (navegador) ou `Authorization: Bearer TOKEN` (scripts e testes). Erros seguem um formato
único: `{ "erro": { "codigo", "mensagem", "campos"?, "requestId" } }`.

A lista completa de rotas, com quem pode chamar cada uma, está em [docs/API.md](docs/API.md).

---

## Variáveis de ambiente

Há **um único `.env`, na raiz do repositório**, lido pelo backend, pelo frontend e pelo Docker
Compose. O modelo é o [`example.env`](example.env):

```bash
cp example.env .env
```

- O `example.env` vem com os valores de **produção numa VPS** (domínio, HTTPS, SMTP, cookies seguros).
- Para rodar na sua máquina, descomente o bloco **DESENVOLVIMENTO LOCAL** no fim do arquivo: ele
  sobrescreve os valores de produção (banco na porta 55432, `EMAIL_DRIVER=log`, front em `localhost:5173`).
- O frontend só enxerga as variáveis que começam com `VITE_` (`VITE_SERVER_URL`, `VITE_API_URL`), que
  entram no build e são públicas. Segredos como `JWT_SECRET` e `SMTP_PASS` nunca chegam ao navegador.
- Os testes do backend não leem o `.env`: usam só o ambiente fixo do `backend/vitest.config.mjs`.

Principais variáveis:

| Variável | Para quê |
|---|---|
| `DATABASE_URL`, `DATABASE_SSL` | Conexão com o Postgres |
| `JWT_SECRET` | Assinatura das sessões (mínimo 32 caracteres) |
| `CORS_ORIGIN`, `APP_URL` | Endereço público do front (CORS e links dos e-mails) |
| `TRUST_PROXY`, `COOKIE_SECURE`, `COOKIE_SAMESITE` | API atrás do proxy, cookies só por HTTPS |
| `STORAGE_DIR` | Pasta dos relatórios e fotos (padrão `backend/storage`) |
| `EMAIL_DRIVER`, `SMTP_*`, `EMAIL_FROM` | E-mail: `smtp` em produção, `log`/`ethereal` em dev |
| `GEMINI_API_KEY`, `GEMINI_*` | IA dos relatórios (opcional) |
| `DOMINIO`, `ACME_EMAIL`, `POSTGRES_PASSWORD` | Só para o `docker-compose.prod.yml` |
| `ADMIN_*` | Primeiro administrador (`npm run seed:admin`) |
| `VITE_SERVER_URL`, `VITE_API_URL` | Endereço da API visto pelo navegador |

Ao iniciar, o backend **confere as variáveis** e não sobe se alguma obrigatória faltar ou estiver errada (`DATABASE_URL`, `JWT_SECRET` com 32+ caracteres, `CORS_ORIGIN`, `APP_URL` e `EMAIL_DRIVER=smtp` em produção, números e opções válidos). A mensagem lista cada variável com o problema. Sem `GEMINI_API_KEY` ele só avisa e gera os relatórios no modo simplificado.

### Gerar JWT_SECRET

Você pode gerar uma chave segura com:

```bash
openssl rand -hex 32
# ou: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Primeiro administrador (produção)

O `npm run seed` é só para dev/teste. Num banco novo de produção, crie o primeiro admin assim:

1. Defina no ambiente `ADMIN_NOME`, `ADMIN_EMAIL`, `ADMIN_CPF` e `ADMIN_SENHA` (mesmas regras do cadastro: CPF válido, senha com 8+ caracteres, letras e números).
2. Rode `npm run seed:admin` (na VPS: `docker compose -f docker-compose.prod.yml exec api npm run seed:admin:prod`).
3. Apague `ADMIN_SENHA` do ambiente e troque a senha pelo sistema.

O script só cria o admin se ainda não existir nenhum; rodar de novo não altera nada.
No sistema, um admin não pode excluir nem rebaixar a própria conta, e o último administrador ativo nunca pode ser removido.

### Configuração da API do Gemini (IA)

A geração de relatórios utiliza a **API do Google Gemini**. Para habilitá-la você deve criar uma API Key:

1. Acesse o Google AI Studio.
2. Faça login com sua conta Google.
3. Vá em **Get API key** (ou "API keys") e clique em **Create API key**.
4. Copie a chave gerada.

Abra o `.env` da raiz e preencha a variável:

```env
GEMINI_API_KEY=SUA_CHAVE_AQUI
```

---

## Como rodar localmente

1. Clonar repositório
```bash
git clone https://github.com/PRabeIo/CIVIS-Sistema_de_Vistoria.git
cd CIVIS-Sistema_de_Vistoria
``` 

2. Variáveis de ambiente
```bash
cp example.env .env
```
No `.env`, descomente o bloco **DESENVOLVIMENTO LOCAL** do fim do arquivo.

3. Banco de dados (Docker)
```bash
docker compose up -d db
```

4. Backend
```bash
cd backend
npm install
npm run db:reset
npm run dev
``` 

Backend disponível em:
`http://localhost:3001`

5. Frontend
```bash  
cd frontend
npm install
npm run dev
``` 

Frontend disponível em:
`http://localhost:5173`

### Testes e lint

```bash
docker compose up -d db-test     # banco de teste (porta 55433, em memória)
cd backend && npm test && npm run lint && npm run typecheck
cd frontend && npm test && npm run lint && npm run typecheck
```

### TypeScript

Backend e frontend são TypeScript strict (sobram em `.js`/`.jsx` só alguns testes antigos do front,
que não são checados). Arquivos novos devem ser `.ts`/`.tsx`. O CI roda `npm run typecheck` nos dois.

No backend, `npm run dev` usa `tsx watch`; para produção, `npm run build` gera `dist/` e
`npm start` roda `node dist/server.js`.

O `npm test` do backend recria o schema do banco de teste a partir das migrations e aplica o seed
antes da suíte.

No frontend, `npm run check:imports` (também rodado pelo `npm run build`) confere se todo import
relativo existe com a mesma caixa de letras: no Windows `Home.css` acha `home.css`, no Linux não.
Os endereços das telas ficam em `src/rotas.ts`, e um teste garante que nenhum link aponta para
uma rota inexistente ou de outro perfil.

---

## Deploy em produção (VPS)

O deploy previsto é numa VPS Linux (qualquer provedor) com Docker. O `docker-compose.prod.yml` sobe
tudo no mesmo servidor e no mesmo domínio:

```
Internet ──443──> Caddy ──/api, /uploads, /health──> API (Node) ──> Postgres
                     └────────── resto ──────────> front (nginx, arquivos estáticos)
```

- **Caddy** emite e renova o certificado HTTPS (Let's Encrypt) sozinho e redireciona HTTP para HTTPS.
- Postgres e API ficam só na rede interna do Docker: só as portas 80 e 443 ficam abertas.
- Front e API no mesmo domínio: cookies `SameSite=Strict` funcionam e não há CORS entre sites.
- A API aplica as migrations pendentes ao subir.

### Primeira subida

1. Na VPS: instale Docker, libere as portas 80 e 443 no firewall e aponte o DNS do domínio (registro A) para o IP do servidor.
2. Clone o repositório e crie o `.env`:
   ```bash
   cp example.env .env
   ```
   Preencha `DOMINIO`, `ACME_EMAIL`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN`/`APP_URL`/`VITE_*` (o endereço `https://` do domínio), o SMTP e, se quiser IA, `GEMINI_API_KEY`.
3. Suba:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. Crie o primeiro administrador (com `ADMIN_*` preenchidos no `.env`) e depois apague a `ADMIN_SENHA` do `.env`:
   ```bash
   docker compose -f docker-compose.prod.yml exec api npm run seed:admin:prod
   ```

### Atualizar

```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

### Backup

O que precisa de cópia: o banco e os volumes `civis-storage` (relatórios e fotos) e `civis-uploads` (fotos de perfil e de empreendimento). Exemplo:

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U civis -Fc civis > civis-$(date +%F).dump
docker run --rm -v civis_civis-storage:/dados -v "$PWD":/backup alpine \
  tar czf /backup/storage-$(date +%F).tar.gz -C /dados .
```

Guarde as cópias fora da VPS. A rotina automática e o teste de restauração estão no Planning (O8).

---

## Uploads e Relatórios

### Relatórios Técnicos (IA + PDF)

A geração do relatório ocorre em etapas:

1. O backend envia os dados da vistoria para a API do Google Gemini.
2. A IA gera um texto técnico humanizado com base nas informações fornecidas.
3. O backend monta o PDF em memória com PDFKit (nada é gravado em pasta pública).
4. O PDF vai para o **storage privado** com nome UUID (pasta `STORAGE_DIR`, padrão `backend/storage/`; na VPS, o volume `civis-storage`). A pasta fica fora do Git e não é servida estaticamente.
5. Quem pode ver a vistoria abre o relatório por `GET /api/vistorias/:id/relatorio`: a API confere o acesso e envia o PDF. As fotos da coleta seguem a mesma regra.

Caso a variável `GEMINI_API_KEY` não esteja configurada, o sistema gera um relatório simplificado com base nos dados estruturados.

A API nunca devolve uma URL pública de relatório ou foto.

---

## Regras de negócio implementadas

- Vistoria só pode ser iniciada se estiver agendada
- Apenas o vistoriador atribuído coleta, envia e finaliza
- Cliente valida ou rejeita com motivo; rejeição volta para revisão (até `MAX_REVISOES`, depois o admin decide)
- Um imóvel tem no máximo uma vistoria em aberto
- Até 10 fotos por cômodo, comprimidas no celular antes do envio
- Não é possível agendar datas no passado
- Imóveis e empreendimentos são excluídos logicamente (soft delete)

---

## Roadmap (próximas melhorias)

Ver a seção "Pós-MVP" do [Planning.md](Planning.md): acessibilidade e performance, nova página
inicial, app instalável (PWA), monitoramento de erros e backup.

---

## Stack Tecnológico

### Frontend
- React 19 + Vite, TypeScript
- React Router, TanStack Query, react-hook-form + zod
- Vitest + Testing Library

### Backend
- Node.js 22, Express, TypeScript
- PostgreSQL 17 com postgres.js
- zod, pino, nodemailer
- Vitest + supertest
- Google Gemini API (geração de relatórios técnicos humanizados)
- PDFKit

---

## Status do Projeto

- Sistema funcional end-to-end  
- Geração de relatórios com IA (Google Gemini)  
- Frontend responsivo (desktop e mobile)  
- Arquitetura desacoplada e padronizada  
- Pronto para deploy em VPS (Docker Compose + Caddy); ainda sem ambiente publicado

---

## Objetivo do Projeto

Este projeto foi desenvolvido como aplicação completa de portfólio full-stack, simulando um sistema real de gestão de vistorias imobiliárias.

Foco em:
- Arquitetura profissional
- Separação em camadas
- Segurança e autenticação
- Fluxo real de negócio
- Organização de código escalável

Arquitetura preparada para deploy em produção numa VPS (Docker Compose, HTTPS automático) e expansão para uso real.

---

## Considerações finais

O CIVIS foi estruturado como uma aplicação full-stack completa, com foco em arquitetura organizada, separação de responsabilidades e implementação de um fluxo real de negócio.

O projeto permanece em evolução, com melhorias planejadas e expansão contínua das funcionalidades.
