import { useNavigate } from "react-router-dom";
import "../../styles/listaAdmin.css"; // U1/U2: estilo único das listagens do admin
import "./Empreendimentos.css";
import { apiFetch } from "../../../services/api";
import { chaves, useEmpreendimentos, type Empreendimento, useAtualizarLista } from "../../../services/consultas";
import { SERVER_URL } from "../../../config";
import { avisar, confirmar } from "../../../ui";

function Empreendimentos() {
  const navigate = useNavigate();
  // U4: lista com cache (TanStack Query); erro de carregamento vira toast
  const { dados: empreendimentos, isLoading: loading } = useEmpreendimentos();
  const atualizarLista = useAtualizarLista();

  const handleExcluir = async (id: number, nome: string) => {
    if (!(await confirmar(`Tem certeza que deseja excluir o empreendimento "${nome}"?`))) return;

    try {
      await apiFetch(`/empreendimentos/${id}`, { method: "DELETE" });
      void atualizarLista(chaves.empreendimentos);
      avisar.sucesso(`Empreendimento "${nome}" excluído com sucesso!`);
    } catch (err) {
      console.error("Erro ao excluir:", err);
      avisar.erro((err as Error).message);
    }
  };

  // Helper pra evitar quebrar se mudar o nome do campo no backend
  const getImg = (emp: Empreendimento) => emp?.anexos ?? emp?.imagemempreendimento ?? emp?.imagem ?? null;
  const BASE_UPLOAD_URL = `${SERVER_URL}/uploads`;

  const buildImgUrl = (imgPath: string | null) => {
    if (!imgPath) return "/imagens/vistoria.png";

    // se já vier com "http..." retorna direto
    if (String(imgPath).startsWith("http")) return imgPath;

    // se vier com "/uploads/..." normaliza
    if (String(imgPath).startsWith("/uploads/")) return `${SERVER_URL}${imgPath}`;

    // se vier com subpasta tipo "empreendimentos/arquivo.png" ou só "arquivo.png"
    const clean = String(imgPath).replace(/^\/+/, "");
    return `${BASE_UPLOAD_URL}/empreendimentos/${clean}`;
  };

  return (
    <div className="home-container lista-admin">

      <main className="admin-page-container">
        <div className="admin-header">
          <h1 className="titulo-centralizado">Gestão de Empreendimentos</h1>
          <button
            className="admin-action-button"
            onClick={() => navigate("/cadastrar-empreendimento")}
          >
            Adicionar Empreendimento
          </button>
        </div>

        {loading ? (
          <p>Carregando empreendimentos...</p>
        ) : empreendimentos.length === 0 ? (
          <p className="sem-registros">Nenhum empreendimento cadastrado.</p>
        ) : (
          <div className="table-responsive">
            <table className="lista-tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Construtora</th>
                  <th className="mobile-hidden">Endereço</th>
                  <th>Ações</th>
                </tr>
              </thead>

              <tbody>
                {empreendimentos.map((emp) => {
                  const img = getImg(emp);
                  const imgUrl = buildImgUrl(img);

                  return (
                    <tr key={emp.idempreendimento}>
                      <td data-label="Nome">
                        <div className="emp-nome-wrapper">
                          <div className="emp-nome-text">{emp.nome}</div>
                          <div
                            className="emp-thumb"
                            style={{ backgroundImage: `url(${imgUrl})` }}
                            aria-label={`Imagem do empreendimento ${emp.nome}`}
                          />
                        </div>
                      </td>

                      <td data-label="Construtora">{emp.construtora || "-"}</td>

                      <td className="mobile-hidden" data-label="Endereço">
                        {emp.rua || "-"}, {emp.cidade || "-"} / {emp.estado || "-"} -{" "}
                        {emp.cep || "-"}
                      </td>

                      <td data-label="Ações">
                        <div className="acoes-botoes">
                          <button
                            className="btn-ver-imoveis"
                            onClick={() =>
                              navigate(`/imoveis?empreendimentoid=${emp.idempreendimento}`)
                            }
                          >
                            Exibir Imóveis
                          </button>

                          <button
                            className="btn-excluir"
                            onClick={() => handleExcluir(emp.idempreendimento, emp.nome)}
                          >
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

export default Empreendimentos;