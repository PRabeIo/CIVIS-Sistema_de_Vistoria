// U5: edição do próprio perfil (cliente, administrador e vistoriador) num só formulário.
// Antes eram três cópias de ~440 linhas que só mudavam a URL. Dados e senha são dois formulários
// (react-hook-form + zod, mesmas regras do backend), com o erro embaixo de cada campo.
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../auth/useAuth";
import { SERVER_URL } from "../../../config";
import { apiFetch, ErroApi, IMAGENS_ACEITAS } from "../../../services/api";
import { avisar, Input, Skeleton } from "../../../ui";
import { formatarCpf, formatarTelefone, mascararCpf, mascararTelefone } from "../../../utils/mascaras";
import { aplicarErrosDaApi, comMascara } from "../../../validacao/formulario";
import { perfilProprio, trocaSenha } from "../../../validacao/regras";
import "../../styles/perfil.css";

const FOTO_PADRAO = "/imagens/default-profile.png";
const CAMPOS_PERFIL = ["nome", "cpf", "email", "telefone"];

interface Perfil {
  nome?: string;
  cpf?: string;
  email?: string;
  telefone?: string;
  cargo?: string;
  imagemdeperfil?: string | null;
  tem_assinatura?: boolean;
}

interface Props {
  tipo: "cliente" | "funcionario";
  /** Tela de perfil para onde voltar depois de salvar ou cancelar. */
  voltarPara: string;
  /** Cards extras abaixo da senha (ex.: assinatura do vistoriador). */
  extra?: (perfil: Perfil) => ReactNode;
}

export function FormularioPerfil({ tipo, voltarPara, extra }: Props) {
  const navigate = useNavigate();
  const { sair } = useAuth();
  const base = tipo === "cliente" ? "/clientes" : "/funcionarios";

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [foto, setFoto] = useState<File | null>(null);

  const dados = useForm({
    resolver: zodResolver(perfilProprio),
    mode: "onTouched",
    defaultValues: { nome: "", cpf: "", email: "", telefone: "" },
  });
  const senha = useForm({
    resolver: zodResolver(trocaSenha),
    mode: "onTouched",
    defaultValues: { senhaAtual: "", senhaNova: "", confirmarSenha: "" },
  });

  const { reset } = dados;
  useEffect(() => {
    apiFetch<Perfil>(`${base}/me`)
      .then((p) => {
        setPerfil(p);
        reset({
          nome: p.nome ?? "",
          cpf: formatarCpf(p.cpf ?? ""),
          email: p.email ?? "",
          telefone: formatarTelefone(p.telefone ?? ""),
        });
      })
      .catch((erro: Error) => {
        setFalhou(true);
        avisar.erro(erro.message || "Erro ao carregar perfil.");
      });
  }, [base, reset]);

  const previa = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => void (previa && URL.revokeObjectURL(previa)), [previa]);
  const pasta = tipo === "cliente" ? "clientes" : "funcionarios";
  const fotoUrl = previa ?? (perfil?.imagemdeperfil ? `${SERVER_URL}/uploads/${pasta}/${perfil.imagemdeperfil}` : FOTO_PADRAO);

  const mudou = dados.formState.isDirty || Boolean(foto);

  const salvarDados = dados.handleSubmit(async (valores) => {
    if (!mudou) {
      avisar.info("Sem alterações para salvar.");
      return;
    }
    try {
      if (dados.formState.isDirty) {
        await apiFetch(`${base}/me`, { method: "PATCH", body: JSON.stringify(valores) });
      }
      if (foto) {
        const fd = new FormData();
        fd.append("imagemdeperfil", foto);
        await apiFetch(`${base}/me/avatar`, { method: "PUT", body: fd });
      }
      avisar.sucesso("Perfil atualizado.");
      navigate(voltarPara);
    } catch (erro) {
      if (!aplicarErrosDaApi(erro, dados.setError, CAMPOS_PERFIL)) avisar.erro((erro as Error).message || "Erro ao atualizar perfil.");
    }
  });

  const salvarSenha = senha.handleSubmit(async ({ senhaAtual, senhaNova }) => {
    try {
      await apiFetch(`${base}/me/senha`, { method: "PUT", body: JSON.stringify({ senhaAtual, senhaNova }) });
      avisar.sucesso("Senha alterada. Entre de novo com a nova senha.");
      await sair();
      navigate("/login");
    } catch (erro) {
      if (erro instanceof ErroApi && erro.codigo === "SENHA_INCORRETA") {
        senha.setError("senhaAtual", { type: "server", message: "Senha atual incorreta." });
      } else if (!aplicarErrosDaApi(erro, senha.setError, ["senhaAtual", "senhaNova"])) {
        avisar.erro((erro as Error).message || "Erro ao alterar senha.");
      }
    }
  });

  const e = dados.formState.errors;
  const es = senha.formState.errors;

  return (
    <div className="home-container perfil-page editar-perfil-page">
      <main className="admin-page-container">
        <div className="perfil-header">
          <h1 className="titulo-centralizado">Editar Perfil</h1>
        </div>

        {falhou ? (
          <p className="sem-registros">Não foi possível carregar seu perfil.</p>
        ) : !perfil ? (
          <Skeleton linhas={6} rotulo="Carregando perfil" />
        ) : (
          <div className="editar-stack">
            <form className="perfil-card" onSubmit={salvarDados} noValidate>
              <div className="perfil-avatar-wrap">
                <img
                  src={fotoUrl}
                  alt="Foto de perfil"
                  className="perfil-avatar"
                  onError={(ev) => {
                    ev.currentTarget.src = FOTO_PADRAO;
                  }}
                />
              </div>

              <Input
                rotulo="Foto de perfil"
                type="file"
                accept={IMAGENS_ACEITAS}
                dica="Se não escolher nada, a foto atual continua."
                onChange={(ev) => setFoto(ev.target.files?.[0] ?? null)}
              />

              <div className="perfil-info-grid">
                <Input rotulo="Nome" autoComplete="name" erro={e.nome?.message} {...dados.register("nome")} />
                <Input
                  rotulo="E-mail"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  placeholder="nome@email.com"
                  erro={e.email?.message}
                  {...dados.register("email")}
                />
                <Input
                  rotulo="CPF"
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  erro={e.cpf?.message}
                  {...comMascara(dados.register("cpf"), mascararCpf)}
                />
                <Input
                  rotulo="Telefone (opcional)"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="(00) 00000-0000"
                  erro={e.telefone?.message}
                  {...comMascara(dados.register("telefone"), mascararTelefone)}
                />
                {tipo === "funcionario" ? <Input rotulo="Cargo" value={perfil.cargo || "-"} disabled readOnly /> : null}
              </div>

              <div className="editar-actions">
                <button type="button" className="btn-secundario" onClick={() => navigate(voltarPara)} disabled={dados.formState.isSubmitting}>
                  Cancelar
                </button>
                <button type="submit" className="admin-action-button" disabled={dados.formState.isSubmitting || !mudou}>
                  {dados.formState.isSubmitting ? "Salvando..." : "Salvar Perfil"}
                </button>
              </div>
            </form>

            <form className="perfil-card" onSubmit={salvarSenha} noValidate>
              <div className="editar-section-title">
                <h2 className="editar-h2">Segurança</h2>
                <p className="editar-sub">Para alterar sua senha, confirme sua senha atual.</p>
              </div>

              <div className="perfil-info-grid">
                <Input
                  rotulo="Senha atual"
                  type="password"
                  autoComplete="current-password"
                  erro={es.senhaAtual?.message}
                  {...senha.register("senhaAtual")}
                />
                <Input
                  rotulo="Nova senha"
                  type="password"
                  autoComplete="new-password"
                  dica="Pelo menos 8 caracteres, com letras e números."
                  erro={es.senhaNova?.message}
                  {...senha.register("senhaNova")}
                />
                <Input
                  rotulo="Confirmar nova senha"
                  type="password"
                  autoComplete="new-password"
                  erro={es.confirmarSenha?.message}
                  {...senha.register("confirmarSenha")}
                />
              </div>

              <div className="editar-actions">
                <button type="submit" className="admin-action-button" disabled={senha.formState.isSubmitting}>
                  {senha.formState.isSubmitting ? "Alterando..." : "Alterar Senha"}
                </button>
              </div>
            </form>

            {extra?.(perfil)}
          </div>
        )}
      </main>
    </div>
  );
}
