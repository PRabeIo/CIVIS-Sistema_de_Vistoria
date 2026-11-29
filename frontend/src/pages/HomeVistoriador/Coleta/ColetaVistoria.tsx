// U9: coleta em campo, pensada para o celular. Um passo por vez (dados gerais, cada cômodo, revisão),
// tudo salvo sozinho no servidor enquanto o vistoriador preenche (antes ficava só no localStorage) e
// cada foto enviada assim que tirada, já comprimida, com a câmera traseira. Substitui as telas
// "Iniciar vistoria" (dados gerais) e "Criar relatório" (cômodos + todas as fotos num envio só).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ROTAS } from "../../../rotas";
import { apiFetch, IMAGENS_PDF, urlDaApi } from "../../../services/api";
import { avisar, Button, confirmar, Input, Select, Skeleton, Textarea } from "../../../ui";
import { comprimirImagem } from "../../../utils/comprimirImagem";
import "./coleta.css";

const COMODOS = [
  { chave: "quartos", rotulo: "Quartos" },
  { chave: "banheiros", rotulo: "Banheiros" },
  { chave: "sala", rotulo: "Sala" },
  { chave: "cozinha", rotulo: "Cozinha" },
  { chave: "varanda", rotulo: "Varanda" },
] as const;
const ITENS = [
  { chave: "Estrutura", rotulo: "Estrutura" },
  { chave: "Pintura", rotulo: "Pintura" },
  { chave: "InstalacaoEletrica", rotulo: "Instalação elétrica" },
  { chave: "InstalacaoHidraulica", rotulo: "Instalação hidráulica" },
  { chave: "Piso", rotulo: "Piso" },
  { chave: "Telhado", rotulo: "Telhado" },
] as const;
const ESTADOS = ["Péssimo", "Ruim", "Razoável", "Bom", "Excelente"];
const MAX_FOTOS = 10;
const ESPERA_SALVAR_MS = 1200;

type Comodo = Record<string, string>;
interface Dados {
  dadosGerais: { condicoesclimaticas: string; imprevistos: string; observacoes: string };
  comodos: Record<string, Comodo>;
}
interface Foto {
  id: number;
  comodo: string;
}
interface Envio {
  chave: string;
  comodo: string;
  previa: string;
  arquivo: File;
  erro?: string;
}
type Salvamento = { estado: "salvo" | "pendente" | "salvando" | "erro"; em?: string };

const PASSOS = [{ chave: "gerais", rotulo: "Dados gerais" }, ...COMODOS, { chave: "revisao", rotulo: "Revisar e enviar" }];

const comodoVazio = (): Comodo => ({ Quantidade: "0", observacoes: "" });
/** Cômodo com alguma informação (só esses vão para o servidor). */
const preenchido = (c?: Comodo) => !!c && (Number(c.Quantidade) > 0 || Object.entries(c).some(([k, v]) => k !== "Quantidade" && v));
const hora = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");

export default function ColetaVistoria() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [carregado, setCarregado] = useState<{ editavel: boolean; status: string } | null>(null);
  const [dados, setDados] = useState<Dados | null>(null);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [passo, setPasso] = useState(0);
  const [salvamento, setSalvamento] = useState<Salvamento>({ estado: "salvo" });
  const [enviando, setEnviando] = useState(false);

  // ---------- carregar ----------
  useEffect(() => {
    apiFetch<{ editavel: boolean; status: string; dadosGerais: Partial<Dados["dadosGerais"]>; comodos: Record<string, Comodo>; fotos: Foto[] }>(
      `/vistorias/${id}/coleta`,
    )
      .then((c) => {
        setCarregado({ editavel: c.editavel, status: c.status });
        setDados({
          dadosGerais: { condicoesclimaticas: "", imprevistos: "", observacoes: "", ...c.dadosGerais },
          comodos: c.comodos ?? {},
        });
        setFotos(c.fotos ?? []);
      })
      .catch((erro: Error) => {
        avisar.erro(erro.message || "Não foi possível abrir a coleta.");
        navigate(ROTAS.vistoria(String(id)), { replace: true });
      });
  }, [id, navigate]);

  // ---------- salvamento automático ----------
  const ultimo = useRef<Dados | null>(null);
  const alterado = useRef(false);

  const salvar = useCallback(async () => {
    const atual = ultimo.current;
    if (!atual || !alterado.current) return true;
    alterado.current = false;
    setSalvamento({ estado: "salvando" });
    const comodos = Object.fromEntries(Object.entries(atual.comodos).filter(([, c]) => preenchido(c)));
    try {
      const r = await apiFetch<{ salvoEm: string }>(`/vistorias/${id}/coleta`, {
        method: "PUT",
        body: JSON.stringify({ comodos, dadosGerais: atual.dadosGerais }),
      });
      if (!alterado.current) setSalvamento({ estado: "salvo", em: r.salvoEm });
      return true;
    } catch (erro) {
      alterado.current = true; // tenta de novo na próxima mudança ou pelo botão
      setSalvamento({ estado: "erro" });
      avisar.erro((erro as Error).message || "Não foi possível salvar.");
      return false;
    }
  }, [id]);

  const alterar = (muda: (d: Dados) => Dados) => {
    setDados((d) => {
      if (!d) return d;
      const novo = muda(d);
      ultimo.current = novo;
      alterado.current = true;
      return novo;
    });
    setSalvamento((s) => (s.estado === "erro" ? s : { estado: "pendente" }));
  };

  useEffect(() => {
    if (salvamento.estado !== "pendente") return undefined;
    const t = setTimeout(salvar, ESPERA_SALVAR_MS);
    return () => clearTimeout(t);
  }, [salvamento, dados, salvar]);

  // salva o que faltar ao sair da tela
  useEffect(() => () => void salvar(), [salvar]);

  // ---------- fotos ----------
  const enviarFoto = async (envio: Envio) => {
    setEnvios((l) => l.map((e) => (e.chave === envio.chave ? { ...e, erro: undefined } : e)));
    const fd = new FormData();
    fd.append("comodo", envio.comodo);
    fd.append("foto", envio.arquivo);
    try {
      const foto = await apiFetch<Foto>(`/vistorias/${id}/fotos`, { method: "POST", body: fd });
      setFotos((l) => [...l, foto]);
      setEnvios((l) => l.filter((e) => e.chave !== envio.chave));
      URL.revokeObjectURL(envio.previa);
    } catch (erro) {
      setEnvios((l) => l.map((e) => (e.chave === envio.chave ? { ...e, erro: (erro as Error).message || "Falhou." } : e)));
    }
  };

  const escolherFotos = async (comodo: string, lista: FileList | null) => {
    if (!lista?.length) return;
    const ocupadas = fotos.filter((f) => f.comodo === comodo).length + envios.filter((e) => e.comodo === comodo).length;
    const arquivos = Array.from(lista).slice(0, Math.max(0, MAX_FOTOS - ocupadas));
    if (arquivos.length < lista.length) avisar.info(`Cada cômodo aceita até ${MAX_FOTOS} fotos.`);
    for (const original of arquivos) {
      const arquivo = await comprimirImagem(original);
      if (!IMAGENS_PDF.split(",").includes(arquivo.type)) {
        avisar.erro("Use fotos em JPEG ou PNG.");
        continue;
      }
      const envio: Envio = { chave: crypto.randomUUID(), comodo, arquivo, previa: URL.createObjectURL(arquivo) };
      setEnvios((l) => [...l, envio]);
      void enviarFoto(envio);
    }
  };

  const removerFoto = async (foto: Foto) => {
    if (!(await confirmar({ titulo: "Remover esta foto?", textoConfirmar: "Remover", perigoso: true }))) return;
    try {
      await apiFetch(`/vistorias/${id}/fotos/${foto.id}`, { method: "DELETE" });
      setFotos((l) => l.filter((f) => f.id !== foto.id));
    } catch (erro) {
      avisar.erro((erro as Error).message);
    }
  };

  // ---------- enviar ----------
  const enviarRelatorio = async () => {
    if (!dados) return;
    if (envios.length) {
      avisar.info("Espere as fotos terminarem de enviar.");
      return;
    }
    const usados = COMODOS.filter((c) => Number(dados.comodos[c.chave]?.Quantidade) > 0);
    if (!usados.length) {
      avisar.erro("Informe a quantidade de pelo menos um cômodo.");
      return;
    }
    const brancos = usados.flatMap((c) => ITENS.filter((i) => !dados.comodos[c.chave]?.[i.chave]).map((i) => `${c.rotulo}: ${i.rotulo}`));
    if (
      brancos.length &&
      !(await confirmar({
        titulo: "Há itens sem avaliação",
        mensagem: `${brancos.join("\n")}\n\nEles ficam de fora do relatório.`,
        textoConfirmar: "Enviar mesmo assim",
      }))
    ) {
      return;
    }
    setEnviando(true);
    try {
      if (!(await salvar())) return;
      await apiFetch(`/vistorias/${id}/coleta/enviar`, { method: "POST" });
      avisar.sucesso("Dados enviados. O relatório está sendo gerado.");
      navigate(ROTAS.vistoria(String(id)));
    } catch (erro) {
      avisar.erro((erro as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  if (!carregado || !dados) {
    return (
      <div className="coleta">
        <Skeleton linhas={8} rotulo="Carregando a coleta" />
      </div>
    );
  }
  if (!carregado.editavel) {
    return (
      <div className="coleta">
        <p className="coleta-aviso">
          A coleta só pode ser alterada com a vistoria Em Andamento ou Em Revisão (agora: {carregado.status}).
        </p>
        <Link className="ui-botao ui-botao--secundario" to={ROTAS.vistoria(String(id))}>
          Voltar para a vistoria
        </Link>
      </div>
    );
  }

  const atual = PASSOS[passo];
  const comodoAtual = COMODOS.find((c) => c.chave === atual.chave);
  const c = comodoAtual ? (dados.comodos[comodoAtual.chave] ?? comodoVazio()) : null;
  const setComodo = (campo: string, valor: string) =>
    alterar((d) => ({ ...d, comodos: { ...d.comodos, [atual.chave]: { ...(d.comodos[atual.chave] ?? comodoVazio()), [campo]: valor } } }));
  const setGeral = (campo: keyof Dados["dadosGerais"], valor: string) =>
    alterar((d) => ({ ...d, dadosGerais: { ...d.dadosGerais, [campo]: valor } }));

  const indicador = {
    salvo: salvamento.em ? `Salvo às ${hora(salvamento.em)}` : "Tudo salvo",
    pendente: "Alterações não salvas…",
    salvando: "Salvando…",
    erro: "Não foi possível salvar.",
  }[salvamento.estado];

  return (
    <div className="coleta">
      <header className="coleta-topo">
        <Link to={ROTAS.vistoria(String(id))} className="coleta-voltar">
          ← Vistoria nº {id}
        </Link>
        <p className={`coleta-salvo coleta-salvo--${salvamento.estado}`} role="status" aria-live="polite">
          {indicador}
          {salvamento.estado === "erro" ? (
            <button type="button" onClick={() => void salvar()}>
              Tentar de novo
            </button>
          ) : null}
        </p>
      </header>

      <nav className="coleta-passos" aria-label="Passos da coleta">
        {PASSOS.map((p, i) => {
          const temDado = COMODOS.some((x) => x.chave === p.chave) && preenchido(dados.comodos[p.chave]);
          return (
            <button key={p.chave} type="button" aria-current={i === passo ? "step" : undefined} onClick={() => setPasso(i)}>
              {p.rotulo}
              {temDado ? " ✓" : ""}
            </button>
          );
        })}
      </nav>

      <section className="coleta-cartao" aria-labelledby="coleta-titulo">
        <h1 id="coleta-titulo">{atual.rotulo}</h1>

        {atual.chave === "gerais" ? (
          <div className="coleta-campos">
            <Input
              rotulo="Condições climáticas"
              placeholder="Ensolarado, chuvoso, nublado…"
              maxLength={100}
              value={dados.dadosGerais.condicoesclimaticas}
              onChange={(e) => setGeral("condicoesclimaticas", e.target.value)}
            />
            <Textarea rotulo="Imprevistos" rows={3} value={dados.dadosGerais.imprevistos} onChange={(e) => setGeral("imprevistos", e.target.value)} />
            <Textarea rotulo="Observações gerais" rows={4} value={dados.dadosGerais.observacoes} onChange={(e) => setGeral("observacoes", e.target.value)} />
          </div>
        ) : null}

        {comodoAtual && c ? (
          <div className="coleta-campos">
            <div className="coleta-quantidade">
              <span id="rotulo-qtd">Quantidade</span>
              <Button variante="secundario" aria-label="Menos um" onClick={() => setComodo("Quantidade", String(Math.max(0, Number(c.Quantidade) - 1)))}>
                −
              </Button>
              <output aria-labelledby="rotulo-qtd">{Number(c.Quantidade) || 0}</output>
              <Button variante="secundario" aria-label="Mais um" onClick={() => setComodo("Quantidade", String(Math.min(50, Number(c.Quantidade) + 1)))}>
                +
              </Button>
            </div>

            {Number(c.Quantidade) > 0 ? (
              <>
                <div className="coleta-itens">
                  {ITENS.map((item) => (
                    <Select key={item.chave} rotulo={item.rotulo} value={c[item.chave] ?? ""} onChange={(e) => setComodo(item.chave, e.target.value)}>
                      <option value="">Não avaliado</option>
                      {ESTADOS.map((e) => (
                        <option key={e} value={e}>
                          {e}
                        </option>
                      ))}
                    </Select>
                  ))}
                </div>
                <Textarea rotulo="Observações do cômodo" rows={3} value={c.observacoes ?? ""} onChange={(e) => setComodo("observacoes", e.target.value)} />

                <div className="coleta-fotos">
                  <h2>Fotos</h2>
                  <ul>
                    {fotos
                      .filter((f) => f.comodo === comodoAtual.chave)
                      .map((f) => (
                        <li key={f.id}>
                          <img src={urlDaApi(`/vistorias/${id}/fotos/${f.id}`)} alt={`Foto de ${comodoAtual.rotulo}`} loading="lazy" />
                          <button type="button" aria-label="Remover foto" onClick={() => removerFoto(f)}>
                            ×
                          </button>
                        </li>
                      ))}
                    {envios
                      .filter((e) => e.comodo === comodoAtual.chave)
                      .map((e) => (
                        <li key={e.chave} className={e.erro ? "coleta-foto--erro" : "coleta-foto--enviando"}>
                          <img src={e.previa} alt="" />
                          {e.erro ? (
                            <button type="button" className="coleta-foto__repetir" onClick={() => enviarFoto(e)}>
                              Falhou. Tentar de novo
                            </button>
                          ) : (
                            <span className="coleta-foto__estado">Enviando…</span>
                          )}
                        </li>
                      ))}
                  </ul>
                  <label className="ui-botao ui-botao--secundario coleta-camera">
                    Tirar ou escolher fotos
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      capture="environment"
                      multiple
                      onChange={(e) => {
                        void escolherFotos(comodoAtual.chave, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </>
            ) : (
              <p className="coleta-dica">Se o imóvel não tem {comodoAtual.rotulo.toLowerCase()}, deixe a quantidade em 0 e siga.</p>
            )}
          </div>
        ) : null}

        {atual.chave === "revisao" ? (
          <div className="coleta-campos">
            <ul className="coleta-resumo">
              {COMODOS.map((x, i) => {
                const dc = dados.comodos[x.chave];
                const qtd = Number(dc?.Quantidade) || 0;
                const avaliados = ITENS.filter((it) => dc?.[it.chave]).length;
                const nFotos = fotos.filter((f) => f.comodo === x.chave).length;
                return (
                  <li key={x.chave}>
                    <button type="button" onClick={() => setPasso(i + 1)}>
                      <strong>{x.rotulo}</strong>
                      <span>{qtd ? `${qtd} · ${avaliados}/${ITENS.length} itens avaliados · ${nFotos} foto(s)` : "Não há"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Button onClick={enviarRelatorio} disabled={enviando || envios.length > 0}>
              {enviando ? "Enviando…" : "Enviar e gerar relatório"}
            </Button>
          </div>
        ) : null}
      </section>

      <footer className="coleta-navegacao">
        <Button variante="secundario" disabled={passo === 0} onClick={() => setPasso((p) => p - 1)}>
          Anterior
        </Button>
        {passo < PASSOS.length - 1 ? <Button onClick={() => setPasso((p) => p + 1)}>Próximo</Button> : null}
      </footer>
    </div>
  );
}

/** Endereços antigos da coleta (dados gerais e criar relatório) → `/vistoriador/coleta/:id`. */
export function RedirecionarColeta() {
  const { id } = useParams();
  return <Navigate to={ROTAS.vistoriador.coleta(id)} replace />;
}
