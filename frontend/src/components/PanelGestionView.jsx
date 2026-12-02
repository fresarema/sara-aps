import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Clock,
  Cpu,
  Database,
  FileText,
  RefreshCw,
  ShieldAlert,
  ThumbsUp,
} from "lucide-react";
import {
  obtenerDocumentos,
  obtenerHistorial,
  reconstruirIndice,
} from "../services/api";

export default function PanelGestionView({ onVolver }) {
  const [historial, setHistorial] = useState(null);
  const [docsData, setDocsData] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [reindexando, setReindexando] = useState(false);
  const [mensajeIndice, setMensajeIndice] = useState("");
  const [error, setError] = useState("");

  const cargarDatos = async () => {
    setCargando(true);
    setError("");
    try {
      const [hist, docs] = await Promise.all([
        obtenerHistorial(),
        obtenerDocumentos(),
      ]);
      setHistorial(hist);
      setDocsData(docs);
    } catch (err) {
      setError(err.message || "Error al cargar el panel de gestión.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const manejarReindexado = async () => {
    setReindexando(true);
    setMensajeIndice("");
    try {
      const res = await reconstruirIndice();
      setMensajeIndice(
        `${res.mensaje} (${res.total_fragmentos} fragmentos vectorizados).`
      );
      await cargarDatos();
    } catch (err) {
      setError(err.message);
    } finally {
      setReindexando(false);
    }
  };

  const resumen = historial?.resumen || {};
  const meta = historial?.modelo_metadata || {};
  const consultas = historial?.consultas || [];
  const porIntencion = historial?.por_intencion || [];
  const documentos = docsData?.documentos || [];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Barra exclusiva del panel interno */}
      <header className="border-b-4 border-cesfam-verde bg-cesfam-azul text-white shadow">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <img
              src="/logo-cesfam-norte.png"
              alt="Logo CESFAM Norte"
              className="h-11 w-11 rounded-full bg-white p-0.5 object-contain"
            />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                SARA · Panel de Gestión y Monitoreo MLOps
              </h1>
              <p className="text-xs text-sky-200">
                CESFAM Norte Los Ángeles — Uso exclusivo de administración
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onVolver}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-cesfam-azul shadow hover:bg-cesfam-celeste"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Asistente Público
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        {cargando && !historial ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            Cargando métricas y registros desde SQLite...
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  Estado del Sistema y Trazabilidad IA
                </h2>
                <p className="text-sm text-slate-600">
                  Métricas persistidas en SQLite, versión del clasificador Scikit-learn e índice FAISS.
                </p>
              </div>
              <button
                type="button"
                onClick={cargarDatos}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                Actualizar datos
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-800">
                {error}
              </div>
            )}

            {/* Tarjetas KPI */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-semibold">Consultas registradas</span>
                  <Database className="h-5 w-5 text-cesfam-azul" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {resumen.total_consultas ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Sin cobertura: {resumen.sin_cobertura ?? 0}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-semibold">Latencia promedio</span>
                  <Clock className="h-5 w-5 text-cesfam-azul" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {resumen.latencia_promedio_seg ?? 0} s
                </p>
                <p className="mt-1 text-xs font-semibold text-cesfam-verde-oscuro">
                  Meta Fase 1: {"< 10 s"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-semibold">Bloqueos clínicos</span>
                  <ShieldAlert className="h-5 w-5 text-red-600" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {resumen.bloqueadas_seguridad ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Derivadas a Urgencias / Salud Responde
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-semibold">Utilidad reportada</span>
                  <ThumbsUp className="h-5 w-5 text-cesfam-verde-oscuro" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {resumen.tasa_utilidad_pct !== null && resumen.tasa_utilidad_pct !== undefined
                    ? `${resumen.tasa_utilidad_pct}%`
                    : "S/D"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Evaluadas: {resumen.total_evaluadas ?? 0}
                </p>
              </div>
            </div>

            {/* Metadata ML + Documentos RAG */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-cesfam-azul">
                  <Cpu className="h-5 w-5" />
                  <h3 className="text-lg font-bold">Clasificador ML (Google Colab)</h3>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">Versión activa</dt>
                    <dd className="font-bold text-slate-900">v{meta.version || "1.1.0"}</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">Accuracy / F1 Macro</dt>
                    <dd className="font-bold text-cesfam-verde-oscuro">
                      {meta.metricas
                        ? `${(meta.metricas.accuracy * 100).toFixed(2)}% / ${(meta.metricas.f1_macro * 100).toFixed(2)}%`
                        : "N/D"}
                    </dd>
                  </div>
                  <div className="col-span-2 rounded-lg bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">Pipeline y librería</dt>
                    <dd className="font-medium text-slate-800">
                      {meta.algoritmo || "TF-IDF + LogisticRegression"} (scikit-learn{" "}
                      {meta.sklearn_version || "1.6.1"})
                    </dd>
                  </div>
                </dl>

                {porIntencion.length > 0 && (
                  <div className="mt-5">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
                      <Activity className="h-4 w-4" />
                      Consultas por intención detectada
                    </h4>
                    <div className="space-y-2">
                      {porIntencion.map((item) => (
                        <div
                          key={item.intencion_predicha}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                        >
                          <span className="font-medium text-slate-700">
                            {item.intencion_predicha}
                          </span>
                          <span className="rounded-full bg-cesfam-celeste px-2.5 py-0.5 text-xs font-bold text-cesfam-azul">
                            {item.total}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-cesfam-azul">
                    <FileText className="h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      Base Documental RAG ({documentos.length} archivos)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={manejarReindexado}
                    disabled={reindexando}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cesfam-verde px-3.5 py-2 text-xs font-bold text-white hover:bg-cesfam-verde-oscuro disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${reindexando ? "animate-spin" : ""}`} />
                    {reindexando ? "Re-indexando..." : "Re-indexar FAISS"}
                  </button>
                </div>

                {mensajeIndice && (
                  <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    {mensajeIndice}
                  </p>
                )}

                <ul className="mt-4 space-y-2.5">
                  {documentos.map((doc) => (
                    <li
                      key={doc.archivo}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-bold text-slate-800">{doc.archivo}</p>
                        <p className="text-xs text-slate-500">{doc.titulo}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {doc.fragmentos} chunks
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Tabla de historial persistido */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-4">
                <h3 className="text-lg font-bold text-slate-900">
                  Historial de Consultas Recientes (SQLite)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Consulta</th>
                      <th className="px-4 py-3">Intención (Confianza)</th>
                      <th className="px-4 py-3">Modelo / Estado</th>
                      <th className="px-4 py-3">Latencia</th>
                      <th className="px-4 py-3">Útil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {consultas.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          Aún no hay consultas registradas.
                        </td>
                      </tr>
                    ) : (
                      consultas.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-xs text-slate-500">#{c.id}</td>
                          <td className="max-w-xs px-4 py-3 font-medium text-slate-800">
                            <p className="truncate" title={c.texto_consulta}>
                              {c.texto_consulta}
                            </p>
                            <span className="text-xs text-slate-400">Canal: {c.canal}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                c.bloqueada_por_seguridad
                                  ? "bg-red-100 text-red-800"
                                  : "bg-cesfam-celeste text-cesfam-azul"
                              }`}
                            >
                              {c.intencion_predicha}
                            </span>
                            <span className="ml-1.5 text-xs text-slate-500">
                              {(c.confianza_intencion * 100).toFixed(0)}%
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {c.llm_usado || "—"}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700">
                            {c.latencia_segundos} s
                          </td>
                          <td className="px-4 py-3 text-xs font-bold">
                            {c.utilidad_usuario === true && (
                              <span className="text-cesfam-verde-oscuro">Sí</span>
                            )}
                            {c.utilidad_usuario === false && (
                              <span className="text-rose-700">No</span>
                            )}
                            {c.utilidad_usuario === null && (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}