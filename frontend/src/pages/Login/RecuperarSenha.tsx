import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import "./Login.css";
import { apiFetch } from "../../services/api";
import { ROTAS } from "../../rotas";

// E3: "Esqueci minha senha" (pede o link por e-mail) e "Redefinir senha" (abre pelo link do e-mail).

function Moldura({ titulo, voltar, children }: { titulo: string; voltar: () => void; children: ReactNode }) {
  return (
    <div className="login-page">
      <div className="login-logo-section">
        <img src="/assets/imagensLogin/logo.png" alt="CIVIS Logo" className="logo-image" />
      </div>
      <div className="login-content-wrapper">
        <div className="login-container">
          <button type="button" className="back-arrow" onClick={voltar} aria-label="Voltar">
            ←
          </button>
          <h1 className="login-title">{titulo}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}

export function EsqueciSenha() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const data = await apiFetch<{ message: string }>("/auth/esqueci-senha", { method: "POST", body: JSON.stringify({ email }) });
      setMensagem(data.message);
    } catch (err) {
      setErro((err as Error).message || "Não foi possível enviar agora. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Moldura titulo="Esqueci minha senha" voltar={() => navigate(ROTAS.login)}>
      {mensagem ? (
        <p role="status">{mensagem}</p>
      ) : (
        <form onSubmit={enviar} className="login-form">
          <label htmlFor="email-recuperacao">Email da sua conta</label>
          <input
            id="email-recuperacao"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Digite seu email"
            required
          />
          {erro ? <p role="alert">{erro}</p> : null}
          <button type="submit" className="login-button" disabled={enviando}>
            {enviando ? "Enviando..." : "Enviar link"}
          </button>
        </form>
      )}
    </Moldura>
  );
}

export function RedefinirSenha() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    if (senha !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }
    setEnviando(true);
    try {
      const data = await apiFetch<{ message: string }>("/auth/redefinir-senha", { method: "POST", body: JSON.stringify({ token, senha }) });
      setMensagem(data.message);
    } catch (err) {
      setErro((err as Error).message || "Não foi possível redefinir a senha.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Moldura titulo="Nova senha" voltar={() => navigate(ROTAS.login)}>
      {!token ? (
        <p role="alert">
          Link incompleto. Peça um novo em{" "}
          <button type="button" className="no-account" onClick={() => navigate(ROTAS.esqueciSenha)}>
            Esqueci minha senha
          </button>
          .
        </p>
      ) : mensagem ? (
        <>
          <p role="status">{mensagem}</p>
          <button type="button" className="login-button" onClick={() => navigate(ROTAS.login)}>
            Ir para o login
          </button>
        </>
      ) : (
        <form onSubmit={enviar} className="login-form">
          <label htmlFor="nova-senha">Nova senha</label>
          <input
            id="nova-senha"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="Mínimo de 8 caracteres, com letra e número"
            required
          />
          <label htmlFor="confirmar-senha">Confirme a nova senha</label>
          <input
            id="confirmar-senha"
            type="password"
            autoComplete="new-password"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            required
          />
          {erro ? <p role="alert">{erro}</p> : null}
          <button type="submit" className="login-button" disabled={enviando}>
            {enviando ? "Salvando..." : "Salvar nova senha"}
          </button>
        </form>
      )}
    </Moldura>
  );
}
