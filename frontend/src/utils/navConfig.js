import { ROTAS } from "../rotas";

export const NAV_BY_TIPO = {
  admin: [
    { label: "Painel", to: ROTAS.home }, // U6: o painel é a home do admin
    { label: "Empreendimentos", to: ROTAS.admin.empreendimentos },
    { label: "Funcionários", to: ROTAS.admin.funcionarios },
    { label: "Clientes", to: ROTAS.admin.clientes },
    { label: "Perfil", to: ROTAS.admin.perfil },
  ],

  vistoriador: [
    { label: "Home", to: ROTAS.home },
    { label: "Histórico", to: ROTAS.vistoriador.historico },
    { label: "Perfil", to: ROTAS.vistoriador.perfil },
  ],

  cliente: [
    { label: "Home", to: ROTAS.home },
    { label: "Agendar Vistoria", to: ROTAS.cliente.agendarVistoria },
    { label: "Validar Vistoria", to: ROTAS.cliente.validarVistoria },
    { label: "Nova Vistoria", to: ROTAS.cliente.solicitarVistoria },
    { label: "Perfil", to: ROTAS.cliente.perfil },
  ],
};
