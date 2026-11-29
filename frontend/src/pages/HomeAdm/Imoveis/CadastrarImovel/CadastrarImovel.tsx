// U5: react-hook-form + zod (mesmas regras de imovelCriacao no backend); erro em cada campo.
// U4: a lista de clientes vem do cache (TanStack Query), a mesma da tela de Clientes.
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router-dom";
import type { z } from "zod";
import "../../../styles/formulario.css";
import { apiFetch } from "../../../../services/api";
import { useClientes } from "../../../../services/consultas";
import { avisar, Input, Select } from "../../../../ui";
import { formatarCpf } from "../../../../utils/mascaras";
import { aplicarErrosDaApi } from "../../../../validacao/formulario";
import { imovelCriacao } from "../../../../validacao/regras";

const CAMPOS = ["idcliente", "descricao", "bloco", "numero"];

function CadastrarImovel() {
  const navigate = useNavigate();
  const empreendimentoid = new URLSearchParams(useLocation().search).get("empreendimentoid");
  const lista = `/imoveis?empreendimentoid=${empreendimentoid}`;
  const { dados: clientes, isLoading } = useClientes();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof imovelCriacao>, unknown, z.output<typeof imovelCriacao>>({
    resolver: zodResolver(imovelCriacao),
    mode: "onTouched",
    defaultValues: { idcliente: "", descricao: "", bloco: "", numero: "" },
  });

  const enviar = handleSubmit(async (dados) => {
    if (!empreendimentoid) {
      avisar.erro("Abra o cadastro a partir da lista de imóveis do empreendimento.");
      return;
    }
    try {
      await apiFetch("/imoveis", {
        method: "POST",
        body: JSON.stringify({ ...dados, idcliente: Number(dados.idcliente), idempreendimento: Number(empreendimentoid) }),
      });
      avisar.sucesso("Imóvel cadastrado.");
      navigate(lista);
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, setError, CAMPOS)) avisar.erro((erro as Error).message || "Erro ao cadastrar imóvel.");
    }
  });

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <h1 className="titulo-centralizado">Cadastrar Imóvel</h1>

        <form onSubmit={enviar} className="form-container form-pilha" noValidate>
          <Select rotulo="Cliente" erro={errors.idcliente?.message} {...register("idcliente")}>
            <option value="">{isLoading ? "Carregando..." : "Selecione um cliente"}</option>
            {clientes.map((c) => (
              <option key={c.idcliente} value={c.idcliente}>
                {c.nome} - {formatarCpf(c.cpf)}
              </option>
            ))}
          </Select>

          <Input rotulo="Descrição" placeholder="Ex.: Apartamento 2 quartos" erro={errors.descricao?.message} {...register("descricao")} />

          <div className="form-grid">
            <Input rotulo="Bloco (opcional)" erro={errors.bloco?.message} {...register("bloco")} />
            <Input rotulo="Número" erro={errors.numero?.message} {...register("numero")} />
          </div>

          <div className="form-actions">
            <button type="button" className="btn-cancelar" onClick={() => navigate(lista)}>
              Cancelar
            </button>
            <button type="submit" className="btn-salvar" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : "Criar Imóvel"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default CadastrarImovel;
