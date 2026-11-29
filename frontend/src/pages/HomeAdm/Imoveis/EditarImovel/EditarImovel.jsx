import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "../../../styles/formulario.css"; // U1/U2: estilo único dos formulários
import { apiFetch } from "../../../../services/api";
import VistoriasDoImovel from "./VistoriasDoImovel";
import { avisar, confirmar } from "../../../../ui";

// Antes esta tela lia e gravava um mock no localStorage (nunca falava com a API).
// Agora: GET/PUT/DELETE /imoveis/:id. A exclusão é recusada pelo backend se houver
// vistoria em andamento ou já realizada (B6).
function EditarImovel() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [imovel, setImovel] = useState(null);
  const [formData, setFormData] = useState({ descricao: "", bloco: "", numero: "" });
  const [salvando, setSalvando] = useState(false);

  const voltar = () =>
    navigate(imovel?.idempreendimento ? `/imoveis?empreendimentoid=${imovel.idempreendimento}` : "/empreendimentos");

  useEffect(() => {
    apiFetch(`/imoveis/${id}`)
      .then((data) => {
        setImovel(data);
        setFormData({ descricao: data.descricao || "", bloco: data.bloco || "", numero: data.numero || "" });
      })
      .catch((err) => {
        avisar.erro(err.message || "Imóvel não encontrado.");
        navigate("/empreendimentos");
      });
  }, [id, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await apiFetch(`/imoveis/${id}`, { method: "PUT", body: JSON.stringify(formData) });
      avisar.sucesso("Imóvel atualizado com sucesso!");
      voltar();
    } catch (err) {
      avisar.erro(err.message);
    } finally {
      setSalvando(false);
    }
  };

  const handleDelete = async () => {
    if (!(await confirmar(`Tem certeza que deseja EXCLUIR o imóvel "${formData.descricao}"? Esta ação não pode ser desfeita.`))) {
      return;
    }
    try {
      await apiFetch(`/imoveis/${id}`, { method: "DELETE" });
      avisar.sucesso("Imóvel excluído com sucesso.");
      voltar();
    } catch (err) {
      avisar.erro(err.message);
    }
  };

  if (!imovel) {
    return (
      <div className="home-container form-admin">
        <main className="admin-page-container">
          <p>Carregando imóvel...</p>
        </main>
      </div>
    );
  }

  return (
    <div className="home-container form-admin">

      <main className="admin-page-container">
        <h1 className="titulo-centralizado">Editar Imóvel</h1>

        <form onSubmit={handleUpdate} className="form-container form-pilha">
          <div className="form-group">
            <label>Empreendimento:</label>
            <input type="text" value={imovel.nomeempreendimento || "-"} disabled />
          </div>
          <div className="form-group">
            <label>Cliente:</label>
            <input type="text" value={imovel.nomecliente || "-"} disabled />
          </div>
          <div className="form-group">
            <label htmlFor="descricao">Descrição:</label>
            <input id="descricao" name="descricao" value={formData.descricao} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="bloco">Bloco:</label>
            <input id="bloco" name="bloco" value={formData.bloco} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor="numero">Número da unidade:</label>
            <input id="numero" name="numero" value={formData.numero} onChange={handleChange} required />
          </div>

          <div className="form-actions">
            <button type="button" className="btn-cancelar" onClick={voltar}>
              Cancelar
            </button>
            <button type="button" className="btn-excluir" onClick={handleDelete}>
              Excluir
            </button>
            <button type="submit" className="btn-salvar" disabled={salvando}>
              {salvando ? "Salvando..." : "Atualizar Imóvel"}
            </button>
          </div>
        </form>

        <VistoriasDoImovel idimovel={id} />
      </main>
    </div>
  );
}

export default EditarImovel;
