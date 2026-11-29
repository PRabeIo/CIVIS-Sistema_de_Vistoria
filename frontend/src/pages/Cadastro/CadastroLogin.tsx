// Cadastro público do cliente (S11: exige aceitar os termos).
// U5: react-hook-form + zod com as mesmas regras do backend; cada erro aparece no seu campo,
// inclusive os que a API devolve (ex.: CPF já cadastrado pela construtora, F8).
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { ReactNode } from "react";
import type { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import "../Login/Login.css";
import { apiFetch } from "../../services/api";
import { ROTAS } from "../../rotas";
import { avisar } from "../../ui";
import { mascararCpf, mascararTelefone } from "../../utils/mascaras";
import { aplicarErrosDaApi, comMascara } from "../../validacao/formulario";
import { clienteCadastro } from "../../validacao/regras";

const CAMPOS = ["nome", "cpf", "email", "telefone", "senha", "confirmarSenha", "aceiteTermos"];

type Entrada = z.input<typeof clienteCadastro>;

interface PropsCampo {
  id: string;
  rotulo: string;
  erro?: string;
  children: (aria: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}

/** Campo com rótulo, erro ligado por aria-describedby e borda vermelha (aria-invalid). */
function Campo({ id, rotulo, erro, children }: PropsCampo) {
  return (
    <>
      <label htmlFor={id}>{rotulo}</label>
      {children({ id, "aria-invalid": erro ? true : undefined, "aria-describedby": erro ? `${id}-erro` : undefined })}
      {erro ? (
        <small id={`${id}-erro`} className="cadastro-hint cadastro-hint--erro">
          {erro}
        </small>
      ) : null}
    </>
  );
}

function CadastroLogin() {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Entrada, unknown, z.output<typeof clienteCadastro>>({
    resolver: zodResolver(clienteCadastro),
    mode: "onTouched",
    defaultValues: { nome: "", cpf: "", email: "", telefone: "", senha: "", confirmarSenha: "", aceiteTermos: false as unknown as true },
  });

  const enviar = handleSubmit(async (dados) => {
    // depois do resolver: cpf/telefone só com dígitos, e-mail em minúsculas, nome sem espaços nas pontas
    const { nome, cpf, email, telefone, senha, aceiteTermos } = dados;
    try {
      await apiFetch("/clientes/cadastro", {
        method: "POST",
        body: JSON.stringify({ nome, cpf, email, telefone, senha, aceiteTermos }),
      });
      avisar.sucesso("Cadastro realizado! Agora você pode entrar.");
      navigate(ROTAS.login);
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, setError, CAMPOS)) avisar.erro((erro as Error).message || "Erro ao cadastrar. Tente novamente.");
    }
  });

  const erro = (campo: keyof Entrada) => errors[campo]?.message;

  return (
    <div className="login-page">
      <div className="login-logo-section">
        <img src="/assets/imagensLogin/logo.png" alt="CIVIS Logo" className="logo-image" />
      </div>

      <div className="login-content-wrapper">
        <div className="login-container">
          <button type="button" className="back-arrow" onClick={() => navigate(ROTAS.login)} aria-label="Voltar">
            &#8592;
          </button>

          <h1 className="login-title">Cadastro</h1>

          <form onSubmit={enviar} className="login-form" noValidate>
            <Campo id="nome" rotulo="Nome" erro={erro("nome")}>
              {(aria) => <input type="text" placeholder="Digite seu nome completo" autoComplete="name" {...aria} {...register("nome")} />}
            </Campo>

            <Campo id="cpf" rotulo="CPF" erro={erro("cpf")}>
              {(aria) => (
                <input type="text" inputMode="numeric" placeholder="000.000.000-00" {...aria} {...comMascara(register("cpf"), mascararCpf)} />
              )}
            </Campo>

            <Campo id="telefone" rotulo="Telefone (opcional)" erro={erro("telefone")}>
              {(aria) => (
                <input
                  type="text"
                  inputMode="tel"
                  placeholder="(99) 99999-9999"
                  {...aria}
                  {...comMascara(register("telefone"), mascararTelefone)}
                />
              )}
            </Campo>

            <Campo id="email" rotulo="Email" erro={erro("email")}>
              {(aria) => <input type="email" placeholder="Digite seu email" autoComplete="email" {...aria} {...register("email")} />}
            </Campo>

            <Campo id="senha" rotulo="Senha" erro={erro("senha")}>
              {(aria) => (
                <input type="password" placeholder="Mínimo 8, com letras e números" autoComplete="new-password" {...aria} {...register("senha")} />
              )}
            </Campo>

            <Campo id="confirmarSenha" rotulo="Confirme a senha" erro={erro("confirmarSenha")}>
              {(aria) => (
                <input type="password" placeholder="Confirme sua senha" autoComplete="new-password" {...aria} {...register("confirmarSenha")} />
              )}
            </Campo>

            <label className="cadastro-aceite" htmlFor="aceiteTermos">
              <input id="aceiteTermos" type="checkbox" aria-invalid={erro("aceiteTermos") ? true : undefined} {...register("aceiteTermos")} />
              <span>
                Li e aceito os{" "}
                <Link to={ROTAS.termos} target="_blank" rel="noopener noreferrer">
                  termos de uso
                </Link>{" "}
                e a{" "}
                <Link to={ROTAS.privacidade} target="_blank" rel="noopener noreferrer">
                  política de privacidade
                </Link>
                .
              </span>
            </label>
            {erro("aceiteTermos") ? <small className="cadastro-hint cadastro-hint--erro">{erro("aceiteTermos")}</small> : null}

            <button type="submit" className="login-button" disabled={isSubmitting}>
              {isSubmitting ? "Cadastrando..." : "Cadastrar"}
            </button>

            <p className="no-account" onClick={() => navigate(ROTAS.login)}>
              Já possui cadastro?
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

export default CadastroLogin;
