import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { estadosECidades } from "../../../../utils/estadosECidades";
import "../../../styles/formulario.css"; // U1/U2: estilo único dos formulários do admin
import { apiFetch, IMAGENS_ACEITAS } from "../../../../services/api";
import { avisar } from "../../../../ui";
import { mascararCep } from "../../../../utils/mascaras";
import { buscarCep } from "../../../../services/cep";

function CadastrarEmpreendimento() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    nome: "",
    construtora: "",
    estado: "",
    cidade: "",
    cep: "",
    rua: "",
    anexos: null,
  });

  const estados = Object.keys(estadosECidades);
  const [buscandoCep, setBuscandoCep] = useState(false);

  // U5: com o CEP completo, preenche estado, cidade e rua (ViaCEP); a pessoa pode corrigir depois
  const preencherPeloCep = async (cep) => {
    setBuscandoCep(true);
    const end = await buscarCep(cep);
    setBuscandoCep(false);
    if (!end) {
      avisar.info("CEP não encontrado. Preencha o endereço à mão.");
      return;
    }
    const uf = estadosECidades[end.uf] ? end.uf : "";
    const cidade = uf && estadosECidades[uf].includes(end.cidade) ? end.cidade : "";
    const rua = [end.rua, end.bairro].filter(Boolean).join(", ");
    setFormData((prev) => ({ ...prev, estado: uf || prev.estado, cidade: cidade || (uf ? "" : prev.cidade), rua: rua || prev.rua }));
  };

  const handleChange = (e) => {
    const { name, value, files, type } = e.target;

    if (type === "file") {
      setFormData((prev) => ({ ...prev, [name]: files?.[0] ?? null }));
      return;
    }

    if (name === "cep") {
      const cep = mascararCep(value);
      setFormData((prev) => ({ ...prev, cep }));
      if (cep.length === 9 && cep !== formData.cep) preencherPeloCep(cep);
      return;
    }

    // trocar o estado à mão limpa a cidade (ela depende do estado)
    if (name === "estado") {
      setFormData((prev) => ({ ...prev, estado: value, cidade: "" }));
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const form = new FormData();
      for (const key in formData) {
        if (formData[key]) form.append(key, formData[key]);
      }

      await apiFetch("/empreendimentos", {
        method: "POST",
        body: form, // ✅ FormData
      });

      avisar.sucesso("Empreendimento cadastrado com sucesso!");
      navigate("/empreendimentos");
    } catch (error) {
      console.error("Erro ao cadastrar:", error);
      avisar.erro(error.message);
    }
  };

  return (
    <div className="home-container form-admin">

      <main className="admin-page-container">
        <h1 className="titulo-centralizado">Cadastrar Novo Empreendimento</h1>

        <form onSubmit={handleSubmit} className="form-container">
          <div className="form-grid">
            <div className="form-group full-width-field">
              <label htmlFor="nome">Nome:</label>
              <input
                type="text"
                id="nome"
                name="nome"
                value={formData.nome}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group full-width-field">
              <label htmlFor="construtora">Construtora:</label>
              <input
                type="text"
                id="construtora"
                name="construtora"
                value={formData.construtora}
                onChange={handleChange}
              />
            </div>

            <div className="form-group full-width-field">
              <label htmlFor="anexos">Anexos (Imagem):</label>
              <input
                type="file"
                id="anexos"
                name="anexos"
                accept={IMAGENS_ACEITAS}
                onChange={handleChange}
              />
            </div>

            <h2 className="form-section-title">Endereço</h2>

            <div className="form-group">
              <label htmlFor="estado">Estado:</label>
              <select
                id="estado"
                name="estado"
                value={formData.estado}
                onChange={handleChange}
                required
              >
                <option value="">Selecione o Estado</option>
                {estados.map((estado) => (
                  <option key={estado} value={estado}>
                    {estado}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="cidade">Cidade:</label>
              <select
                id="cidade"
                name="cidade"
                value={formData.cidade}
                onChange={handleChange}
                required
                disabled={!formData.estado}
              >
                <option value="">Selecione a Cidade</option>
                {formData.estado &&
                  estadosECidades[formData.estado].map((cidade) => (
                    <option key={cidade} value={cidade}>
                      {cidade}
                    </option>
                  ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="cep">CEP:</label>
              <input
                type="text"
                id="cep"
                name="cep"
                value={formData.cep}
                onChange={handleChange}
                placeholder="00000-000"
                inputMode="numeric"
              />
              {buscandoCep ? <small className="form-dica">Buscando endereço...</small> : null}
            </div>

            <div className="form-group">
              <label htmlFor="rua">Rua:</label>
              <input
                type="text"
                id="rua"
                name="rua"
                value={formData.rua}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn-cancelar"
              onClick={() => navigate("/empreendimentos")}
            >
              Cancelar
            </button>

            <button type="submit" className="btn-salvar">
              Criar Empreendimento
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default CadastrarEmpreendimento;