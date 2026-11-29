import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "../../services/api";

interface Funcionario {
  id: number;
  nome: string;
  cargo: string;
  ativo: boolean;
}

interface Props {
  vistoria: { idvistoria: number; idvistoriador?: number | null; nomevistoriador?: string | null };
  aoConcluir: () => void;
}

// F5 (DEC-2): antes do início, o admin atribui, troca ou devolve ao pool o vistoriador.
// Conflito de horário (mesmo vistoriador a menos de 2 h) é recusado pela API (409).
// A tela monta com `key={idvistoriador}` para o select voltar ao valor atual depois de salvar.
export default function AtribuicaoAdmin({ vistoria, aoConcluir }: Props) {
  const atual = vistoria.idvistoriador == null ? "" : String(vistoria.idvistoriador);
  const [vistoriadores, setVistoriadores] = useState<Funcionario[]>([]);
  const [idvistoriador, setIdvistoriador] = useState(atual);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    apiFetch<Funcionario[]>("/funcionarios")
      .then((lista) =>
        setVistoriadores(Array.isArray(lista) ? lista.filter((f) => f.cargo === "Vistoriador" && f.ativo) : [])
      )
      .catch(() => setVistoriadores([]));
  }, []);

  const semMudanca = idvistoriador === atual;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await apiFetch(`/vistorias/${vistoria.idvistoria}/atribuir`, {
        method: "PUT",
        body: JSON.stringify({
          idvistoriador: idvistoriador ? Number(idvistoriador) : null,
          motivo: motivo || undefined,
        }),
      });
      setMotivo("");
      aoConcluir();
    } catch (err) {
      setErro((err as Error).message || "Não foi possível atribuir o vistoriador.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="analise-admin" aria-labelledby="atribuicao-titulo">
      <h2 id="atribuicao-titulo">Vistoriador responsável</h2>
      <p>
        {vistoria.idvistoriador
          ? `Atribuída a ${vistoria.nomevistoriador || `ID ${vistoria.idvistoriador}`}.`
          : "Sem vistoriador: está no pool e o primeiro vistoriador que iniciar assume."}
      </p>

      <form onSubmit={salvar}>
        <label htmlFor="atribuir-vistoriador">Vistoriador</label>
        <select
          id="atribuir-vistoriador"
          value={idvistoriador}
          onChange={(e) => setIdvistoriador(e.target.value)}
        >
          <option value="">Nenhum (deixar no pool)</option>
          {vistoriadores.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>

        <label htmlFor="atribuir-motivo">Observação (opcional)</label>
        <input
          id="atribuir-motivo"
          type="text"
          maxLength={1000}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Fica no histórico da vistoria"
        />

        {erro ? (
          <p className="aviso-revisao" role="alert">
            {erro}
          </p>
        ) : null}

        <div className="analise-acoes">
          <button type="submit" className="ui-botao ui-botao--primario" disabled={enviando || semMudanca}>
            {idvistoriador ? "Atribuir vistoriador" : "Devolver ao pool"}
          </button>
        </div>
      </form>
    </section>
  );
}
