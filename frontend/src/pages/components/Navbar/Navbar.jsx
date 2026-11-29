
import React, { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { NAV_BY_TIPO } from "../../../utils/navConfig";
import { useAuth } from "../../../auth/useAuth";

export default function Navbar({ onLogout = undefined, tipo: tipoProp = undefined, userId: userIdProp = undefined } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const { usuario, sair } = useAuth(); // U4: sem ler localStorage direto
  const tipo = tipoProp ?? usuario?.tipo ?? null;
  const userId = userIdProp ?? usuario?.id ?? null;

  const links = useMemo(() => {
    const ctx = { userId };
    return (NAV_BY_TIPO[tipo] || []).map((item) => {
      const to = typeof item.to === "function" ? item.to(ctx) : item.to;
      return { ...item, to, isActive: location.pathname === to };
    });
  }, [tipo, location.pathname, userId]);

  const doLogout = () => {
    if (onLogout) return onLogout();
    sair();
    navigate("/login");
  };

  return (
    <header className="civis-navbar">
      <div
        className="civis-navbar__logo"
        role="button"
        tabIndex={0}
        onClick={() => navigate("/home")}
        onKeyDown={(e) => e.key === "Enter" && navigate("/home")}
      >
        CIVIS
      </div>

      <nav className={`civis-navbar__links ${menuOpen ? "is-open" : ""}`}>
        {links.map((l) => (
          <a
            key={l.label}
            href="#"
            className={`civis-navbar__link ${l.isActive ? "is-active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              navigate(l.to);
            }}
          >
            {l.label}
          </a>
        ))}

        <button className="civis-navbar__logout civis-navbar__logout--mobile" onClick={doLogout}>
          Sair
        </button>
      </nav>

      <button
        className="civis-navbar__toggle"
        onClick={() => setMenuOpen((v) => !v)}
        aria-label="Menu"
      >
        ☰
      </button>

      <button className="civis-navbar__logout civis-navbar__logout--desktop" onClick={doLogout}>
        Sair
      </button>
    </header>
  );
}