import { useNavigate } from "react-router-dom";
import "../../styles/listaAdmin.css"; // U1/U2: estilo único das listagens do admin
import { apiFetch } from "../../../services/api";
import { chaves, useFuncionarios, useAtualizarLista } from "../../../services/consultas";
import { avisar, confirmar } from "../../../ui";
import { formatarCpf, formatarTelefone } from "../../../utils/mascaras";

function Funcionarios() {
  const navigate = useNavigate();
  // U4: lista com cache (TanStack Query); erro de carregamento vira toast
  const { dados: funcionarios, isLoading: loading } = useFuncionarios();
  const atualizarLista = useAtualizarLista();

  const handleExcluir = async (id: number, nome: string) => {
    // U3: uma confirmação só, digitando o nome (antes eram duas: confirmar e digitar SIM)
    const ok = await confirmar({
      titulo: `Excluir o funcionário(a) ${nome}?`,
      mensagem: "O cadastro sai das listas. As vistorias já feitas continuam no histórico.",
      textoConfirmar: "Excluir",
      perigoso: true,
      digitarParaConfirmar: nome,
    });
    if (!ok) return;

    try {
      await apiFetch(`/funcionarios/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmacao: "SIM" }),
      });

      void atualizarLista(chaves.funcionarios);
      avisar.sucesso(`Funcionário(a) ${nome} excluído(a) com sucesso!`);
    } catch (err) {
      console.error("Erro ao excluir funcionário:", err);
      avisar.erro((err as Error).message || "Erro ao excluir funcionário.");
    }
  };

  return (
    <div className="home-container lista-admin">

      <main className="admin-page-container">
        <div className="admin-header">
          <h1 className="titulo-centralizado">Gestão de Funcionários</h1>

          <button
            className="admin-action-button"
            onClick={() => navigate("/cadastrar-funcionario")}
          >
            + Adicionar Funcionário
          </button>
        </div>

        {loading ? (
          <p>Carregando funcionários...</p>
        ) : funcionarios.length === 0 ? (
          <p className="sem-registros">Nenhum funcionário cadastrado.</p>
        ) : (
          <div className="table-responsive">
            <table className="lista-tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>CPF</th>
                  <th>Email</th>
                  <th>Telefone</th>
                  <th>Cargo</th>
                  <th>Ações</th>
                </tr>
              </thead>

              <tbody>
                {funcionarios.map((func) => (
                  <tr key={func.id}>
                    <td data-label="Nome">{func.nome}</td>
                    <td data-label="CPF">{formatarCpf(func.cpf)}</td>
                    <td className="mobile-hidden" data-label="Email">
                      {func.email}
                    </td>
                    <td data-label="Telefone">{formatarTelefone(func.telefone) || "-"}</td>
                    <td data-label="Cargo">{func.cargo}</td>

                    <td className="acoes-botoes" data-label="">
                      <button
                        className="btn-editar"
                        onClick={() => navigate(`/editar-funcionario/${func.id}`)}
                      >
                        Editar
                      </button>

                      <button
                        className="btn-excluir"
                        onClick={() => handleExcluir(func.id, func.nome)}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

export default Funcionarios;