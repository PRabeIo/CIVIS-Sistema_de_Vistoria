import { useNavigate } from "react-router-dom";
import { useEffect, useState, type FormEvent } from "react";
import "./Login.css";
import { apiFetch } from "../../services/api";
import { avisar } from "../../ui";
import { useAuth } from "../../auth/useAuth";
import { consumirSessaoExpirada, type TipoUsuario } from "../../auth/sessao";

interface RespostaLogin {
  usuario?: { tipo?: TipoUsuario; id?: number; cargo?: string | null };
}

function Login() {
  const navigate = useNavigate();
  const { entrar } = useAuth();
  const [loading, setLoading] = useState(false);

  // U4: quem caiu aqui porque a sessão expirou fica sabendo por quê
  useEffect(() => {
    if (consumirSessaoExpirada()) avisar.info("Sua sessão expirou. Entre de novo para continuar.");
  }, []);

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const [{ value: email }, { value: senha }] = e.currentTarget.querySelectorAll("input");
    setLoading(true);

    try {
      // apiFetch: cookies de sessão (S5) e erro padronizado; 401 no login não tenta renovar
      const data = await apiFetch<RespostaLogin>("/auth/login", { method: "POST", body: JSON.stringify({ email, senha }) });

      const tipo = data?.usuario?.tipo;
      const id = data?.usuario?.id;
      const cargo = data?.usuario?.cargo ?? null;

      if (!tipo || !id) throw new Error("Resposta de login inválida (tipo/id ausente).");

      // a sessão fica em cookie httpOnly; o AuthProvider guarda só os dados públicos do usuário
      entrar({ tipo, id, cargo });

      avisar.sucesso(`Login de ${tipo} realizado com sucesso!`);
      navigate("/home");
    } catch (err) {
      avisar.erro((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-logo-section">
        <img src="assets/imagensLogin/logo.png" alt="CIVIS Logo" className="logo-image" />
      </div>
      <div className="login-content-wrapper">
        <div className="login-container">
          <button type="button" className="back-arrow" onClick={() => navigate("/")} aria-label="Voltar">
            ←
          </button>
          <h1 className="login-title">Login</h1>
          <form onSubmit={handleLogin} className="login-form">
            <label>Email</label>
            <input type="email" placeholder="Digite seu email" required />
            <label>Senha</label>
            <input type="password" placeholder="Digite sua senha" required />
            <button type="submit" className="login-button">
              {loading ? "Entrando..." : "Entrar"}
            </button>
            <p className="no-account" onClick={() => navigate("/cadastro-login")}>
              Não possui cadastro?
            </p>
            <p className="no-account" onClick={() => navigate("/esqueci-senha")}>
              Esqueci minha senha
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Login;
