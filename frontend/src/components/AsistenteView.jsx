import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Info,
  Loader2,
  Lock,
  Mic,
  PenSquare,
  Pill,
  RotateCcw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  enviarAudioConsulta,
  enviarConsulta,
  enviarFeedback,
} from "../services/api";
import TarjetaRespuesta from "./TarjetaRespuesta";

const NOMBRES_FUENTES = {
  "01_horarios_some.txt": "Horarios de Atención y SOME",
  "02_farmacia_recetas.txt": "Farmacia y Retiro de Medicamentos",
  "03_pacam_alimentacion.txt": "Alimentación del Adulto Mayor (PACAM)",
  "04_programa_mas_ama.txt": "Programa Más Adultos Mayores Autovalentes",
  "05_examenes_vacunas.txt": "Toma de Muestras y Vacunatorio",
};

const TEMAS_ADICIONALES = [
  {
    etiqueta: "Leche Años Dorados (PACAM)",
    consulta: "¿Quiénes tienen derecho y en qué horario se retira la leche Años Dorados del PACAM?",
  },
  {
    etiqueta: "Talleres MAS AMA",
    consulta: "¿Qué requisitos necesito para inscribirme en los talleres del programa MAS AMA?",
  },
  {
    etiqueta: "Exámenes y Vacunas",
    consulta: "¿En qué horario toman exámenes de sangre y atienden en el vacunatorio?",
  },
];

export default function AsistenteView({ onIrAdmin }) {
  const [textoInput, setTextoInput] = useState("");
  const [mostrarTeclado, setMostrarTeclado] = useState(false);
  const [grabando, setGrabando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [estadoCarga, setEstadoCarga] = useState("Buscando respuesta...");
  const [hablando, setHablando] = useState(false);
  const [lecturaAutomatica, setLecturaAutomatica] = useState(true);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [feedbackEnviado, setFeedbackEnviado] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioPlayerRef = useRef(null);
  const lecturaAutoRef = useRef(lecturaAutomatica);
  const respuestaRef = useRef(null);
  const inputTextoRef = useRef(null);

  useEffect(() => {
    lecturaAutoRef.current = lecturaAutomatica;
  }, [lecturaAutomatica]);

  useEffect(() => {
    if (mostrarTeclado && inputTextoRef.current) {
      inputTextoRef.current.focus();
    }
  }, [mostrarTeclado]);

  useEffect(() => {
    if (resultado && respuestaRef.current) {
      respuestaRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [resultado]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const detenerVoz = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
      audioPlayerRef.current = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setHablando(false);
  };

  const reproducirRespuesta = (data) => {
    if (!data) return;
    detenerVoz();

    if (data.audio_base64) {
      const audio = new Audio(`data:audio/mpeg;base64,${data.audio_base64}`);
      audioPlayerRef.current = audio;
      audio.onplay = () => setHablando(true);
      audio.onended = () => setHablando(false);
      audio.onerror = () => setHablando(false);
      audio.play().catch(() => setHablando(false));
      return;
    }

    if ("speechSynthesis" in window && data.respuesta_generada) {
      const utterance = new SpeechSynthesisUtterance(data.respuesta_generada);
      utterance.lang = "es-CL";
      utterance.rate = 0.94;
      const voces = window.speechSynthesis.getVoices();
      const vozEs =
        voces.find((v) => v.lang.toLowerCase().includes("es-cl")) ||
        voces.find((v) => v.lang.toLowerCase().startsWith("es"));
      if (vozEs) utterance.voice = vozEs;
      utterance.onstart = () => setHablando(true);
      utterance.onend = () => setHablando(false);
      utterance.onerror = () => setHablando(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const procesarPreguntaTexto = async (texto) => {
    const limpio = texto.trim();
    if (!limpio) return;

    detenerVoz();
    setError("");
    setEstadoCarga("Consultando información del CESFAM Norte...");
    setCargando(true);
    setFeedbackEnviado(null);

    try {
      const data = await enviarConsulta(limpio, "texto");
      setResultado(data);
      setMostrarTeclado(false);
      setTextoInput("");
      if (lecturaAutoRef.current) {
        reproducirRespuesta(data);
      }
    } catch (err) {
      setError(err.message || "No pudimos conectar con el servidor de SARA.");
    } finally {
      setCargando(false);
    }
  };

  const procesarAudioGrabado = async (audioBlob) => {
    detenerVoz();
    setError("");
    setEstadoCarga("Escuchando y preparando su respuesta...");
    setCargando(true);
    setFeedbackEnviado(null);

    try {
      const data = await enviarAudioConsulta(audioBlob);
      setResultado(data);
      if (lecturaAutoRef.current) {
        reproducirRespuesta(data);
      }
    } catch (err) {
      setError(err.message || "No se pudo procesar su consulta de voz.");
    } finally {
      setCargando(false);
    }
  };

  const alternarMicrofono = async () => {
    if (grabando && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setGrabando(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Este navegador no permite usar el micrófono. Toque el botón verde para escribir su pregunta.");
      return;
    }

    detenerVoz();
    setError("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const tipoFinal = recorder.mimeType || "audio/webm";
        const audioBlob = new Blob(audioChunksRef.current, { type: tipoFinal });

        if (audioBlob.size < 500) {
          setError("La grabación fue muy corta. Toque el botón grande, haga su pregunta y vuelva a tocarlo al terminar.");
          return;
        }
        procesarAudioGrabado(audioBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setGrabando(true);
    } catch {
      setError("No se pudo activar el micrófono. Revise los permisos en su navegador.");
    }
  };

  const manejarSubmitTexto = (e) => {
    e.preventDefault();
    procesarPreguntaTexto(textoInput);
  };

  const manejarFeedback = async (util) => {
    if (!resultado) return;
    try {
      await enviarFeedback(resultado.id, util);
      setFeedbackEnviado(util);
    } catch {
      setError("No se pudo guardar su valoración.");
    }
  };

  const limpiarConsulta = () => {
    detenerVoz();
    setResultado(null);
    setError("");
    setFeedbackEnviado(null);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f3f9fc]">
      {/* Cabecera institucional CESFAM Norte (Estilo Opción C) */}
      <header className="relative">
        <div className="h-24 bg-gradient-to-r from-cesfam-azul-oscuro via-cesfam-azul to-cesfam-azul-medio sm:h-28" />
        <div className="h-3.5 bg-cesfam-verde" />

        {/* Logo circular protagonista */}
        <div className="mx-auto -mt-20 flex flex-col items-center px-4 sm:-mt-24">
          <div className="rounded-full bg-white p-2 shadow-lg ring-4 ring-white">
            <img
              src="/logo-cesfam-norte.png"
              alt="Logo Centro de Salud Familiar Norte Los Ángeles"
              className="h-28 w-28 rounded-full object-contain sm:h-32 sm:w-32"
            />
          </div>
          <p className="mt-3 text-sm font-bold tracking-widest text-cesfam-azul uppercase">
            Centro de Salud Familiar Norte · Los Ángeles
          </p>
          <h1 className="mt-1 text-center text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            ASISTENTE DE VOZ <span className="text-cesfam-azul">SARA</span>
          </h1>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 pt-6 pb-10">
        {/* Botón gigante central con franja corporativa de fondo */}
        <section className="relative flex w-full flex-col items-center py-4">
          {/* Franjas decorativas sutiles inspiradas en la Opción C */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 space-y-0"
          >
            <div className="h-3 w-full rounded-t-full bg-cesfam-verde/90" />
            <div className="h-14 w-full bg-cesfam-azul/95" />
          </div>

          <button
            type="button"
            onClick={alternarMicrofono}
            disabled={cargando}
            aria-label={grabando ? "Detener grabación y enviar" : "Toque aquí para hablar"}
            className={`relative z-10 flex h-56 w-56 flex-col items-center justify-center rounded-full border-[10px] px-4 text-center shadow-2xl transition-all focus:outline-none focus:ring-8 disabled:opacity-75 sm:h-64 sm:w-64 ${
              grabando
                ? "animate-pulse border-cesfam-amarillo bg-red-600 text-white focus:ring-red-300"
                : "border-cesfam-verde bg-cesfam-azul text-white hover:scale-[1.03] hover:bg-cesfam-azul-oscuro focus:ring-cesfam-celeste"
            }`}
          >
            {cargando ? (
              <Loader2 className="h-16 w-16 animate-spin text-cesfam-amarillo sm:h-20 sm:w-20" />
            ) : grabando ? (
              <Square className="h-14 w-14 fill-current text-white sm:h-16 sm:w-16" />
            ) : (
              <Mic className="h-16 w-16 text-white sm:h-20 sm:w-20" strokeWidth={2.2} />
            )}

            <span
              className={`mt-3 text-xl leading-tight font-black tracking-wide sm:text-2xl ${
                grabando ? "text-white" : "text-cesfam-amarillo"
              }`}
            >
              {cargando
                ? "ESPERE UN MOMENTO..."
                : grabando
                ? "¡TOQUE PARA ENVIAR!"
                : "¡TOQUE AQUÍ PARA HABLAR!"}
            </span>
          </button>
        </section>

        {/* Mensajes de estado de grabación o carga */}
        {grabando && (
          <p className="mt-2 rounded-2xl border-2 border-red-300 bg-red-50 px-5 py-2.5 text-center text-lg font-bold text-red-800">
            Le estoy escuchando... Hable con calma y toque el botón rojo al terminar.
          </p>
        )}

        {cargando && (
          <p className="mt-2 text-center text-lg font-bold text-cesfam-azul">
            {estadoCarga}
          </p>
        )}

        {/* Control simple de lectura en voz alta */}
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs">
          <input
            type="checkbox"
            checked={lecturaAutomatica}
            onChange={(e) => setLecturaAutomatica(e.target.checked)}
            className="h-5 w-5 rounded accent-cesfam-azul"
          />
          Leer respuestas en voz alta automáticamente
        </label>

        {/* Mensaje de error */}
        {error && (
          <div
            role="alert"
            className="mt-5 flex w-full items-start gap-3 rounded-2xl border-2 border-red-400 bg-red-50 p-4 text-red-900 shadow-sm"
          >
            <AlertTriangle className="mt-0.5 h-7 w-7 shrink-0 text-red-600" />
            <p className="text-lg font-semibold">{error}</p>
          </div>
        )}

        {/* Ficha de respuesta institucional */}
        {resultado && (
          <div ref={respuestaRef} className="mt-6 w-full">
            <TarjetaRespuesta
              resultado={resultado}
              hablando={hablando}
              feedbackEnviado={feedbackEnviado}
              onReproducir={() => reproducirRespuesta(resultado)}
              onDetenerVoz={detenerVoz}
              onFeedback={manejarFeedback}
              onLimpiar={limpiarConsulta}
            />
          </div>
        )}

        {/* Cuadro desplegable para escribir una pregunta (al tocar el bloque verde) */}
        {mostrarTeclado && (
          <section className="mt-6 w-full rounded-3xl border-4 border-cesfam-verde bg-white p-5 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">
                Escriba su pregunta aquí
              </h2>
              <button
                type="button"
                onClick={() => setMostrarTeclado(false)}
                aria-label="Cerrar cuadro de texto"
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={manejarSubmitTexto} className="flex flex-col gap-3 sm:flex-row">
              <input
                ref={inputTextoRef}
                type="text"
                value={textoInput}
                onChange={(e) => setTextoInput(e.target.value)}
                placeholder="Ej. ¿A qué hora entregan la leche Años Dorados?"
                className="flex-1 rounded-2xl border-2 border-slate-300 px-4 py-4 text-xl text-slate-900 placeholder:text-slate-400 focus:border-cesfam-azul focus:outline-none"
              />
              <button
                type="submit"
                disabled={cargando || grabando || textoInput.trim().length < 2}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-cesfam-azul px-6 py-4 text-xl font-extrabold text-white shadow hover:bg-cesfam-azul-oscuro disabled:opacity-50"
              >
                <Send className="h-6 w-6" />
                Enviar
              </button>
            </form>

            {/* Accesos rápidos a los demás programas del CESFAM */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                Otros trámites frecuentes:
              </p>
              <div className="flex flex-wrap gap-2">
                {TEMAS_ADICIONALES.map((tema) => (
                  <button
                    key={tema.etiqueta}
                    type="button"
                    disabled={cargando || grabando}
                    onClick={() => procesarPreguntaTexto(tema.consulta)}
                    className="rounded-full border-2 border-cesfam-azul/30 bg-cesfam-celeste px-4 py-2 text-sm font-bold text-cesfam-azul transition hover:bg-cesfam-azul hover:text-white disabled:opacity-50"
                  >
                    {tema.etiqueta}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Tres botones gigantes de acceso rápido (Opción C) */}
        <section className="mt-7 grid w-full grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Botón Verde: Escribir */}
          <button
            type="button"
            disabled={cargando || grabando}
            onClick={() => setMostrarTeclado((prev) => !prev)}
            className="flex min-h-40 flex-col items-center justify-center rounded-3xl bg-cesfam-verde p-6 text-center text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-cesfam-verde-oscuro focus:outline-none focus:ring-4 focus:ring-cesfam-verde/40 disabled:opacity-60"
          >
            <PenSquare className="h-14 w-14" strokeWidth={2.2} />
            <span className="mt-3 text-xl leading-tight font-extrabold">
              Escribir una pregunta
            </span>
          </button>

          {/* Botón Azul: Horarios */}
          <button
            type="button"
            disabled={cargando || grabando}
            onClick={() =>
              procesarPreguntaTexto(
                "¿Cuáles son los horarios de atención del CESFAM y del mesón SOME?"
              )
            }
            className="flex min-h-40 flex-col items-center justify-center rounded-3xl bg-cesfam-azul-medio p-6 text-center text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-cesfam-azul focus:outline-none focus:ring-4 focus:ring-cesfam-azul/40 disabled:opacity-60"
          >
            <CalendarClock className="h-14 w-14" strokeWidth={2.2} />
            <span className="mt-3 text-xl leading-tight font-extrabold">
              Horarios de Atención
            </span>
          </button>

          {/* Botón Amarillo: Remedios y Recetas */}
          <button
            type="button"
            disabled={cargando || grabando}
            onClick={() =>
              procesarPreguntaTexto(
                "¿En qué horario atiende farmacia y qué documentos necesito para retirar mis medicamentos?"
              )
            }
            className="flex min-h-40 flex-col items-center justify-center rounded-3xl bg-cesfam-amarillo p-6 text-center text-slate-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-cesfam-amarillo-oscuro focus:outline-none focus:ring-4 focus:ring-cesfam-amarillo/50 disabled:opacity-60"
          >
            <Pill className="h-14 w-14 text-slate-950" strokeWidth={2.2} />
            <span className="mt-3 text-xl leading-tight font-extrabold">
              Remedios y Recetas
            </span>
          </button>
        </section>
      </main>

      {/* Pie de página institucional con acceso discreto a /admin */}
      <footer className="border-t border-slate-200 bg-white px-4 py-4">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 text-center text-xs text-slate-500 sm:flex-row sm:text-left">
          <p>
            SARA entrega orientación administrativa anónima (no solicita RUT ni guarda
            grabaciones). Ante urgencias llame a{" "}
            <strong className="text-slate-700">Salud Responde: 600 360 7777</strong>.
          </p>
          <button
            type="button"
            onClick={onIrAdmin}
            className="inline-flex shrink-0 items-center gap-1 text-slate-400 transition hover:text-cesfam-azul"
          >
            <Lock className="h-3.5 w-3.5" />
            Gestión interna
          </button>
        </div>
      </footer>
    </div>
  );
}