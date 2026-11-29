import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { avisar, Button, confirmar, ConfirmDialog, EmptyState, StatusBadge, STATUS, ToastProvider, tomDoStatus, useToast } from ".";

describe("U1: status da vistoria", () => {
  it("cada status tem uma cor; desconhecido é neutro", () => {
    for (const s of Object.values(STATUS)) expect(tomDoStatus(s)).toMatch(/sucesso|alerta|perigo|info|neutro/);
    expect(tomDoStatus(STATUS.finalizada)).toBe("sucesso");
    expect(tomDoStatus(STATUS.emAnaliseAdmin)).toBe("perigo");
    expect(tomDoStatus("Outro")).toBe("neutro");
    expect(tomDoStatus(undefined)).toBe("neutro");
  });

  it("StatusBadge usa a classe do tom", () => {
    render(<StatusBadge status={STATUS.agendada} />);
    expect(screen.getByText(STATUS.agendada)).toHaveClass("ui-badge", "ui-badge--info");
  });
});

describe("U1: Button e EmptyState", () => {
  it("botão é type=button por padrão e aplica a variante", () => {
    render(<Button variante="perigo">Excluir</Button>);
    const b = screen.getByRole("button", { name: "Excluir" });
    expect(b).toHaveAttribute("type", "button");
    expect(b).toHaveClass("ui-botao--perigo");
  });

  it("estado vazio anuncia o título", () => {
    render(<EmptyState titulo="Nada por aqui">Cadastre o primeiro imóvel.</EmptyState>);
    expect(screen.getByRole("status")).toHaveTextContent("Nada por aqui");
  });
});

describe("U1/U3: ConfirmDialog", () => {
  it("confirma, cancela com Esc e foca o Cancelar ao abrir", () => {
    const onConfirmar = vi.fn();
    const onCancelar = vi.fn();
    render(
      <ConfirmDialog aberto titulo="Cancelar vistoria?" onConfirmar={onConfirmar} onCancelar={onCancelar}>
        Esta ação avisa o cliente.
      </ConfirmDialog>,
    );
    expect(screen.getByRole("alertdialog", { name: "Cancelar vistoria?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancelar).toHaveBeenCalledTimes(1);
  });

  it("exclusão destrutiva só libera depois de digitar o nome", () => {
    const onConfirmar = vi.fn();
    render(
      <ConfirmDialog aberto perigoso titulo="Excluir imóvel" digitarParaConfirmar="Apto 101" textoConfirmar="Excluir" onConfirmar={onConfirmar} onCancelar={() => {}} />,
    );
    const excluir = screen.getByRole("button", { name: "Excluir" });
    expect(excluir).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Apto 101" } });
    expect(excluir).toBeEnabled();
  });

  it("fechado não renderiza nada", () => {
    const { container } = render(<ConfirmDialog aberto={false} titulo="x" onConfirmar={() => {}} onCancelar={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("U1/U3: Toast", () => {
  function Disparar() {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast.sucesso("Salvo!")}>ok</button>
        <button onClick={() => toast.erro("Falhou")}>erro</button>
      </>
    );
  }

  it("mostra sucesso (status) e erro (alert) e some sozinho", () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider duracaoMs={1000}>
          <Disparar />
        </ToastProvider>,
      );
      fireEvent.click(screen.getByText("ok"));
      fireEvent.click(screen.getByText("erro"));
      expect(screen.getByRole("alert")).toHaveTextContent("Falhou");
      expect(screen.getByText("Salvo!")).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(screen.queryByText("Salvo!")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("fora do provider, useToast avisa o erro de uso", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Disparar />)).toThrow(/ToastProvider/);
    erro.mockRestore();
  });
});

describe("U3: avisar e confirmar (no lugar de alert/confirm)", () => {
  it("avisar mostra toast do tipo certo", () => {
    render(<ToastProvider>{null}</ToastProvider>);
    act(() => {
      avisar.erro("Erro ao salvar");
      avisar.sucesso("Salvo!");
      avisar.info("Sessão expirada");
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Erro ao salvar");
    expect(screen.getByText("Salvo!").closest(".ui-toast")).toHaveClass("ui-toast--sucesso");
    expect(screen.getByText("Sessão expirada").closest(".ui-toast")).toHaveClass("ui-toast--info");
  });

  it("confirmar resolve true ao confirmar e false ao cancelar", async () => {
    render(<ToastProvider>{null}</ToastProvider>);
    let p!: Promise<boolean>;
    act(() => {
      p = confirmar({ titulo: "Excluir imóvel?", mensagem: "Linha 1\nLinha 2", textoConfirmar: "Excluir" });
    });
    expect(screen.getByRole("alertdialog", { name: "Excluir imóvel?" })).toHaveTextContent("Linha 1");
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await expect(p).resolves.toBe(true);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    act(() => {
      p = confirmar("Gerar o relatório?");
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await expect(p).resolves.toBe(false);
  });

  it("confirmações em sequência aparecem uma de cada vez", async () => {
    render(<ToastProvider>{null}</ToastProvider>);
    let a!: Promise<boolean>;
    let b!: Promise<boolean>;
    act(() => {
      a = confirmar("Primeira?");
      b = confirmar("Segunda?");
    });
    expect(screen.getByRole("alertdialog", { name: "Primeira?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await expect(a).resolves.toBe(true);
    expect(await screen.findByRole("alertdialog", { name: "Segunda?" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await expect(b).resolves.toBe(false);
  });

  it("exclusão pede o nome digitado", async () => {
    render(<ToastProvider>{null}</ToastProvider>);
    let p!: Promise<boolean>;
    act(() => {
      p = confirmar({ titulo: "Excluir cliente?", digitarParaConfirmar: "Ana", perigoso: true, textoConfirmar: "Excluir" });
    });
    const excluir = screen.getByRole("button", { name: "Excluir" });
    expect(excluir).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Ana" } });
    fireEvent.click(excluir);
    await expect(p).resolves.toBe(true);
  });

  it("sem provider, confirmar resolve false (não trava a tela)", async () => {
    await expect(confirmar("x")).resolves.toBe(false);
  });
});
