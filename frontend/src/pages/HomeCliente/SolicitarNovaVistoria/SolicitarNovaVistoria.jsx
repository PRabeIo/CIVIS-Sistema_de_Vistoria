import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../../services/api"; // ajuste o caminho se necessário
import "../../styles/formulario.css"; // U1/U2: estilo único dos formulários
import { avisar } from "../../../ui";

function SolicitarNovaVistoria() {
  const navigate = useNavigate();

  const [vistoriaSelecionada, setVistoriaSelecionada] = useState("");
  const [dataDesejada, setDataDesejada] = useState("");
  const [horaDesejada, setHoraDesejada] = useState("");
  const [motivo, setMotivo] = useState("");
  const [vistoriasPendentes, setVistoriasPendentes] = useState([]);

  useEffect(() => {
    const fetchVistorias = async () => {
      try {
        // F3: só vistorias agendadas (antes do início) podem mudar de data
        const data = await apiFetch("/vistorias/minhas", { method: "GET" });
        setVistoriasPendentes(Array.isArray(data) ? data.filter((v) => v.status === "Vistoria Agendada") : []);
      } catch (err) {
        console.error("Erro ao carregar vistorias agendadas:", err);

        avisar.erro(err.message || "Erro ao carregar vistorias.");
      }
    };

    fetchVistorias();
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!vistoriaSelecionada || !dataDesejada || !horaDesejada || !motivo.trim()) {
      avisar.erro("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    try {
      // ✅ rota nova: PUT /vistorias/:idvistoria/reagendar
      await apiFetch(`/vistorias/${vistoriaSelecionada}/reagendar`, {
        method: "PUT",
        body: JSON.stringify({
          dataagendada: dataDesejada,
          horaagendada: horaDesejada,
          motivo,
        }),
      });

      avisar.sucesso("Vistoria reagendada com sucesso!");
      navigate("/home");
    } catch (err) {
      avisar.erro(err.message || "Erro ao reagendar vistoria.");
    }
  };

  return (
    <div className="home-container form-admin">
      <main className="admin-page-container">
        <div className="page-header">
          <h1 className="titulo-centralizado">Reagendar Vistoria</h1>
        </div>

        <form onSubmit={handleSubmit} className="form-card">
          <p className="form-ajuda">
            {vistoriasPendentes.length === 0
              ? "Nenhuma vistoria agendada. Só é possível mudar a data antes de a vistoria começar."
              : "Escolha a vistoria, a nova data e o motivo da mudança."}
          </p>

          <div className="form-group">
            <label htmlFor="vistoria">Selecione a Vistoria:</label>
            <select id="vistoria" value={vistoriaSelecionada} onChange={(e) => setVistoriaSelecionada(e.target.value)} required>
              <option value="">-- Selecione a vistoria --</option>
              {vistoriasPendentes.map((v) => (
                <option key={v.idvistoria} value={v.idvistoria}>
                  {v.nomeempreendimento
                    ? `${v.nomeempreendimento} - Bloco ${v.bloco ?? ""}, Nº ${v.numero ?? ""}`
                    : `Vistoria #${v.idvistoria}`}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="data">Data Desejada:</label>
            <input type="date" id="data" value={dataDesejada} onChange={(e) => setDataDesejada(e.target.value)} required />
          </div>

          <div className="form-group">
            <label htmlFor="hora">Hora Desejada:</label>
            <input type="time" id="hora" value={horaDesejada} onChange={(e) => setHoraDesejada(e.target.value)} required />
          </div>

          <div className="form-group">
            <label htmlFor="motivo">Motivo:</label>
            <textarea id="motivo" rows={3} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} required />
          </div>

          <div className="form-actions">
            <button type="button" className="ui-botao ui-botao--secundario" onClick={() => navigate("/home")}>
              Voltar
            </button>
            <button type="submit" className="ui-botao ui-botao--primario" disabled={!vistoriaSelecionada}>
              Reagendar
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default SolicitarNovaVistoria;
