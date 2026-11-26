import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  FileText,
  Info,
  Loader2,
  Mic,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  enviarAudioConsulta,
  enviarConsulta,
  enviarFeedback,
} from "../services/api";

const ETIQUETAS_INTENCION = {
  horarios_some: "Horarios y SOME",
  farmacia_recetas: "Farmacia y Recetas",
  pacam_alimentacion: "Alimentación PACAM",
  programa_mas_ama: "Programa MAS AMA",
  examenes_vacunas: "Exámenes y Vacunatorio",
  consulta_clinica_bloqueada: "Derivación de Seguridad Clínica",
};

const EJEMPLOS_RAPIDOS = [
  "¿Qué necesito para entrar a los talleres del programa MAS AMA?",
  "¿A qué hora puedo retirar mis remedios en farmacia?",
  "¿Cuándo entregan la leche Años Dorados del PACAM?",
  "Me duele mucho el pecho y estoy mareado, ¿qué pastilla tomo?",
];

export default function AsistenteView() {
  const [textoInput, setTextoInput] = useState("");
  const [grabando, setGrabando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [estadoCarga, setEstadoCarga] = useState("Consultando...");
  const [hablando, setHablando] = useState(false);
  const [lecturaAutomatica, setLecturaAutomatica] = useState(true);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [feedbackEnviado, setFeedbackEnviado] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioPlayerRef = useRef(null);
  const lecturaAutoRef = useRef(lecturaAutomatica);

  useEffect(() => {
    lecturaAutoRef.current = lecturaAutomatica;
  }, [lecturaAutomatica]);

  // Libera micrófono y reproductor al salir de la vista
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

    // Prioriza el audio MP3 neuronal chileno generado por edge-tts en el backend
    if (data.audio_base64) {
      const audio = new Audio(`data:audio/mpeg;base64,${data.audio_base64}`);
      audioPlayerRef.current = audio;
      audio.onplay = () => setHablando(true);
      audio.onended = () => setHablando(false);
      audio.onerror = () => setHablando(false);
      audio.play().catch(() => setHablando(false));
      return;
    }

    // Respaldo con síntesis del navegador solo si edge-tts no estuvo disponible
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
    setEstadoCarga("Consultando documentos del CESFAM...");
    setCargando(true);
    setFeedbackEnviado(null);

    try {
      const data = await enviarConsulta(limpio, "texto");
      setResultado(data);
      if (lecturaAutoRef.current) {
        reproducirRespuesta(data);
      }
    } catch (err) {
      setError(err.message || "Error al conectar con el servidor de SARA.");
    } finally {
      setCargando(false);
    }
  };

  const procesarAudioGrabado = async (audioBlob) => {
    detenerVoz();
    setError("");
    setEstadoCarga("Transcribiendo voz y consultando...");
    setCargando(true);
    setFeedbackEnviado(null);

    try {
      const data = await enviarAudioConsulta(audioBlob);
      setTextoInput(data.texto_consulta);
      setResultado(data);
      if (lecturaAutoRef.current) {
        reproducirRespuesta(data);
      }
    } catch (err) {
      setError(err.message || "No se pudo procesar la consulta de voz.");
    } finally {
      setCargando(false);
    }
  };

  const alternarMicrofono = async () => {
    // Si ya está grabando, detiene la grabación y envía el audio
    if (grabando && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setGrabando(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Su navegador no permite acceso al micrófono. Escriba su consulta abajo.");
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
        // Libera el micrófono inmediatamente al terminar de grabar
        stream.getTracks().forEach((track) => track.stop());
        const tipoFinal = recorder.mimeType || "audio/webm";
        const audioBlob = new Blob(audioChunksRef.current, { type: tipoFinal });

        if (audioBlob.size < 500) {
          setError("La grabación fue demasiado corta. Presione HABLAR, diga su pregunta y luego presione ENVIAR.");
          return;
        }
        procesarAudioGrabado(audioBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setGrabando(true);
    } catch {
      setError("No se pudo acceder al micrófono. Verifique que esté conectado y con permisos activos.");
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
      setError("No se pudo registrar su valoración.");
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Encabezado accesible */}
      <section className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Hola, soy SARA. ¿En qué trámite del CESFAM le puedo ayudar?
          </h2>
          <p className="mt-2 max-w-2xl text-lg text-slate-600">
            Presione el botón para comenzar a hablar y vuelva a presionarlo al terminar su
            pregunta. Puede consultar horarios, farmacia, leche PACAM, exámenes, vacunas o MAS AMA.
          </p>

          {/* Botón principal de micrófono */}
          <button
            type="button"
            onClick={alternarMicrofono}
            disabled={cargando}
            aria-label={grabando ? "Detener y enviar consulta" : "Presionar para hablar"}
            className={`mt-6 flex h-36 w-36 flex-col items-center justify-center rounded-full border-4 text-white shadow-lg transition-all focus:outline-none focus:ring-4 focus:ring-teal-300 disabled:opacity-60 ${
              grabando
                ? "animate-pulse border-red-300 bg-red-600 hover:bg-red-700"
                : "border-teal-300 bg-teal-700 hover:scale-105 hover:bg-teal-800"
            }`}
          >
            {cargando ? (
              <Loader2 className="h-12 w-12 animate-spin" />
            ) : grabando ? (
              <Square className="h-10 w-10 fill-current" />
            ) : (
              <Mic className="h-12 w-12" />
            )}
            <span className="mt-2 text-base font-bold">
              {cargando ? "ESPERE..." : grabando ? "ENVIAR" : "HABLAR"}
            </span>
          </button>

          {grabando && (
            <p className="mt-3 rounded-full bg-red-50 px-4 py-1.5 text-sm font-bold text-red-700">
              Grabando... Hable con calma y presione el botón rojo cuando termine.
            </p>
          )}

          {cargando && (
            <p className="mt-3 text-sm font-semibold text-teal-800">{estadoCarga}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={lecturaAutomatica}
                onChange={(e) => setLecturaAutomatica(e.target.checked)}
                className="h-5 w-5 rounded accent-teal-700"
              />
              Leer respuestas automáticamente en voz alta
            </label>
          </div>
        </div>

        {/* Entrada alternativa por texto */}
        <form onSubmit={manejarSubmitTexto} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={textoInput}
            onChange={(e) => setTextoInput(e.target.value)}
            placeholder="O escriba aquí su consulta (ej. ¿A qué hora abre farmacia?)"
            className="flex-1 rounded-xl border-2 border-slate-300 px-4 py-3.5 text-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={cargando || grabando || textoInput.trim().length < 2}
            className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3.5 text-lg font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {cargando ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Consultando...
              </>
            ) : (
              <>
                <Send className="h-5 w-5" />
                Preguntar
              </>
            )}
          </button>
        </form>

        {/* Sugerencias rápidas para demostración */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Consultas de ejemplo (clic para probar):
          </p>
          <div className="flex flex-wrap gap-2">
            {EJEMPLOS_RAPIDOS.map((ejemplo) => (
              <button
                key={ejemplo}
                type="button"
                disabled={cargando || grabando}
                onClick={() => {
                  setTextoInput(ejemplo);
                  procesarPreguntaTexto(ejemplo);
                }}
                className="rounded-full border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-left text-sm font-medium text-slate-700 transition hover:border-teal-600 hover:bg-teal-50 hover:text-teal-900 disabled:opacity-50"
              >
                {ejemplo}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Mensaje de error */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border-2 border-red-300 bg-red-50 p-4 text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
          <p className="text-base font-medium">{error}</p>
        </div>
      )}

      {/* Tarjeta de respuesta */}
      {resultado && (
        <section
          className={`rounded-2xl border-2 p-6 shadow-md ${
            resultado.bloqueada_por_seguridad
              ? "border-red-500 bg-red-50"
              : resultado.sin_cobertura
              ? "border-amber-400 bg-amber-50"
              : "border-teal-600 bg-white"
          }`}
        >
          {/* Cabecera del estado */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2.5">
              {resultado.bloqueada_por_seguridad ? (
                <AlertTriangle className="h-7 w-7 text-red-600" />
              ) : resultado.sin_cobertura ? (
                <Info className="h-7 w-7 text-amber-600" />
              ) : (
                <Volume2 className="h-7 w-7 text-teal-700" />
              )}
              <div>
                <h3
                  className={`text-lg font-bold ${
                    resultado.bloqueada_por_seguridad
                      ? "text-red-800"
                      : resultado.sin_cobertura
                      ? "text-amber-900"
                      : "text-teal-900"
                  }`}
                >
                  {resultado.bloqueada_por_seguridad
                    ? "Aviso Importante de Seguridad Clínica"
                    : resultado.sin_cobertura
                    ? "Consulta sin cobertura documental"
                    : "Respuesta de SARA"}
                </h3>
                <p className="text-sm text-slate-600">
                  Su pregunta:{" "}
                  <span className="font-medium italic">“{resultado.texto_consulta}”</span>
                </p>
              </div>
            </div>

            {/* Controles de audio */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => reproducirRespuesta(resultado)}
                className="flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800"
              >
                <Volume2 className="h-4 w-4" />
                Escuchar de nuevo
              </button>
              {hablando && (
                <button
                  type="button"
                  onClick={detenerVoz}
                  className="flex items-center gap-2 rounded-xl bg-slate-700 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <VolumeX className="h-4 w-4" />
                  Detener
                </button>
              )}
            </div>
          </div>

          {/* Texto principal en tamaño grande para accesibilidad */}
          <p className="mt-5 whitespace-pre-line text-xl leading-relaxed font-medium text-slate-900 sm:text-2xl">
            {resultado.respuesta_generada}
          </p>

          {/* Trazabilidad técnica */}
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 text-xs font-semibold">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
              Categoría:{" "}
              {ETIQUETAS_INTENCION[resultado.intencion_predicha] ||
                resultado.intencion_predicha}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
              Confianza ML: {(resultado.confianza_intencion * 100).toFixed(1)}%
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
              Latencia: {resultado.latencia_segundos} s
            </span>
            {resultado.documentos_fuente_lista?.map((doc) => (
              <span
                key={doc}
                className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-3 py-1 text-teal-900"
              >
                <FileText className="h-3.5 w-3.5" />
                Fuente: {doc}
              </span>
            ))}
          </div>

          {/* Feedback de utilidad persistido en SQLite */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100/80 p-4">
            <span className="text-base font-semibold text-slate-800">
              ¿Le sirvió esta orientación?
            </span>
            {feedbackEnviado === null ? (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => manejarFeedback(true)}
                  className="flex items-center gap-2 rounded-xl border-2 border-emerald-600 bg-white px-4 py-2 text-base font-bold text-emerald-800 hover:bg-emerald-50"
                >
                  <ThumbsUp className="h-5 w-5" />
                  Sí, me sirvió
                </button>
                <button
                  type="button"
                  onClick={() => manejarFeedback(false)}
                  className="flex items-center gap-2 rounded-xl border-2 border-rose-600 bg-white px-4 py-2 text-base font-bold text-rose-800 hover:bg-rose-50"
                >
                  <ThumbsDown className="h-5 w-5" />
                  No me sirvió
                </button>
              </div>
            ) : (
              <span className="text-base font-bold text-teal-800">
                {feedbackEnviado
                  ? "¡Gracias! Guardamos su valoración positiva."
                  : "Gracias por avisarnos. Revisaremos esta respuesta para mejorar SARA."}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Aviso de privacidad visible */}
      <p className="text-center text-xs text-slate-500">
        SARA es un asistente exclusivamente administrativo y anónimo. No solicita RUT ni
        ficha clínica y no almacena grabaciones de voz. Ante urgencias médicas llame a{" "}
        <strong>Salud Responde: 600 360 7777</strong>.
      </p>
    </div>
  );
}