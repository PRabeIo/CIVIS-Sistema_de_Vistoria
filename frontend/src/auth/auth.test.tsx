import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Login from "../pages/Login/login";
import { ToastProvider } from "../ui";
import { AuthProvider } from "./AuthProvider";
import { consumirSessaoExpirada, lerUsuario, marcarSessaoExpirada, salvarUsuario } from "./sessao";
import { useAuth } from "./useAuth";

afterEach(() => vi.unstubAllGlobals());

function Quem() {
  const { usuario, entrar, sair } = useAuth();
  return (
    <>
      <p>{usuario ? `${usuario.tipo} ${usuario.id}` : "ninguém"}</p>
      <button onClick={() => entrar({ tipo: "admin", id: 7, cargo: "Gerente" })}>entrar</button>
      <button onClick={sair}>sair</button>
    </>
  );
}

describe("U4: sessão no navegador", () => {
  it("lê o formato legado (type) e descarta lixo", () => {
    localStorage.setItem("usuario", JSON.stringify({ type: "cliente", id: 3 }));
    expect(lerUsuario()).toEqual({ tipo: "cliente", id: 3, cargo: null });
    localStorage.setItem("usuario", "{quebrado");
    expect(lerUsuario()).toBeNull();
    expect(localStorage.getItem("usuario")).toBeNull();
    localStorage.setItem("usuario", JSON.stringify({ tipo: "hacker", id: 1 }));
    expect(lerUsuario()).toBeNull();
  });

  it("aviso de sessão expirada é consumido uma vez", () => {
    expect(consumirSessaoExpirada()).toBe(false);
    marcarSessaoExpirada();
    expect(consumirSessaoExpirada()).toBe(true);
    expect(consumirSessaoExpirada()).toBe(false);
  });
});

describe("U4: AuthProvider", () => {
  it("começa com o usuário salvo, entra e sai (revogando no servidor)", () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetch);
    salvarUsuario({ tipo: "vistoriador", id: 2, cargo: null });
    render(
      <AuthProvider>
        <Quem />
      </AuthProvider>,
    );
    expect(screen.getByText("vistoriador 2")).toBeInTheDocument();

    fireEvent.click(screen.getByText("sair"));
    expect(screen.getByText("ninguém")).toBeInTheDocument();
    expect(localStorage.getItem("usuario")).toBeNull();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/logout$/), expect.anything());

    fireEvent.click(screen.getByText("entrar"));
    expect(screen.getByText("admin 7")).toBeInTheDocument();
    expect(lerUsuario()).toEqual({ tipo: "admin", id: 7, cargo: "Gerente" });
  });

  it("logout em outra aba também sai nesta", () => {
    salvarUsuario({ tipo: "admin", id: 1, cargo: null });
    render(
      <AuthProvider>
        <Quem />
      </AuthProvider>,
    );
    localStorage.removeItem("usuario");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "usuario" }));
    });
    expect(screen.getByText("ninguém")).toBeInTheDocument();
  });

  it("useAuth fora do provider avisa o erro de uso", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Quem />)).toThrow(/AuthProvider/);
    erro.mockRestore();
  });
});

describe("U4: tela de login", () => {
  function montarLogin() {
    return render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <Login />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );
  }

  it("avisa quando chegou aqui porque a sessão expirou", () => {
    marcarSessaoExpirada();
    montarLogin();
    expect(screen.getByText(/sua sessão expirou/i)).toBeInTheDocument();
  });

  it("sem sessão expirada, não mostra aviso", () => {
    montarLogin();
    expect(screen.queryByText(/sua sessão expirou/i)).not.toBeInTheDocument();
  });
});
