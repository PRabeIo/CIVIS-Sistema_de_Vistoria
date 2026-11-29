import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import "./Inicial.css";
import logo from "./logo.png";
import QuemSomosIcon from '/assets/imagenstelainicial/2.png';
import VistoriasImobiliarias from '/assets/imagenstelainicial/3.png';
import LocalizacaoIcon from '/assets/imagenstelainicial/4.png';
import ContatosIcon from '/assets/imagenstelainicial/5.png';

function Inicial() {
    const navigate = useNavigate();
    const [isMenuOpen, setIsMenuOpen] = useState(false); 
 

    useEffect(() => {
        document.body.classList.add("inicial-body");
            return () => {
            document.body.classList.remove("inicial-body");
    };
    }, []);

    const toggleMenu = () => {
        setIsMenuOpen(!isMenuOpen);
    };

    const handleMenuItemClick = (path: string) => {
        setIsMenuOpen(false); 

    if (path === "/login") {
        navigate(path); // Navega para a página de login
    } else {
        // Mapeia os caminhos para os IDs das seções no HTML para rolagem
        const sectionIdMap: Record<string, string> = {
            "/quem-somos": "quem-somos-section",
            "/servicos": "servicos-section",
            "/localizacao": "localizacao-section",
            "/contatos": "contatos-section",
        };
        const targetId = sectionIdMap[path];
        
        if (targetId) {
            const targetElement = document.getElementById(targetId);
            if (targetElement) {
                // Rola suavemente para a seção correspondente
                targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    }
    };

    return (
        <div className="inicial-page-container">
            <header className="inicial-header">
                <div className="logo-section">
                    <img src={logo} alt="CIVIS Logo" className="header-logo" />
                </div>

                <button className="hamburger-menu" onClick={toggleMenu} aria-label="Abrir Menu">
                    &#9776;
                </button>
            </header>

            {isMenuOpen && (
                <div className="mobile-menu-overlay">
                    <button className="close-menu" onClick={toggleMenu} aria-label="Fechar Menu">
                        &times;
                    </button>
                <nav className="mobile-nav-links">
                    <a onClick={() => handleMenuItemClick("/login")}>Login</a>
                    <a onClick={() => handleMenuItemClick("/quem-somos")}>Quem somos</a>
                    <a onClick={() => handleMenuItemClick("/servicos")}>Serviços</a>
                    <a onClick={() => handleMenuItemClick("/localizacao")}>Localização</a>
                    <a onClick={() => handleMenuItemClick("/contatos")}>Contatos</a>
                </nav>
                </div>
          )}

            <main className="hero-section">
                <h1 className="hero-title">
                    CIVIS <br /> <span>VISTORIAS</span>
                </h1>
                <p className="hero-subtitle">
            Garanta a segurança e o valor do seu imóvel com vistorias precisas e confiáveis.
        </p>
                <p className="hero-description">
                    Agende a vistoria, acompanhe cada etapa e valide o relatório do seu imóvel
                    em um só lugar.
                </p>
                <button
                    className="agendar-button"
                    onClick={() => navigate("/login")}
                >
                    REALIZAR LOGIN
                </button>
            </main>

            <section className="bottom-info-section">
                <h2 className="bottom-info-title">O que você encontra <br /> na Civis Vistorias</h2>
        <div className="info-cards-container">
            <div id="quem-somos-section" className="info-card">
                <img src={QuemSomosIcon} alt="Ícone Quem Somos" className="card-icon" />
                <h3>Quem Somos</h3>
                <h4>Excelência e Credibilidade</h4>
                <p>Uma plataforma que liga construtora, vistoriador e cliente, com histórico de tudo o que aconteceu em cada vistoria.</p>
            </div>
            <div id="servicos-section" className="info-card">
                <img src={VistoriasImobiliarias} alt="Ícone de Serviços" className="card-icon" />
                <h3>Vistorias Imobiliárias</h3>
                <p>Vistorias de entrega, periódicas e de saída, com fotos por cômodo e relatório técnico em PDF.</p>
            </div>
            <div id="localizacao-section" className="info-card">
                <img src={LocalizacaoIcon} alt="Ícone de Localização" className="card-icon" />
                <h3>Localização</h3>
                <p>Projeto de demonstração: a CIVIS Vistorias é uma empresa fictícia, sem endereço físico.</p>
            </div>
            <div id="contatos-section" className="info-card">
                <img src={ContatosIcon} alt="Ícone de Contato" className="card-icon" />
                <h3>Contatos</h3>
                <p>Os dados de contato serão preenchidos pela empresa que adotar o sistema.</p>
            </div>
        </div>
            </section>
        </div>
    );
}

export default Inicial;