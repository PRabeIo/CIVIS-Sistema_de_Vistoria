// GET/PUT/DELETE /imoveis/:id. A exclusão é recusada pelo backend se houver vistoria em andamento
// ou já realizada (B6). U5: react-hook-form + zod (imovelEdicao), erro em cada campo.
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import type { z } from "zod";
import "../../../styles/formulario.css";
import { apiFetch } from "../../../../services/api";
import { avisar, confirmar, Input, Skeleton } from "../../../../ui";
import { aplicarErrosDaApi } from "../../../../validacao/formulario";
import { imovelEdicao } from "../../../../validacao/regras";
import VistoriasDoImovel from "./VistoriasDoImovel";

const CAMPOS = ["descricao", "bloco", "numero"];

interface Imovel {
  idempreendimento?: number | null;
  nomeempreendimento?: string | null;
  nomecliente?: string | null;
  descricao?: string | null;
  bloco?: string | null;
  numero?: string | null;
}

function EditarImovel() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [imovel, setImovel] = useState<Imovel | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof imovelEdicao>, unknown, z.output<typeof imovelEdicao>>({
    resolver: zodResolver(imovelEdicao),
    mode: "onTouched",
    defaultValues: { descricao: "", bloco: "", numero: "" },
  });

  const voltar = () =>
    navigate(imovel?.idempreendimento ? `/imoveis?empreendimentoid=${imovel.idempreendimento}` : "/empreendimentos");

  useEffect(() => {
    apiFetch<Imovel>(`/imoveis/${id}`)
      .then((data) => {
        setImovel(data);
        reset({ descricao: data.descricao || "", bloco: data.bloco || "", numero: data.numero || "" });
      })
      .catch((err) => {
        avisar.erro((err as Error).message || "Imóvel não encontrado.");
        navigate("/empreendimentos");
      });
  }, [id, navigate, reset]);

  const salvar = handleSubmit(async (dados) => {
    try {
      await apiFetch(`/imoveis/${id}`, { method: "PUT", body: JSON.stringify(dados) });
      avisar.sucesso("Imóvel atualizado.");
      voltar();
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, setError, CAMPOS)) avisar.erro((erro as Error).message || "Erro ao atualizar imóvel.");
    }
  });

  const excluir = async () => {
    const ok = await confirmar({
      titulo: "Excluir imóvel?",
      mensagem: `O imóvel "${getValues("descricao")}" sai das listas. Não é possível excluir se houver vistoria em andamento ou realizada.`,
      textoConfirmar: "Excluir",
      perigoso: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/imoveis/${id}`, { method: "DELETE" });
      avisar.sucesso("Imóvel excluído.");
      voltar();
    } catch (erro) {
      avisar.erro((erro as Error).message);
    }
  };

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <h1 className="titulo-centralizado">Editar Imóvel</h1>

        {!imovel ? (
          <Skeleton linhas={5} rotulo="Carregando imóvel" />
        ) : (
          <>
            <form onSubmit={salvar} className="form-container form-pilha" noValidate>
              <Input rotulo="Empreendimento" value={imovel.nomeempreendimento || "-"} disabled readOnly />
              <Input rotulo="Cliente" value={imovel.nomecliente || "-"} disabled readOnly />
              <Input rotulo="Descrição" erro={errors.descricao?.message} {...register("descricao")} />
              <div className="form-grid">
                <Input rotulo="Bloco (opcional)" erro={errors.bloco?.message} {...register("bloco")} />
                <Input rotulo="Número da unidade" erro={errors.numero?.message} {...register("numero")} />
              </div>

              <div className="form-actions">
                <button type="button" className="btn-cancelar" onClick={voltar}>
                  Cancelar
                </button>
                <button type="button" className="btn-excluir" onClick={excluir}>
                  Excluir
                </button>
                <button type="submit" className="btn-salvar" disabled={isSubmitting}>
                  {isSubmitting ? "Salvando..." : "Atualizar Imóvel"}
                </button>
              </div>
            </form>

            <VistoriasDoImovel idimovel={id} />
          </>
        )}
      </main>
    </div>
  );
}

export default EditarImovel;
