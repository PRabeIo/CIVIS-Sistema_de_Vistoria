// Endereços do backend, configuráveis pelo .env da raiz do repositório (VITE_SERVER_URL, VITE_API_URL).
const semBarraFinal = (url: string): string => url.replace(/\/$/, "");

export const SERVER_URL: string = semBarraFinal(import.meta.env.VITE_SERVER_URL || "http://localhost:3001");
export const API_BASE_URL: string = semBarraFinal(import.meta.env.VITE_API_URL || `${SERVER_URL}/api`);
