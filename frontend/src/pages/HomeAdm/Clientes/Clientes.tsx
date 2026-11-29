import { useNavigate } from "react-router-dom";
import "../../styles/listaAdmin.css"; // U1/U2: estilo único das listagens do admin
import { apiFetch } from "../../../services/api";
import { chaves, useClientes, useAtualizarLista } from "../../../services/consultas";
import { avisar, confirmar } from "../../../ui";
import { formatarCpf, formatarTelefone } from "../../../utils/mascaras";

function Clientes() {
  const navigate = useNavigate();
  // U4: lista com cache (TanStack Query); erro de carregamento vira toast
  const { dados: clientes, isLoading: loading } = useClientes();
  const atualizarLista = useAtualizarLista();

  const handleExcluir = async (id: number, nome: string) => {
    // U3: uma confirmação só, digitando o nome (antes eram duas: confirmar e digitar SIM)
    const ok = await confirmar({
      titulo: `Excluir o cliente ${nome}?`,
      mensagem: "O cadastro sai das listas. As vistorias já feitas continuam no histórico.",
      textoConfirmar: "Excluir",
      perigoso: true,
      digitarParaConfirmar: nome,
    });
    if (!ok) return;

    try {
      await apiFetch(`/clientes/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmacao: "SIM" }),
      });

      void atualizarLista(chaves.clientes);
      avisar.sucesso(`Cliente ${nome} excluído(a) com sucesso!`);
    } catch (err) {
      console.error("Erro ao excluir cliente:", err);
      avisar.erro((err as Error).message || "Erro ao excluir cliente.");
    }
  };

  return (
    <div className="home-container lista-admin">

      <main className="admin-page-container">
        <div className="admin-header">
          <h1 className="titulo-centralizado">Gestão de Clientes</h1>

          <button
            className="admin-action-button"
            onClick={() => navigate("/cadastrar-cliente")}
          >
            + Adicionar Cliente
          </button>
        </div>

        {loading ? (
          <p>Carregando clientes...</p>
        ) : clientes.length === 0 ? (
          <p className="sem-registros">Nenhum cliente cadastrado.</p>
        ) : (
          <div className="table-responsive">
            <table className="lista-tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>CPF</th>
                  <th>Email</th>
                  <th>Telefone</th>
                  <th>Ações</th>
                </tr>
              </thead>

              <tbody>
                {clientes.map((cli) => (
                  <tr key={cli.idcliente}>
                    <td data-label="Nome">{cli.nome}</td>
                    <td data-label="CPF">{formatarCpf(cli.cpf)}</td>
                    <td className="mobile-hidden" data-label="Email">
                      {cli.email}
                    </td>
                    <td data-label="Telefone">{formatarTelefone(cli.telefone) || "-"}</td>

                    <td className="acoes-botoes" data-label="">
                      <button
                        className="btn-editar"
                        onClick={() => navigate(`/editar-cliente/${cli.idcliente}`)}
                      >
                        Editar
                      </button>

                      <button
                        className="btn-excluir"
                        onClick={() => handleExcluir(cli.idcliente, cli.nome)}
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

export default Clientes;