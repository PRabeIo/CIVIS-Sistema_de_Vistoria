import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./ui/ui.css"; // U1: tokens e componentes base
import { ToastProvider } from "./ui";
import { AuthProvider } from "./auth/AuthProvider";
import { QueryClientProvider } from "@tanstack/react-query";
import { criarQueryClient } from "./services/consultas";

const queryClient = criarQueryClient(); // U4: cache das listas

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ToastProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </ToastProvider>
  </React.StrictMode>
);
