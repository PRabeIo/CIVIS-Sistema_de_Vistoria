import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input, Select, Skeleton, Table, Textarea } from ".";

describe("U1: campos do design system", () => {
  it("Input liga o rótulo ao campo e anuncia o erro", () => {
    render(<Input rotulo="CPF" erro="CPF inválido." dica="Só números" defaultValue="123" />);
    const campo = screen.getByLabelText("CPF");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveAccessibleDescription("Só números CPF inválido.");
    expect(screen.getByRole("alert")).toHaveTextContent("CPF inválido.");
  });

  it("sem erro, o campo não fica inválido", () => {
    render(<Textarea rotulo="Motivo" />);
    expect(screen.getByLabelText("Motivo")).not.toHaveAttribute("aria-invalid");
  });

  it("Select usa o id passado", () => {
    render(
      <Select rotulo="Tipo" id="tipo">
        <option>Periódica</option>
      </Select>,
    );
    expect(screen.getByLabelText("Tipo")).toHaveAttribute("id", "tipo");
  });
});

describe("U1: Table e Skeleton", () => {
  const colunas = [
    { titulo: "Nome", valor: (l: { id: number; nome: string }) => l.nome },
    { titulo: "Código", valor: (l: { id: number; nome: string }) => l.id },
  ];

  it("monta cabeçalho e células com o rótulo da coluna (cards no celular)", () => {
    render(<Table colunas={colunas} linhas={[{ id: 1, nome: "Ana" }]} chave={(l) => l.id} />);
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Nome", "Código"]);
    expect(screen.getByRole("cell", { name: "Ana" })).toHaveAttribute("data-label", "Nome");
  });

  it("sem linhas, mostra o texto de vazio", () => {
    render(<Table colunas={colunas} linhas={[]} chave={(l) => l.id} vazio="Nenhum cliente." />);
    expect(screen.getByText("Nenhum cliente.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("Skeleton anuncia o carregamento", () => {
    render(<Skeleton linhas={2} rotulo="Carregando vistorias" />);
    expect(screen.getByRole("status", { name: "Carregando vistorias" }).children).toHaveLength(2);
  });
});
