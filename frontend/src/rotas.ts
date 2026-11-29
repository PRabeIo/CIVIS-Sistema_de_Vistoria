// B10: endereços das telas num só lugar. App.jsx monta as rotas a partir daqui e o teste
// src/test/rotas.test.js garante que todo link/navigate do código aponta para uma rota existente.

export const ROTAS = {
  inicial: "/",
  login: "/login",
  cadastro: "/cadastro-login",
  home: "/home", // a home muda conforme o papel
  vistoria: (id: string | number = ":id") => `/vistorias/${id}`, // U7: detalhe único para os 3 papéis
  termos: "/termos", // S11
  privacidade: "/privacidade", // S11
  esqueciSenha: "/esqueci-senha", // E3
  redefinirSenha: "/redefinir-senha", // E3 (link do e-mail)

  admin: {
    funcionarios: "/funcionarios",
    cadastrarFuncionario: "/cadastrar-funcionario",
    editarFuncionario: (id: string | number = ":id") => `/editar-funcionario/${id}`,
    empreendimentos: "/empreendimentos",
    cadastrarEmpreendimento: "/cadastrar-empreendimento",
    clientes: "/clientes",
    cadastrarCliente: "/cadastrar-cliente",
    editarCliente: (id: string | number = ":id") => `/editar-cliente/${id}`,
    imoveis: "/imoveis",
    cadastrarImovel: "/cadastrar-imovel",
    editarImovel: (id: string | number = ":id") => `/editar-imovel/${id}`,
    perfil: "/admin/perfil",
    editarPerfil: "/admin/editar-perfil",
  },

  cliente: {
    agendarVistoria: "/agendar-vistoria",
    validarVistoria: "/validar-vistoria",
    reagendarVistoria: "/reagendar-vistoria",
    solicitarVistoria: "/solicitar-vistoria", // F4
    perfil: "/perfil-cliente",
    editarPerfil: "/editar-perfil-cliente",
  },

  vistoriador: {
    coleta: (id: string | number = ":id") => `/vistoriador/coleta/${id}`, // U9: coleta em campo (passos + fotos)
    historico: "/vistoriador/historico", // U10
    perfil: "/vistoriador/perfil",
    editarPerfil: "/vistoriador/editar-perfil",
  },
};

/** Padrões (com ":id") de todas as rotas de um grupo, para o App e o teste de links. */
type Rota = string | ((id?: string | number) => string);

export function padroes(grupo: Record<string, Rota>): string[] {
  return Object.values(grupo).flatMap((v) => (typeof v === "function" ? [v()] : typeof v === "string" ? [v] : []));
}

export const ROTAS_PUBLICAS = [
  ROTAS.inicial,
  ROTAS.login,
  ROTAS.cadastro,
  ROTAS.termos,
  ROTAS.privacidade,
  ROTAS.esqueciSenha,
  ROTAS.redefinirSenha,
];
export const ROTAS_POR_PAPEL: Record<"admin" | "cliente" | "vistoriador", string[]> = {
  admin: [ROTAS.home, ROTAS.vistoria(), ...padroes(ROTAS.admin)],
  cliente: [ROTAS.home, ROTAS.vistoria(), ...padroes(ROTAS.cliente)],
  vistoriador: [ROTAS.home, ROTAS.vistoria(), ...padroes(ROTAS.vistoriador)],
};

/** U7: endereços antigos do detalhe da vistoria (links de e-mails já enviados) → `/vistorias/:id`. */
/** U9: telas antigas da coleta (dados gerais e criar relatório) → `/vistoriador/coleta/:id`. */
export const ROTAS_ANTIGAS_COLETA = ["/vistoriador/iniciar-vistoria-detalhes/:id", "/vistoriador/criar-relatorio/:id"];

export const ROTAS_ANTIGAS_VISTORIA = ["/vistoria-detalhes/:id", "/cliente/vistoria/:id", "/vistoriador/vistoria/:id"];
