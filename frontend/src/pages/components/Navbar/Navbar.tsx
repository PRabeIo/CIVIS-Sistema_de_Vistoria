// U2: a única navegação do app (montada pelo AppLayout). T4: TypeScript; os itens viraram <Link>
// (antes eram <a href="#"> com navigate, que leitores de tela e "abrir em nova aba" não entendiam).
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { TipoUsuario } from "../../../auth/sessao";
import { useAuth } from "../../../auth/useAuth";
import { ROTAS } from "../../../rotas";
import { NAV_BY_TIPO } from "../../../utils/navConfig";

interface Props {
  /** Só para testes ou telas especiais: por padrão vem do usuário logado. */
  tipo?: TipoUsuario;
  onLogout?: () => void;
}

export default function Navbar({ tipo: tipoProp, onLogout }: Props = {}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { usuario, sair } = useAuth(); // U4: sem ler localStorage direto
  const tipo = tipoProp ?? usuario?.tipo;
  const links = tipo ? NAV_BY_TIPO[tipo] : [];

  const doLogout = () => {
    if (onLogout) return onLogout();
    sair();
    navigate(ROTAS.login);
  };

  return (
    <header className="civis-navbar">
      <Link className="civis-navbar__logo" to={ROTAS.home}>
        CIVIS
      </Link>

      <nav className={`civis-navbar__links ${menuOpen ? "is-open" : ""}`} id="menu-principal" aria-label="Principal">
        {links.map((l) => {
          const ativo = pathname === l.to;
          return (
            <Link
              key={l.label}
              to={l.to}
              className={`civis-navbar__link ${ativo ? "is-active" : ""}`}
              aria-current={ativo ? "page" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {l.label}
            </Link>
          );
        })}

        <button type="button" className="civis-navbar__logout civis-navbar__logout--mobile" onClick={doLogout}>
          Sair
        </button>
      </nav>

      <button
        type="button"
        className="civis-navbar__toggle"
        onClick={() => setMenuOpen((v) => !v)}
        aria-label="Menu"
        aria-expanded={menuOpen}
        aria-controls="menu-principal"
      >
        ☰
      </button>

      <button type="button" className="civis-navbar__logout civis-navbar__logout--desktop" onClick={doLogout}>
        Sair
      </button>
    </header>
  );
}
