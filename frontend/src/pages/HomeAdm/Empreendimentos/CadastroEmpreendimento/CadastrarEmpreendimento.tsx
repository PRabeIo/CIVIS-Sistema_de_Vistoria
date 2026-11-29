// U5: react-hook-form + zod (empreendimentoCriacao), erro em cada campo. Com o CEP completo,
// preenche estado, cidade e rua pelo ViaCEP; a pessoa pode corrigir depois.
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import type { z } from "zod";
import "../../../styles/formulario.css";
import { apiFetch, IMAGENS_ACEITAS } from "../../../../services/api";
import { buscarCep } from "../../../../services/cep";
import { chaves, useAtualizarLista } from "../../../../services/consultas";
import { avisar, Input, Select } from "../../../../ui";
import { estadosECidades } from "../../../../utils/estadosECidades";
import { mascararCep } from "../../../../utils/mascaras";
import { aplicarErrosDaApi } from "../../../../validacao/formulario";
import { empreendimentoCriacao } from "../../../../validacao/regras";

const CAMPOS = ["nome", "construtora", "estado", "cidade", "cep", "rua"];
const ESTADOS = Object.keys(estadosECidades);

function CadastrarEmpreendimento() {
  const navigate = useNavigate();
  const atualizar = useAtualizarLista();
  const [anexo, setAnexo] = useState<File | null>(null);
  const [buscandoCep, setBuscandoCep] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof empreendimentoCriacao>, unknown, z.output<typeof empreendimentoCriacao>>({
    resolver: zodResolver(empreendimentoCriacao),
    mode: "onTouched",
    defaultValues: { nome: "", construtora: "", estado: "", cidade: "", cep: "", rua: "" },
  });
  const estado = watch("estado");
  const cidade = watch("cidade");

  const preencherPeloCep = async (cep: string) => {
    setBuscandoCep(true);
    const end = await buscarCep(cep);
    setBuscandoCep(false);
    if (!end) {
      avisar.info("CEP não encontrado. Preencha o endereço à mão.");
      return;
    }
    const opcoes = { shouldValidate: true };
    if (estadosECidades[end.uf]) {
      setValue("estado", end.uf, opcoes);
      setValue("cidade", estadosECidades[end.uf].includes(end.cidade) ? end.cidade : "", opcoes);
    }
    const rua = [end.rua, end.bairro].filter(Boolean).join(", ");
    if (rua) setValue("rua", rua, opcoes);
  };

  const registroCep = register("cep");
  const registroEstado = register("estado");

  const enviar = handleSubmit(async (dados) => {
    const form = new FormData();
    for (const [campo, valor] of Object.entries(dados)) if (valor) form.append(campo, String(valor));
    if (anexo) form.append("anexos", anexo);
    try {
      await apiFetch("/empreendimentos", { method: "POST", body: form });
      atualizar(chaves.empreendimentos);
      avisar.sucesso("Empreendimento cadastrado.");
      navigate("/empreendimentos");
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, setError, CAMPOS)) avisar.erro((erro as Error).message || "Erro ao cadastrar empreendimento.");
    }
  });

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <h1 className="titulo-centralizado">Cadastrar Novo Empreendimento</h1>

        <form onSubmit={enviar} className="form-container form-pilha" noValidate>
          <Input rotulo="Nome" erro={errors.nome?.message} {...register("nome")} />
          <Input rotulo="Construtora (opcional)" erro={errors.construtora?.message} {...register("construtora")} />
          <Input
            rotulo="Imagem (opcional)"
            type="file"
            accept={IMAGENS_ACEITAS}
            onChange={(e) => setAnexo(e.target.files?.[0] ?? null)}
          />

          <h2 className="form-section-title">Endereço</h2>

          <div className="form-grid">
            <Input
              rotulo="CEP (opcional)"
              placeholder="00000-000"
              inputMode="numeric"
              dica={buscandoCep ? "Buscando endereço..." : "Preenche estado, cidade e rua."}
              erro={errors.cep?.message}
              {...registroCep}
              onChange={(e) => {
                const anterior = getValues("cep");
                e.target.value = mascararCep(e.target.value);
                registroCep.onChange(e);
                if (e.target.value.length === 9 && e.target.value !== anterior) preencherPeloCep(e.target.value);
              }}
            />
            <Input rotulo="Rua" erro={errors.rua?.message} {...register("rua")} />

            <Select
              rotulo="Estado"
              erro={errors.estado?.message}
              {...registroEstado}
              onChange={(e) => {
                registroEstado.onChange(e);
                setValue("cidade", ""); // a cidade depende do estado
              }}
            >
              <option value="">Selecione o estado</option>
              {ESTADOS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </Select>

            <Select
              rotulo="Cidade"
              erro={errors.cidade?.message}
              disabled={!estado}
              value={cidade}
              onChange={(e) => setValue("cidade", e.target.value, { shouldValidate: true })}
            >
              <option value="">Selecione a cidade</option>
              {(estadosECidades[estado ?? ""] || []).map((nome) => (
                <option key={nome} value={nome}>
                  {nome}
                </option>
              ))}
            </Select>
          </div>

          <div className="form-actions">
            <button type="button" className="btn-cancelar" onClick={() => navigate("/empreendimentos")}>
              Cancelar
            </button>
            <button type="submit" className="btn-salvar" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : "Criar Empreendimento"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default CadastrarEmpreendimento;
