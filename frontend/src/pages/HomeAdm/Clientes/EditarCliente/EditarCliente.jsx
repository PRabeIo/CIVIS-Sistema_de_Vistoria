import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "../../../styles/formulario.css"; // U1/U2: estilo único dos formulários
import { apiFetch } from "../../../../services/api";
import { mascararCpf, mascararTelefone } from "../../../../utils/mascaras";
import { avisar } from "../../../../ui";

// B3: usa apiFetch (sessão + erros padronizados) e a Navbar padrão (B8).
// A senha é opcional: em branco, continua a atual; preenchida, o admin redefine.
function EditarCliente() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    nome: "",
    cpf: "",
    email: "",
    senha: "",
    confirmarSenha: "",
    telefone: "",
  });
  const [nomeOriginal, setNomeOriginal] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    apiFetch(`/clientes/${id}`)
      .then((data) => {
        setFormData((prev) => ({
          ...prev,
          nome: data.nome || "",
          cpf: mascararCpf(data.cpf),
          email: data.email || "",
          telefone: mascararTelefone(data.telefone),
        }));
        setNomeOriginal(data.nome || "");
      })
      .catch((err) => {
        avisar.erro(err.message || "Cliente não encontrado.");
        navigate("/clientes");
      });
  }, [id, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    const valor = name === "cpf" ? mascararCpf(value) : name === "telefone" ? mascararTelefone(value) : value;
    setFormData((prev) => ({ ...prev, [name]: valor }));
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (formData.senha !== formData.confirmarSenha) {
      avisar.erro("As senhas não coincidem!");
      return;
    }

    setSalvando(true);
    try {
      await apiFetch(`/clientes/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          nome: formData.nome,
          cpf: formData.cpf,
          email: formData.email,
          telefone: formData.telefone,
          senha: formData.senha, // "" = não alterar
        }),
      });
      avisar.sucesso("Cliente atualizado com sucesso!");
      navigate("/clientes");
    } catch (err) {
      avisar.erro(err.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="home-container form-admin">

      <main className="admin-page-container">
        <h1 className="titulo-centralizado">Editar Cliente: {nomeOriginal}</h1>

        <form onSubmit={handleUpdate} className="form-container form-pilha">
          <div className="form-group">
            <label htmlFor="nome">Nome Completo:</label>
            <input type="text" id="nome" name="nome" value={formData.nome} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="cpf">CPF:</label>
            <input type="text" id="cpf" name="cpf" value={formData.cpf} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="email">Email:</label>
            <input type="email" id="email" name="email" value={formData.email} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="telefone">Telefone:</label>
            <input type="tel" id="telefone" name="telefone" value={formData.telefone} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor="senha">Nova senha (opcional):</label>
            <input
              type="password"
              id="senha"
              name="senha"
              value={formData.senha}
              onChange={handleChange}
              autoComplete="new-password"
            />
            <small className="form-dica">Deixe em branco para manter a senha atual.</small>
          </div>
          <div className="form-group">
            <label htmlFor="confirmarSenha">Confirmar nova senha:</label>
            <input
              type="password"
              id="confirmarSenha"
              name="confirmarSenha"
              value={formData.confirmarSenha}
              onChange={handleChange}
              autoComplete="new-password"
            />
          </div>

          <div className="form-actions">
            <button type="button" className="btn-cancelar" onClick={() => navigate("/clientes")}>
              Cancelar
            </button>
            <button type="submit" className="btn-salvar" disabled={salvando}>
              {salvando ? "Salvando..." : "Atualizar Cliente"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default EditarCliente;
