// U5: cadastro e edição de cliente e de funcionário pelo admin (mesmos campos; funcionário tem cargo).
// react-hook-form + zod com as mesmas regras do backend; erro aparece no campo (também os que a API devolve).
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../../services/api";
import { avisar, Input, Select } from "../../../ui";
import { mascararCpf, mascararTelefone } from "../../../utils/mascaras";
import { aplicarErrosDaApi, comMascara } from "../../../validacao/formulario";
import {
  CARGOS,
  clienteCriacao,
  clienteEdicao,
  funcionarioCriacao,
  funcionarioEdicao,
  type FuncionarioCriacao,
} from "../../../validacao/regras";
import "../../styles/formulario.css";

type Tipo = "cliente" | "funcionario";

const CONFIG = {
  cliente: {
    criar: clienteCriacao,
    editar: clienteEdicao,
    nome: "Cliente",
    api: "/clientes",
    ok: "Cliente",
  },
  funcionario: {
    criar: funcionarioCriacao,
    editar: funcionarioEdicao,
    nome: "Funcionário",
    api: "/funcionarios",
    ok: "Funcionário",
  },
} as const;

const CAMPOS = ["nome", "cpf", "email", "telefone", "senha", "confirmarSenha", "cargo"] as const;

/** Sem `id`: cadastro (POST). Com `id`: edição (carrega os dados e faz PUT; senha em branco mantém a atual). */
export function FormularioPessoa({ tipo, id }: { tipo: Tipo; id?: string }) {
  const cfg = CONFIG[tipo];
  const editando = Boolean(id);
  const lista = cfg.api;
  const titulo = editando ? `Editar ${cfg.nome}` : `Cadastrar ${cfg.nome}`;
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FuncionarioCriacao>({
    // os schemas de cliente são os de funcionário sem `cargo`; todos produzem os mesmos campos de saída
    resolver: zodResolver((editando ? cfg.editar : cfg.criar) as typeof funcionarioCriacao),
    mode: "onTouched",
    defaultValues: { nome: "", cpf: "", email: "", telefone: "", senha: "", confirmarSenha: "" },
  });

  useEffect(() => {
    if (!id) return;
    apiFetch<Record<string, string | null>>(`${cfg.api}/${id}`)
      .then((d) =>
        reset({
          nome: d.nome ?? "",
          cpf: mascararCpf(d.cpf),
          email: d.email ?? "",
          telefone: mascararTelefone(d.telefone),
          senha: "",
          confirmarSenha: "",
          ...(d.cargo ? { cargo: d.cargo as FuncionarioCriacao["cargo"] } : {}),
        }),
      )
      .catch((erro: Error) => {
        avisar.erro(erro.message || `${cfg.nome} não encontrado.`);
        navigate(lista);
      });
  }, [id, cfg, lista, navigate, reset]);

  const enviar = handleSubmit(async (dados) => {
    // depois do resolver, cpf e telefone já chegam só com dígitos e o e-mail em minúsculas
    const corpo = { nome: dados.nome, cpf: dados.cpf, email: dados.email, telefone: dados.telefone, senha: dados.senha, cargo: dados.cargo };
    try {
      await apiFetch(editando ? `${cfg.api}/${id}` : cfg.api, { method: editando ? "PUT" : "POST", body: JSON.stringify(corpo) });
      avisar.sucesso(`${cfg.ok} ${editando ? "atualizado" : "cadastrado"}.`);
      navigate(lista);
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, setError, CAMPOS)) avisar.erro((erro as Error).message);
    }
  });

  const erro = (campo: keyof FuncionarioCriacao) => errors[campo]?.message;

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <h1 className="titulo-centralizado">{titulo}</h1>

        <form onSubmit={enviar} className="form-container form-pilha" noValidate>
          <Input rotulo="Nome completo" autoComplete="name" erro={erro("nome")} {...register("nome")} />
          <Input
            rotulo="CPF"
            inputMode="numeric"
            placeholder="000.000.000-00"
            erro={erro("cpf")}
            {...comMascara(register("cpf"), mascararCpf)}
          />
          <Input rotulo="E-mail" type="email" autoComplete="email" erro={erro("email")} {...register("email")} />
          <Input
            rotulo="Telefone (opcional)"
            inputMode="tel"
            placeholder="(00) 00000-0000"
            erro={erro("telefone")}
            {...comMascara(register("telefone"), mascararTelefone)}
          />
          <Input
            rotulo="Senha"
            type="password"
            autoComplete="new-password"
            dica={editando ? "Deixe em branco para manter a senha atual." : "Mínimo de 8 caracteres, com letras e números."}
            erro={erro("senha")}
            {...register("senha")}
          />
          <Input
            rotulo="Confirmar senha"
            type="password"
            autoComplete="new-password"
            erro={erro("confirmarSenha")}
            {...register("confirmarSenha")}
          />
          {tipo === "funcionario" ? (
            <Select rotulo="Cargo" erro={erro("cargo")} defaultValue="" {...register("cargo")}>
              <option value="" disabled>
                Selecione
              </option>
              {CARGOS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          ) : null}

          <div className="form-actions">
            <button type="button" className="btn-cancelar" onClick={() => navigate(lista)}>
              Cancelar
            </button>
            <button type="submit" className="btn-salvar" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : editando ? "Salvar alterações" : titulo}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
