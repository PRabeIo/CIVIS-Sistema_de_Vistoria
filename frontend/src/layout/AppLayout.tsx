// U2: layout único das telas logadas: navegação + conteúdo + rodapé.
// As telas não montam mais a própria Navbar; o roteador encaixa cada uma no <Outlet />.
import { Link, Outlet } from "react-router-dom";
import Navbar from "../pages/components/Navbar/Navbar";
import { ROTAS } from "../rotas";
import "./layout.css";

export function AppLayout() {
  return (
    <div className="app-layout">
      <Navbar />
      <div className="app-layout__conteudo">
        <Outlet />
      </div>
      <footer className="app-layout__rodape">
        <span>© {new Date().getFullYear()} CIVIS · Sistema de Vistoria</span>
        <nav aria-label="Documentos">
          <Link to={ROTAS.termos}>Termos de uso</Link>
          <Link to={ROTAS.privacidade}>Privacidade</Link>
        </nav>
      </footer>
    </div>
  );
}
