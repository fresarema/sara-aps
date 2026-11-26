import { useState } from "react";
import { BarChart3, HeartPulse, Mic } from "lucide-react";
import AsistenteView from "./components/AsistenteView";
import PanelGestionView from "./components/PanelGestionView";

export default function App() {
  const [vistaActiva, setVistaActiva] = useState("asistente");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Barra superior */}
      <header className="border-b border-teal-800 bg-teal-900 text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700">
              <HeartPulse className="h-6 w-6 text-teal-100" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">SARA</h1>
              <p className="text-xs text-teal-200">
                Sistema de Asistencia y Respuesta en APS
              </p>
            </div>
          </div>

          <nav className="flex gap-2">
            <button
              type="button"
              onClick={() => setVistaActiva("asistente")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                vistaActiva === "asistente"
                  ? "bg-white text-teal-900 shadow"
                  : "bg-teal-800 text-teal-100 hover:bg-teal-700"
              }`}
            >
              <Mic className="h-4 w-4" />
              Asistente de Voz
            </button>
            <button
              type="button"
              onClick={() => setVistaActiva("panel")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                vistaActiva === "panel"
                  ? "bg-white text-teal-900 shadow"
                  : "bg-teal-800 text-teal-100 hover:bg-teal-700"
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Panel Gestión / MLOps
            </button>
          </nav>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="px-4 py-8">
        {vistaActiva === "asistente" ? <AsistenteView /> : <PanelGestionView />}
      </main>
    </div>
  );
}