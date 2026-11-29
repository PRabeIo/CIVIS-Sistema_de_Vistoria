// U8: área do cliente. Um card por imóvel com a vistoria atual, o próximo passo como botão
// (agendar, validar, ver relatório) e o histórico das vistorias anteriores. Substitui os botões
// genéricos "Agendar"/"Validar" (que abriam um select com todas as vistorias) e a paginação falsa.
// F8: cliente sem imóveis vê as boas-vindas.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { SERVER_URL } from "../../config";
import { ROTAS } from "../../rotas";
import { apiFetch, urlDaApi } from "../../services/api";
import { Input, Skeleton, STATUS, StatusBadge } from "../../ui";
import { rotuloTipo } from "../../utils/tipoVistoria";
import "../styles/homePainel.css";

interface Imovel {
  idimovel: number;
  descricao?: string;
  bloco?: string | null;
  numero?: string;
  nomeempreendimento?: string;
  anexos_empreendimento?: string | null;
  idvistoria_atual?: number | null;
  status_vistoria?: string | null;
  tipo_vistoria?: string | null;
  dataagendada?: string | null;
  datahorainicio?: string | null;
  datahorafim?: string | null;
  relatorio_url?: string | null;
}

interface VistoriaCliente {
  idvistoria: number;
  idimovel: number;
  status: string;
  tipo: string;
  dataagendada?: string | null;
  datahorafim?: string | null;
}

const dataHora = (v?: string | null) =>
  v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;

/** A data que importa agora: conclusão, início ou agendamento. */
function quando(i: Imovel) {
  if (i.datahorafim) return `Concluída em ${dataHora(i.datahorafim)}`;
  if (i.datahorainicio) return `Começou em ${dataHora(i.datahorainicio)}`;
  if (i.dataagendada) return `Agendada para ${dataHora(i.dataagendada)}`;
  return null;
}

/** Botão principal do card: o que o cliente precisa fazer (ou ver) agora. */
function ProximoPasso({ imovel }: { imovel: Imovel }) {
  const id = imovel.idvistoria_atual;
  if (!id) return null;
  const detalhe = ROTAS.vistoria(String(id));
  switch (imovel.status_vistoria) {
    case STATUS.aguardandoAgendamento:
      return (
        <Link className="ui-botao ui-botao--primario" to={`${ROTAS.cliente.agendarVistoria}?vistoria=${id}`}>
          Agendar vistoria
        </Link>
      );
    case STATUS.aguardandoValidacao:
      return (
        <Link className="ui-botao ui-botao--primario" to={detalhe}>
          Validar relatório
        </Link>
      );
    default:
      return imovel.relatorio_url ? (
        <a className="ui-botao ui-botao--primario" href={urlDaApi(imovel.relatorio_url)} target="_blank" rel="noopener noreferrer">
          Ver relatório
        </a>
      ) : null;
  }
}

function BoasVindas() {
  return (
    <div className="onboarding-cliente" role="status">
      <h3>Seu cadastro está pronto</h3>
      <p>
        Ainda não há imóveis no seu nome. Quando a construtora cadastrar o seu imóvel (usando o mesmo CPF deste
        cadastro), ele aparece aqui junto com a vistoria de entrega das chaves.
      </p>
      <ol>
        <li>A construtora cadastra o imóvel no seu CPF.</li>
        <li>Você agenda a vistoria pelo card do imóvel.</li>
        <li>Depois da visita, confere e valida o relatório.</li>
      </ol>
      <p>Se o imóvel já foi entregue e não aparece, fale com a construtora e confira se o CPF informado está correto.</p>
    </div>
  );
}

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function HomeCliente() {
  const [busca, setBusca] = useState("");

  const imoveis = useQuery({
    queryKey: ["imoveis", "meus"],
    queryFn: () => apiFetch<Imovel[]>("/imoveis/me"),
    select: (d) => (Array.isArray(d) ? d : []),
    meta: { mensagemErro: "Não foi possível carregar seus imóveis." },
  });
  const vistorias = useQuery({
    queryKey: ["vistorias", "minhas"],
    queryFn: () => apiFetch<VistoriaCliente[]>("/vistorias/minhas"),
    select: (d) => (Array.isArray(d) ? d : []),
    meta: { mensagemErro: "Não foi possível carregar o histórico de vistorias." },
  });

  const lista = imoveis.data;
  const termo = normalizar(busca.trim());
  const visiveis = (lista ?? []).filter(
    (i) => !termo || normalizar([i.nomeempreendimento, i.descricao, i.bloco && `bloco ${i.bloco}`, i.numero].filter(Boolean).join(" ")).includes(termo),
  );
  const paraAgendar = (lista ?? []).filter((i) => i.status_vistoria === STATUS.aguardandoAgendamento).length;
  const paraValidar = (lista ?? []).filter((i) => i.status_vistoria === STATUS.aguardandoValidacao).length;
  const anteriores = (i: Imovel) => (vistorias.data ?? []).filter((v) => v.idimovel === i.idimovel && v.idvistoria !== i.idvistoria_atual);

  return (
    <div className="home-container home-painel">
      <main className="main-content">
        <div className="texto">
          <h1>
            Bem-vindo ao <br /> <span>CIVIS Cliente</span>
          </h1>
          <p>Acompanhe as vistorias dos seus imóveis e veja o que falta fazer em cada um.</p>
        </div>
        <div className="imagem">
          <img src="/imagens/vistoria.png" alt="" />
        </div>
      </main>

      {paraAgendar + paraValidar > 0 ? (
        <p className="pendencias-cliente" role="status">
          {[
            paraAgendar && (paraAgendar === 1 ? "1 vistoria para agendar" : `${paraAgendar} vistorias para agendar`),
            paraValidar && (paraValidar === 1 ? "1 relatório para validar" : `${paraValidar} relatórios para validar`),
          ]
            .filter(Boolean)
            .join(" e ")}
          . Use o botão no card do imóvel.
        </p>
      ) : null}

      <section className="possible-surveys-section" aria-labelledby="titulo-imoveis">
        <div className="menu-header-surveys">
          <h2 id="titulo-imoveis">Meus imóveis</h2>
          {lista && lista.length > 1 ? (
            <Input rotulo="Buscar imóvel" type="search" placeholder="Empreendimento, bloco ou número" value={busca} onChange={(e) => setBusca(e.target.value)} />
          ) : null}
        </div>

        {!lista ? (
          <Skeleton linhas={4} rotulo="Carregando seus imóveis" />
        ) : lista.length === 0 ? (
          <BoasVindas />
        ) : visiveis.length === 0 ? (
          <p className="sem-registros">Nenhum imóvel encontrado para “{busca}”.</p>
        ) : (
          <div className="survey-cards-container">
            {visiveis.map((i) => {
              const historico = anteriores(i);
              return (
                <article key={i.idimovel} className="survey-card">
                  <img
                    src={i.anexos_empreendimento ? `${SERVER_URL}/uploads/${i.anexos_empreendimento}` : "/imagens/vistoria.png"}
                    alt=""
                    className="survey-image"
                  />
                  <h3>
                    {i.nomeempreendimento} · {[i.bloco && `Bloco ${i.bloco}`, i.numero && `nº ${i.numero}`].filter(Boolean).join(", ")}
                  </h3>
                  <div className="cartao-cliente">
                    {i.status_vistoria ? (
                      <p>
                        <StatusBadge status={i.status_vistoria} /> {i.tipo_vistoria ? rotuloTipo(i.tipo_vistoria) : null}
                      </p>
                    ) : (
                      <p>Nenhuma vistoria ainda.</p>
                    )}
                    {quando(i) ? <p>{quando(i)}</p> : null}
                    <div className="cartao-cliente__acoes">
                      <ProximoPasso imovel={i} />
                      {i.idvistoria_atual ? (
                        <Link className="ui-botao ui-botao--secundario" to={ROTAS.vistoria(String(i.idvistoria_atual))}>
                          Ver detalhes
                        </Link>
                      ) : null}
                    </div>
                    {historico.length ? (
                      <details className="cartao-cliente__historico">
                        <summary>
                          {historico.length === 1 ? "1 vistoria anterior" : `${historico.length} vistorias anteriores`}
                        </summary>
                        <ul>
                          {historico.map((v) => (
                            <li key={v.idvistoria}>
                              <Link to={ROTAS.vistoria(String(v.idvistoria))}>
                                {rotuloTipo(v.tipo)} · {dataHora(v.datahorafim ?? v.dataagendada) ?? "sem data"}
                              </Link>{" "}
                              <StatusBadge status={v.status} />
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
