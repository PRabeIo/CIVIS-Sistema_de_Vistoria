import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import { salvarUsuario, type TipoUsuario } from "../auth/sessao";
import { AppLayout } from "./AppLayout";
import { ProtectedRoute, RoleRoute } from "./RotasProtegidas";

function montar(caminho: string, tipo?: TipoUsuario) {
  if (tipo) salvarUsuario({ tipo, id: 1, cargo: null });
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[caminho]}>
        <Routes>
          <Route path="/login" element={<p>tela de login</p>} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/home" element={<p>home</p>} />
              <Route element={<RoleRoute papeis={["admin"]} />}>
                <Route path="/clientes" element={<p>lista de clientes</p>} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("U2: rotas protegidas e layout único", () => {
  it("sem login, rota protegida leva ao login", () => {
    montar("/clientes");
    expect(screen.getByText("tela de login")).toBeInTheDocument();
  });

  it("logado com outro papel volta para a própria home", () => {
    montar("/clientes", "cliente");
    expect(screen.getByText("home")).toBeInTheDocument();
    expect(screen.queryByText("lista de clientes")).not.toBeInTheDocument();
  });

  it("papel certo vê a tela dentro do layout (navegação + rodapé)", () => {
    montar("/clientes", "admin");
    expect(screen.getByText("lista de clientes")).toBeInTheDocument();
    expect(screen.getAllByRole("banner")).toHaveLength(1); // uma só navegação
    expect(screen.getByText("Empreendimentos")).toBeInTheDocument(); // menu do admin
    expect(screen.getByRole("contentinfo")).toHaveTextContent("CIVIS");
    expect(screen.getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
  });
});

describe("U2: um só componente de navegação", () => {
  const telas = import.meta.glob<string>(["../pages/**/*.{jsx,tsx}", "!../pages/components/Navbar/**", "!../**/*.test.*"], {
    query: "?raw",
    import: "default",
    eager: true,
  });

  it("nenhuma tela monta a própria Navbar (quem monta é o AppLayout)", () => {
    expect(Object.keys(telas).length).toBeGreaterThan(30);
    const comNavbar = Object.entries(telas)
      .filter(([, codigo]) => /<Navbar\b|import Navbar\b/.test(codigo))
      .map(([arquivo]) => arquivo);
    expect(comNavbar).toEqual([]);
  });
});
