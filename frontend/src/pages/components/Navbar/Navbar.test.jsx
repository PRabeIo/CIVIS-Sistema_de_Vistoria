import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Navbar from "./Navbar";
import { AuthProvider } from "../../../auth/AuthProvider";

function renderNavbar(props) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/home"]}>
        <Navbar {...props} />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("Navbar", () => {
  it("mostra os links do tipo de usuário", () => {
    renderNavbar({ tipo: "admin" });
    expect(screen.getByText("Empreendimentos")).toBeInTheDocument();
    expect(screen.queryByText("Agendar Vistoria")).not.toBeInTheDocument();
  });

  it("Sair revoga a sessão no servidor e limpa o usuário local", () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetch);
    localStorage.setItem("usuario", JSON.stringify({ tipo: "cliente", id: 1 }));
    renderNavbar({});

    expect(screen.getByText("Agendar Vistoria")).toBeInTheDocument(); // menu do cliente, vindo do AuthProvider
    fireEvent.click(screen.getAllByText("Sair")[0]);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/logout$/),
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
    expect(localStorage.getItem("usuario")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("T4/U11: itens são links de verdade e a página atual tem aria-current", () => {
    renderNavbar({ tipo: "admin" });
    const painel = screen.getByRole("link", { name: "Painel" });
    expect(painel).toHaveAttribute("href", "/home");
    expect(painel).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Clientes" })).toHaveAttribute("href", "/clientes");
    expect(screen.getByRole("link", { name: "Clientes" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
  });
});
