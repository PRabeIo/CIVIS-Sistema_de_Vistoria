import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./pages/styles/navbar.css";
import { AppLayout } from "./layout/AppLayout";
import { ProtectedRoute, RoleRoute } from "./layout/RotasProtegidas";

// Página inicial e login
import Inicial from "./pages/Inicial/Inicial";
import Login from "./pages/Login/login";
import CadastroLogin from "./pages/Cadastro/CadastroLogin";
import Legal from "./pages/Legal/Legal";

// Home de cada tipo de usuário
import PainelAdmin from "./pages/HomeAdm/Painel/PainelAdmin";
import HomeCliente from "./pages/HomeCliente/HomeCliente";
import HomeVistoriador from "./pages/HomeVistoriador/Home";

// Páginas do administrador
import Funcionarios from "./pages/HomeAdm/Funcionarios/Funcionarios";
import CadastrarFuncionario from "./pages/HomeAdm/Funcionarios/CadastroFuncionario/CadastrarFuncionario";
import EditarFuncionario from "./pages/HomeAdm/Funcionarios/EditarFuncionario/EditarFuncionario";
import Empreendimentos from "./pages/HomeAdm/Empreendimentos/Empreendimentos";
import CadastrarEmpreendimento from "./pages/HomeAdm/Empreendimentos/CadastroEmpreendimento/CadastrarEmpreendimento";
import Imoveis from "./pages/HomeAdm/Imoveis/Imoveis";
import CadastrarImovel from "./pages/HomeAdm/Imoveis/CadastrarImovel/CadastrarImovel";
import EditarImovel from "./pages/HomeAdm/Imoveis/EditarImovel/EditarImovel";
import Clientes from "./pages/HomeAdm/Clientes/Clientes";
import CadastrarCliente from "./pages/HomeAdm/Clientes/CadastrarCliente/CadastrarCliente";
import EditarCliente from "./pages/HomeAdm/Clientes/EditarCliente/EditarCliente";
import PerfilAdministrador from "./pages/HomeAdm/Perfil/PerfilAdministrador";
import EditarPerfilAdministrador from "./pages/HomeAdm/Perfil/EditarPerfilAdministrador";

// Páginas do cliente
import AgendarVistoria from "./pages/HomeCliente/AgendarVistoria/AgendarVistoria";
import ValidarVistoria from "./pages/HomeCliente/ValidarVistoria/ValidarVistoria";
import SolicitarNovaVistoria from "./pages/HomeCliente/SolicitarNovaVistoria/SolicitarNovaVistoria";
import SolicitarVistoria from "./pages/HomeCliente/SolicitarVistoria/SolicitarVistoria";
import PerfilCliente from "./pages/HomeCliente/Perfil/PerfilCliente";
import EditarPerfilCliente from "./pages/HomeCliente/Perfil/EditarPerfilCliente";
import VistoriaPage, { RedirecionarVistoria } from "./pages/Vistoria/VistoriaPage";

// Páginas do vistoriador
import CriarRelatorioPage from "./pages/HomeVistoriador/CriarRelatorio/CriarRelatorioPage";
import PerfilVistoriador from "./pages/HomeVistoriador/Perfil/PerfilVistoriador";
import EditarPerfilVistoriador from "./pages/HomeVistoriador/Perfil/EditarPerfilVistoriador";
import HistoricoVistoriador from "./pages/HomeVistoriador/Historico/HistoricoVistoriador";
import IniciarVistoriaDetalhesPage from "./pages/HomeVistoriador/IniciarVistoria/IniciarVistoriaDetalhesPage";
import { useAuth } from "./auth/useAuth";
import { ROTAS, ROTAS_ANTIGAS_VISTORIA } from "./rotas";
import { EsqueciSenha, RedefinirSenha } from "./pages/Login/RecuperarSenha";

/** A home muda conforme o papel. */
function HomePorPapel() {
  const { usuario } = useAuth();
  if (usuario?.tipo === "admin") return <PainelAdmin />; // U6
  if (usuario?.tipo === "cliente") return <HomeCliente />;
  if (usuario?.tipo === "vistoriador") return <HomeVistoriador />;
  return <Navigate to={ROTAS.login} replace />;
}

function App() {
  // U2: rotas públicas soltas; as logadas passam por ProtectedRoute (login) → AppLayout (navbar + rodapé)
  // → RoleRoute (papel). Ninguém mais monta a própria Navbar.
  return (
    <BrowserRouter>
      <Routes>
        <Route path={ROTAS.inicial} element={<Inicial />} />
        <Route path={ROTAS.login} element={<Login />} />
        <Route path={ROTAS.cadastro} element={<CadastroLogin />} />
        <Route path={ROTAS.termos} element={<Legal tipo="termos" />} />
        <Route path={ROTAS.privacidade} element={<Legal tipo="privacidade" />} />
        <Route path={ROTAS.esqueciSenha} element={<EsqueciSenha />} />
        <Route path={ROTAS.redefinirSenha} element={<RedefinirSenha />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path={ROTAS.home} element={<HomePorPapel />} />
            {/* U7: um detalhe para os 3 papéis (o backend decide o acesso); endereços antigos redirecionam */}
            <Route path={ROTAS.vistoria()} element={<VistoriaPage />} />
            {ROTAS_ANTIGAS_VISTORIA.map((antiga) => (
              <Route key={antiga} path={antiga} element={<RedirecionarVistoria />} />
            ))}

            <Route element={<RoleRoute papeis={["admin"]} />}>
              <Route path={ROTAS.admin.funcionarios} element={<Funcionarios />} />
              <Route path={ROTAS.admin.cadastrarFuncionario} element={<CadastrarFuncionario />} />
              <Route path={ROTAS.admin.editarFuncionario()} element={<EditarFuncionario />} />
              <Route path={ROTAS.admin.empreendimentos} element={<Empreendimentos />} />
              <Route path={ROTAS.admin.cadastrarEmpreendimento} element={<CadastrarEmpreendimento />} />
              <Route path={ROTAS.admin.clientes} element={<Clientes />} />
              <Route path={ROTAS.admin.cadastrarCliente} element={<CadastrarCliente />} />
              <Route path={ROTAS.admin.editarCliente()} element={<EditarCliente />} />
              <Route path={ROTAS.admin.imoveis} element={<Imoveis />} />
              <Route path={ROTAS.admin.cadastrarImovel} element={<CadastrarImovel />} />
              <Route path={ROTAS.admin.editarImovel()} element={<EditarImovel />} />
              <Route path={ROTAS.admin.perfil} element={<PerfilAdministrador />} />
              <Route path={ROTAS.admin.editarPerfil} element={<EditarPerfilAdministrador />} />
            </Route>

            <Route element={<RoleRoute papeis={["cliente"]} />}>
              <Route path={ROTAS.cliente.agendarVistoria} element={<AgendarVistoria />} />
              <Route path={ROTAS.cliente.validarVistoria} element={<ValidarVistoria />} />
              <Route path={ROTAS.cliente.reagendarVistoria} element={<SolicitarNovaVistoria />} />
              <Route path={ROTAS.cliente.solicitarVistoria} element={<SolicitarVistoria />} />
              <Route path={ROTAS.cliente.perfil} element={<PerfilCliente />} />
              <Route path={ROTAS.cliente.editarPerfil} element={<EditarPerfilCliente />} />
            </Route>

            <Route element={<RoleRoute papeis={["vistoriador"]} />}>
              <Route path={ROTAS.vistoriador.iniciarVistoria()} element={<IniciarVistoriaDetalhesPage />} />
              <Route path={ROTAS.vistoriador.criarRelatorio()} element={<CriarRelatorioPage />} />
              <Route path={ROTAS.vistoriador.historico} element={<HistoricoVistoriador />} />
              <Route path={ROTAS.vistoriador.perfil} element={<PerfilVistoriador />} />
              <Route path={ROTAS.vistoriador.editarPerfil} element={<EditarPerfilVistoriador />} />
            </Route>

            <Route path="*" element={<Navigate to={ROTAS.home} replace />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
