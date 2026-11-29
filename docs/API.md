# API do CIVIS

Base: `/api`. Respostas em JSON. Sessão por cookie `civis_at` (navegador, com `credentials: "include"`)
ou `Authorization: Bearer <access token>` (scripts e testes).

**Erros** têm sempre este formato (sem SQL nem stack):

```json
{ "erro": { "codigo": "VALIDACAO", "mensagem": "…", "campos": { "email": "…" }, "requestId": "…" } }
```

Códigos comuns: `NAO_AUTENTICADO` (401), `PROIBIDO` (403), `NAO_ENCONTRADO` (404),
`VALIDACAO` (400), `TRANSICAO_INVALIDA` (409), `VISTORIA_EM_ABERTO` (409), `LIMITE_FOTOS` (409),
`ARQUIVO_GRANDE` (413), `MUITAS_TENTATIVAS` (429). A lista completa está em `backend/src/domain/erros.ts`.

Legenda de quem pode chamar: **público**, **logado** (qualquer papel), **admin**, **vistoriador**,
**cliente**, **funcionário** (admin ou vistoriador). Rotas "por id" de vistoria valem para quem pode ver
a vistoria (cliente dono, vistoriador atribuído ou admin); para os outros respondem 404.

Fora de `/api`: `GET /health` (app + banco; 200 ou 503) e `GET /uploads/...` (avatares e imagens de
empreendimento, públicos).

## Autenticação — `/auth`

| Método e rota | Quem | O que faz |
|---|---|---|
| `POST /auth/login` | público | Abre a sessão (cookies). Limite de tentativas por IP + e-mail. |
| `POST /auth/refresh` | público (cookie `civis_rt`) | Renova a sessão, com rotação do refresh. |
| `POST /auth/logout` | logado | Encerra a sessão atual. |
| `POST /auth/esqueci-senha` | público | Envia o link de redefinição (mesma resposta exista ou não o e-mail). |
| `POST /auth/redefinir-senha` | público | Troca a senha com o token do e-mail e encerra todas as sessões. |
| `GET /auth/me` | logado | Usuário da sessão. |

## Clientes — `/clientes`

| Método e rota | Quem | O que faz |
|---|---|---|
| `POST /clientes/cadastro` | público | Cadastro com aceite dos termos. |
| `GET /clientes/me` · `PATCH /clientes/me` | cliente | Ver e editar o próprio perfil. |
| `PUT /clientes/me/avatar` | cliente | Foto de perfil (multipart `imagemdeperfil`, até 5 MB). |
| `PUT /clientes/me/senha` | cliente | Troca de senha (exige a atual). |
| `GET /clientes/me/dados` | cliente | Exporta os próprios dados (LGPD). |
| `DELETE /clientes/me` | cliente | Exclui ou anonimiza a conta (senha + `EXCLUIR`). |
| `GET /clientes` · `POST /clientes` | admin | Listar e criar. |
| `GET/PUT/DELETE /clientes/:id` | admin | Detalhe, edição e exclusão. |
| `PUT /clientes/:id/atualizar-com-imagem` | admin | Edição com foto (e senha opcional). |

## Funcionários — `/funcionarios`

| Método e rota | Quem | O que faz |
|---|---|---|
| `GET /funcionarios/me` · `PATCH /funcionarios/me` | funcionário | Ver e editar o próprio perfil. |
| `PUT /funcionarios/me/avatar` · `PUT /funcionarios/me/senha` | funcionário | Foto e senha. |
| `GET/PUT/DELETE /funcionarios/me/assinatura` | vistoriador | Assinatura que vai no PDF (JPEG/PNG, até 1 MB). |
| `GET /funcionarios` · `POST /funcionarios` | admin | Listar e criar (admin ou vistoriador). |
| `GET /funcionarios/:id` · `GET /funcionarios/perfil/:id` | admin | Detalhe. |
| `PUT /funcionarios/:id` · `DELETE /funcionarios/:id` | admin | Edição (inclui cargo) e exclusão. |
| `GET /vistoriadores` · `GET /vistoriadores/:id` | admin | Lista de vistoriadores (para atribuição). |

## Empreendimentos — `/empreendimentos` (admin)

| Método e rota | O que faz |
|---|---|
| `GET /empreendimentos` · `POST /empreendimentos` | Listar e criar (multipart `anexos`, até 10 MB). |
| `GET/PUT/DELETE /empreendimentos/:id` | Detalhe, edição e exclusão lógica. |
| `GET /empreendimentos/:id/imoveis` | Imóveis do empreendimento. |

## Imóveis — `/imoveis`

| Método e rota | Quem | O que faz |
|---|---|---|
| `POST /imoveis` | admin | Cria o imóvel e a vistoria de entrega. |
| `GET /imoveis?empreendimentoid=` · `GET /imoveis/todos` | admin | Listagens. |
| `GET /imoveis/orfaos` | admin | Imóveis sem vistoria (consistência). |
| `GET /imoveis/cliente/:idcliente` · `.../disponiveis` | admin | Imóveis de um cliente. |
| `GET/PUT/DELETE /imoveis/:idimovel` | admin | Detalhe, edição e exclusão lógica. |
| `GET /imoveis/:idimovel/vistorias` | admin | Vistorias do imóvel. |
| `GET /imoveis/me` · `GET /imoveis/me/:idimovel` | cliente | Os próprios imóveis. |

## Vistorias — `/vistorias`

As mudanças de status seguem a máquina de estados (tabela no [README](../README.md#fluxo-completo-da-vistoria)).
`GET /vistorias/:id` devolve `acoes`: o que o usuário logado pode fazer agora.

### Cliente

| Método e rota | O que faz |
|---|---|
| `GET /vistorias/minhas` | Todas as vistorias do cliente. |
| `GET /vistorias/minhas/pendentes-agendamento` · `.../pendentes-validacao` · `.../aguardando-validacao` | Pendências. |
| `POST /vistorias/solicitar` | Pede vistoria periódica ou de saída para um imóvel sem vistoria aberta. |
| `PUT /vistorias/:id/agendar` | Marca a data. |
| `PUT /vistorias/:id/validar` · `PUT /vistorias/:id/rejeitar` | Valida ou rejeita (com motivo) o relatório. |

### Vistoriador

| Método e rota | O que faz |
|---|---|
| `GET /vistorias/disponiveis` · `GET /vistorias/minhas-vistoriador` | Agenda (com rua e cidade). |
| `GET /vistorias/historico?pagina=&busca=` | Vistorias finalizadas, paginadas. |
| `PUT /vistorias/:id/iniciar` · `PUT /vistorias/:id/finalizar` | Início e fim. |
| `GET /vistorias/:id/coleta` · `PUT /vistorias/:id/coleta` | Carrega e salva o rascunho da coleta (cômodos, estados, observações). |
| `POST /vistorias/:id/fotos` | Envia uma foto (multipart `foto` + `comodo`; JPEG/PNG, até 10 MB, 10 por cômodo). |
| `DELETE /vistorias/:id/fotos/:idfoto` | Apaga a foto. |
| `POST /vistorias/:id/coleta/enviar` | Gera o relatório com o que está salvo (202; geração em segundo plano). |
| `POST /relatorio/gerar` | Forma antiga: envia formulário e fotos de uma vez. |

### Admin

| Método e rota | O que faz |
|---|---|
| `GET /vistorias?status=&idempreendimento=&vistoriador=&busca=&de=&ate=&pagina=&porPagina=` | Lista filtrada: `{ itens, total, pagina, porPagina }`. |
| `GET /vistorias/painel` | Indicadores do painel. |
| `POST /vistorias` | Cria vistoria para um imóvel. |
| `PUT /vistorias/:id/atribuir` | Atribui ou troca o vistoriador. |
| `PUT /vistorias/:id/cancelar` · `.../pedir-revisao` · `.../encerrar` | Decisões do admin (com motivo/parecer). |
| `POST /vistorias/:id/relatorio/regerar` | Gera nova versão do relatório. |
| `PUT /vistorias/:id` · `DELETE /vistorias/:id` | Corrige datas e observações (não o status); exclui. |

### Por id (quem pode ver a vistoria)

| Método e rota | O que faz |
|---|---|
| `GET /vistorias/:id` | Detalhe, com `acoes` e situação da geração do relatório. |
| `PUT /vistorias/:id/reagendar` | Nova data + motivo (cliente dono, vistoriador atribuído ou admin; antes do início). |
| `GET /vistorias/:id/eventos` | Histórico de status (auditoria). |
| `GET /vistorias/:id/relatorio` | PDF atual (em produção, redireciona para URL assinada de 10 min). |
| `GET /vistorias/:id/relatorios` | Versões do relatório. |
| `GET /vistorias/:id/fotos/:idfoto` | Foto da coleta. |
