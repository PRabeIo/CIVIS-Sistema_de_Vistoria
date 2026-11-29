// U7: ações de cliente e vistoriador no detalhe da vistoria. Só aparecem as que o backend libera
// (`acoes`, calculadas pela máquina de estados para quem está vendo); as do admin ficam na página.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ROTAS } from "../../rotas";
import { apiFetch } from "../../services/api";
import { avisar, Button, ConfirmDialog, STATUS, Textarea } from "../../ui";

interface Props {
  vistoria: { idvistoria: number; status: string; acoes?: string[] };
  papel?: string;
  aoConcluir: () => void;
}

export function AcoesVistoria({ vistoria, papel, aoConcluir }: Props) {
  const navigate = useNavigate();
  const acoes = vistoria.acoes ?? [];
  const id = vistoria.idvistoria;
  const [dialogo, setDialogo] = useState<"validar" | "rejeitar" | "finalizar" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erroMotivo, setErroMotivo] = useState("");

  const executar = async (acao: string, corpo?: object) => {
    const resposta = await apiFetch<{ status?: string }>(`/vistorias/${id}/${acao}`, {
      method: "PUT",
      ...(corpo ? { body: JSON.stringify(corpo) } : {}),
    });
    return resposta;
  };

  const confirmarDialogo = async () => {
    try {
      if (dialogo === "validar") {
        await executar("validar");
        avisar.sucesso("Relatório validado. Obrigado!");
      } else if (dialogo === "rejeitar") {
        if (!motivo.trim()) {
          setErroMotivo("Conte o que precisa ser corrigido.");
          return;
        }
        const v = await executar("rejeitar", { motivo: motivo.trim() });
        avisar.info(
          v?.status === STATUS.emAnaliseAdmin
            ? "Relatório rejeitado. Como o limite de correções foi atingido, a construtora vai analisar o caso."
            : "Relatório rejeitado. O vistoriador vai corrigir e enviar uma nova versão.",
        );
      } else if (dialogo === "finalizar") {
        await executar("finalizar");
        avisar.sucesso("Vistoria finalizada.");
      }
      setDialogo(null);
      setMotivo("");
      aoConcluir();
    } catch (erro) {
      avisar.erro((erro as Error).message);
    }
  };

  const iniciar = async () => {
    try {
      await executar("iniciar");
      navigate(ROTAS.vistoriador.iniciarVistoria(String(id)));
    } catch (erro) {
      avisar.erro((erro as Error).message);
    }
  };

  const botoes = [];
  if (acoes.includes("agendar")) {
    botoes.push(
      <Link key="agendar" className="ui-botao ui-botao--primario" to={`${ROTAS.cliente.agendarVistoria}?vistoria=${id}`}>
        Agendar vistoria
      </Link>,
    );
  }
  // reagendar pelo cliente tem tela própria; vistoriador e admin reagendam pelo contato com o cliente
  if (acoes.includes("reagendar") && papel === "cliente") {
    botoes.push(
      <Link key="reagendar" className="ui-botao ui-botao--secundario" to={`${ROTAS.cliente.reagendarVistoria}?vistoria=${id}`}>
        Reagendar
      </Link>,
    );
  }
  if (acoes.includes("validar")) {
    botoes.push(
      <Button key="validar" onClick={() => setDialogo("validar")}>
        Validar relatório
      </Button>,
    );
  }
  if (acoes.includes("rejeitar")) {
    botoes.push(
      <Button key="rejeitar" variante="secundario" onClick={() => setDialogo("rejeitar")}>
        Pedir correção
      </Button>,
    );
  }
  if (acoes.includes("iniciar")) {
    botoes.push(
      <Button key="iniciar" onClick={iniciar}>
        Iniciar vistoria
      </Button>,
    );
  }
  if (acoes.includes("gerarRelatorio")) {
    botoes.push(
      <Link key="continuar" className="ui-botao ui-botao--primario" to={ROTAS.vistoriador.iniciarVistoria(String(id))}>
        {vistoria.status === STATUS.emRevisao ? "Corrigir relatório" : "Continuar vistoria"}
      </Link>,
    );
  }
  if (acoes.includes("finalizar")) {
    botoes.push(
      <Button key="finalizar" onClick={() => setDialogo("finalizar")}>
        Finalizar vistoria
      </Button>,
    );
  }

  if (!botoes.length) return null;

  const textos = {
    validar: { titulo: "Validar o relatório?", confirmar: "Validar", mensagem: "Você confirma que o relatório descreve o imóvel como você o recebeu." },
    rejeitar: { titulo: "Pedir correção do relatório?", confirmar: "Enviar para correção", mensagem: undefined },
    finalizar: { titulo: "Finalizar a vistoria?", confirmar: "Finalizar", mensagem: "O cliente já validou o relatório. Depois de finalizada, a vistoria não muda mais." },
  } as const;
  const atual = dialogo ? textos[dialogo] : null;

  return (
    <section className="vistoria-acoes" aria-label="Próximo passo">
      {botoes}
      <ConfirmDialog
        aberto={Boolean(dialogo)}
        titulo={atual?.titulo ?? ""}
        textoConfirmar={atual?.confirmar}
        onConfirmar={confirmarDialogo}
        onCancelar={() => {
          setDialogo(null);
          setErroMotivo("");
        }}
      >
        {atual?.mensagem ? <p className="ui-dialogo__mensagem">{atual.mensagem}</p> : null}
        {dialogo === "rejeitar" ? (
          <Textarea
            rotulo="O que precisa ser corrigido?"
            rows={4}
            maxLength={1000}
            value={motivo}
            erro={erroMotivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              setErroMotivo("");
            }}
          />
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
