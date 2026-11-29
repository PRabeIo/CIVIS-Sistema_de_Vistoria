// U5: agendar (cliente escolhe a data de uma vistoria aguardando agendamento) e reagendar
// (muda a data de uma vistoria agendada, com motivo). react-hook-form + zod; erro em cada campo.
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ROTAS } from "../../../rotas";
import { apiFetch } from "../../../services/api";
import { avisar, Input, Select, Textarea } from "../../../ui";
import { rotuloTipo } from "../../../utils/tipoVistoria";
import { agoraHoraLocal, hojeLocal, schemaAgendamento, type DadosAgendamento } from "../../../validacao/agendamento";
import { aplicarErrosDaApi } from "../../../validacao/formulario";
import "../../styles/formulario.css";

interface Vistoria {
  idvistoria: number;
  nomeempreendimento?: string;
  bloco?: string;
  numero?: string;
  tipo?: string;
  status?: string;
}

const MODOS = {
  agendar: {
    titulo: "Agendar Vistoria",
    fonte: "/vistorias/minhas/pendentes-agendamento",
    filtro: (_v: Vistoria) => true,
    acao: "agendar",
    botao: "Agendar",
    ok: "Vistoria agendada.",
    vazio: "Nenhuma vistoria aguardando agendamento.",
    ajuda: "Escolha o imóvel e quando o vistoriador pode ir.",
  },
  reagendar: {
    titulo: "Reagendar Vistoria",
    fonte: "/vistorias/minhas",
    // F3: só vistorias agendadas (antes do início) podem mudar de data
    filtro: (v: Vistoria) => v.status === "Vistoria Agendada",
    acao: "reagendar",
    botao: "Reagendar",
    ok: "Vistoria reagendada.",
    vazio: "Nenhuma vistoria agendada. Só é possível mudar a data antes de a vistoria começar.",
    ajuda: "Escolha a vistoria, a nova data e o motivo da mudança.",
  },
} as const;

const CAMPOS = ["idvistoria", "dataagendada", "horaagendada", "motivo"] as const;

const rotulo = (v: Vistoria) =>
  v.nomeempreendimento
    ? `${v.nomeempreendimento} - Bloco ${v.bloco ?? ""}, Nº ${v.numero ?? ""}${v.tipo ? ` (${rotuloTipo(v.tipo)})` : ""}`
    : `Vistoria #${v.idvistoria}`;

export function FormularioAgendamento({ modo }: { modo: keyof typeof MODOS }) {
  const cfg = MODOS[modo];
  const reagendar = modo === "reagendar";
  const navigate = useNavigate();
  const [vistorias, setVistorias] = useState<Vistoria[] | null>(null);
  // U7: vindo do detalhe da vistoria (?vistoria=ID), já abre com ela escolhida e volta para ela
  const escolhida = useSearchParams()[0].get("vistoria");
  const voltarPara = escolhida ? ROTAS.vistoria(escolhida) : ROTAS.home;

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<DadosAgendamento>({
    resolver: zodResolver(schemaAgendamento({ exigeMotivo: reagendar })),
    mode: "onTouched",
    defaultValues: { idvistoria: "", dataagendada: "", horaagendada: "", motivo: "" },
  });

  useEffect(() => {
    apiFetch<Vistoria[]>(cfg.fonte)
      .then((lista) => setVistorias(Array.isArray(lista) ? lista.filter(cfg.filtro) : []))
      .catch((erro: Error) => {
        avisar.erro(erro.message || "Erro ao carregar vistorias.");
        setVistorias([]);
      });
  }, [cfg]);

  useEffect(() => {
    if (escolhida && vistorias?.some((v) => String(v.idvistoria) === escolhida)) setValue("idvistoria", escolhida);
  }, [escolhida, vistorias, setValue]);

  const hoje = useMemo(() => hojeLocal(), []);
  const data = watch("dataagendada");

  const enviar = handleSubmit(async ({ idvistoria, dataagendada, horaagendada, motivo }) => {
    try {
      await apiFetch(`/vistorias/${idvistoria}/${cfg.acao}`, {
        method: "PUT",
        body: JSON.stringify(reagendar ? { dataagendada, horaagendada, motivo } : { dataagendada, horaagendada }),
      });
      avisar.sucesso(cfg.ok);
      navigate(voltarPara);
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, setError, CAMPOS)) avisar.erro((erro as Error).message);
    }
  });

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <div className="page-header">
          <h1 className="titulo-centralizado">{cfg.titulo}</h1>
        </div>

        <form onSubmit={enviar} className="form-card form-pilha" noValidate>
          <p className="form-ajuda">{vistorias?.length === 0 ? cfg.vazio : cfg.ajuda}</p>

          <Select rotulo={reagendar ? "Vistoria" : "Imóvel"} erro={errors.idvistoria?.message} {...register("idvistoria")}>
            <option value="">{vistorias === null ? "Carregando..." : "-- Selecione --"}</option>
            {(vistorias ?? []).map((v) => (
              <option key={v.idvistoria} value={v.idvistoria}>
                {rotulo(v)}
              </option>
            ))}
          </Select>

          <Input rotulo="Data" type="date" min={hoje} erro={errors.dataagendada?.message} {...register("dataagendada")} />
          <Input
            rotulo="Hora"
            type="time"
            min={data === hoje ? agoraHoraLocal() : undefined}
            erro={errors.horaagendada?.message}
            {...register("horaagendada")}
          />
          {reagendar ? <Textarea rotulo="Motivo" rows={3} maxLength={1000} erro={errors.motivo?.message} {...register("motivo")} /> : null}

          <div className="form-actions">
            <button type="button" className="ui-botao ui-botao--secundario" onClick={() => navigate(voltarPara)}>
              Voltar
            </button>
            <button type="submit" className="ui-botao ui-botao--primario" disabled={isSubmitting || vistorias?.length === 0}>
              {isSubmitting ? "Enviando..." : cfg.botao}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
