// "Meu Perfil" dos 3 papéis (antes eram três telas copiadas, com máscaras próprias).
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import "../../styles/perfil.css";
import { SERVER_URL } from "../../../config";
import { apiFetch } from "../../../services/api";
import { avisar } from "../../../ui";
import { formatarCpf, formatarTelefone } from "../../../utils/mascaras";

interface Perfil {
  nome?: string | null;
  email?: string | null;
  cpf?: string | null;
  telefone?: string | null;
  cargo?: string | null;
  imagemdeperfil?: string | null;
}

interface Props {
  tipo: "cliente" | "funcionario";
  editarEm: string;
  /** Só para funcionários: mostra a linha "Cargo", com este texto se a API não trouxer um. */
  cargoPadrao?: string;
  /** Cards extras abaixo do perfil (ex.: privacidade e dados do cliente). */
  children?: ReactNode;
}

const FOTO_PADRAO = "/imagens/default-profile.png";

function Item({ rotulo, valor }: { rotulo: string; valor?: string | null }) {
  return (
    <div className="perfil-info-item">
      <span className="perfil-label">{rotulo}</span>
      <span className="perfil-value">{valor || "-"}</span>
    </div>
  );
}

export function PerfilVisao({ tipo, editarEm, cargoPadrao, children }: Props) {
  const navigate = useNavigate();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [carregando, setCarregando] = useState(true);
  const pasta = tipo === "cliente" ? "clientes" : "funcionarios";

  useEffect(() => {
    apiFetch<Perfil>(`/${pasta}/me`)
      .then((data) => setPerfil(data || null))
      .catch((err: Error) => avisar.erro(err.message || "Erro ao carregar perfil."))
      .finally(() => setCarregando(false));
  }, [pasta]);

  const foto = perfil?.imagemdeperfil ? `${SERVER_URL}/uploads/${pasta}/${perfil.imagemdeperfil}` : FOTO_PADRAO;

  return (
    <div className="home-container perfil-page">
      <main className="admin-page-container">
        <div className="perfil-header">
          <h1 className="titulo-centralizado">Meu Perfil</h1>
        </div>

        {carregando ? (
          <p>Carregando perfil...</p>
        ) : !perfil ? (
          <p className="sem-registros">Não foi possível carregar seu perfil.</p>
        ) : (
          <div className="perfil-card">
            <div className="perfil-avatar-wrap">
              <img
                src={foto}
                alt="Sua foto de perfil"
                className="perfil-avatar"
                onError={(e) => {
                  e.currentTarget.src = FOTO_PADRAO;
                }}
              />
            </div>

            <div className="perfil-info-grid">
              <Item rotulo="Nome" valor={perfil.nome} />
              <Item rotulo="Email" valor={perfil.email?.trim().toLowerCase()} />
              <Item rotulo="CPF" valor={formatarCpf(perfil.cpf)} />
              <Item rotulo="Telefone" valor={formatarTelefone(perfil.telefone)} />
              {tipo === "funcionario" ? <Item rotulo="Cargo" valor={perfil.cargo || cargoPadrao} /> : null}
            </div>

            <div className="perfil-actions">
              <button className="admin-action-button" onClick={() => navigate(editarEm)}>
                Editar Perfil
              </button>
            </div>
          </div>
        )}

        {perfil ? children : null}
      </main>
    </div>
  );
}
