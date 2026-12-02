import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  HeartPulse,
  Info,
  PhoneCall,
  Pill,
  RotateCcw,
  Syringe,
  ThumbsDown,
  ThumbsUp,
  Utensils,
  Volume2,
  VolumeX,
} from "lucide-react";

const NOMBRES_FUENTES = {
  "01_horarios_some.txt": "Horarios de Atención y SOME",
  "02_farmacia_recetas.txt": "Farmacia y Retiro de Medicamentos",
  "03_pacam_alimentacion.txt": "Alimentación del Adulto Mayor (PACAM)",
  "04_programa_mas_ama.txt": "Programa Más Adultos Mayores Autovalentes",
  "05_examenes_vacunas.txt": "Toma de Muestras y Vacunatorio",
};

const CONFIG_CATEGORIA = {
  horarios_some: {
    titulo: "Horarios y Atención SOME",
    Icono: CalendarClock,
  },
  farmacia_recetas: {
    titulo: "Farmacia y Medicamentos",
    Icono: Pill,
  },
  pacam_alimentacion: {
    titulo: "Alimentación PACAM",
    Icono: Utensils,
  },
  programa_mas_ama: {
    titulo: "Programa MAS AMA",
    Icono: HeartPulse,
  },
  examenes_vacunas: {
    titulo: "Exámenes y Vacunatorio",
    Icono: Syringe,
  },
  consulta_clinica_bloqueada: {
    titulo: "Orientación de Urgencia",
    Icono: AlertTriangle,
  },
};

// Regex para destacar horarios, teléfonos y cifras clave para facilitar lectura rápida
const REGEX_DATOS_CLAVE =
  /(\b\d{1,2}:\d{2}\s*(?:a\s*\d{1,2}:\d{2}\s*)?(?:horas|hrs\.?)?|\b600\s*360\s*7777\b|\b\d+\s*(?:años|meses|días hábiles|días|horas)\b)/gi;

function resaltarDatosClave(texto, esAlerta) {
  const partes = texto.split(REGEX_DATOS_CLAVE);
  return partes.map((parte, idx) => {
    if (idx % 2 === 1) {
      return (
        <span
          key={idx}
          className={`mx-0.5 inline-block rounded-md px-1.5 py-0.5 font-extrabold ${
            esAlerta
              ? "bg-red-100 text-red-900"
              : "bg-cesfam-celeste text-cesfam-azul-oscuro"
          }`}
        >
          {parte}
        </span>
      );
    }
    return parte;
  });
}

function dividirEnPuntosLegibles(texto) {
  const parrafos = texto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const oraciones = [];
  for (const parrafo of parrafos) {
    const fragmentos = parrafo
      .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¡¿])/)
      .map((f) => f.trim())
      .filter(Boolean);
    oraciones.push(...fragmentos);
  }
  return oraciones.length > 0 ? oraciones : [texto];
}

export default function TarjetaRespuesta({
  resultado,
  hablando,
  feedbackEnviado,
  onReproducir,
  onDetenerVoz,
  onFeedback,
  onLimpiar,
}) {
  const esAlerta = resultado.bloqueada_por_seguridad;
  const esSinCobertura = resultado.sin_cobertura;

  const infoCat = CONFIG_CATEGORIA[resultado.intencion_predicha] || {
    titulo: "Información CESFAM Norte",
    Icono: Info,
  };
  const IconoCategoria = esSinCobertura ? Info : infoCat.Icono;
  const tituloCabecera = esSinCobertura
    ? "Consulta sin cobertura"
    : infoCat.titulo;

  const puntosRespuesta = dividirEnPuntosLegibles(resultado.respuesta_generada);

  const colorBanner = esAlerta
    ? "bg-red-700"
    : esSinCobertura
    ? "bg-amber-700"
    : "bg-cesfam-azul";

  const colorFranja = esAlerta
    ? "bg-cesfam-amarillo"
    : esSinCobertura
    ? "bg-cesfam-amarillo"
    : "bg-cesfam-verde";

  const colorBorde = esAlerta
    ? "border-red-300"
    : esSinCobertura
    ? "border-amber-300"
    : "border-slate-200";

  return (
    <article
      className={`overflow-hidden rounded-3xl border-2 ${colorBorde} bg-white shadow-xl`}
    >
      {/* 1. Cabecera institucional tipo ficha de atención */}
      <div className={`${colorBanner} px-5 py-4 text-white sm:px-7 sm:py-5`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-2 ring-white/25">
              <IconoCategoria className="h-7 w-7 text-cesfam-amarillo" strokeWidth={2.3} />
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-white/80 uppercase">
                {esAlerta
                  ? "Aviso de Seguridad Clínica · SARA"
                  : "Ficha Informativa · CESFAM Norte"}
              </p>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                {tituloCabecera}
              </h2>
            </div>
          </div>

          {/* Control táctil de audio integrado */}
          <div className="flex items-center gap-2">
            {hablando ? (
              <button
                type="button"
                onClick={onDetenerVoz}
                className="inline-flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5 text-base font-extrabold text-slate-900 shadow-md transition hover:bg-slate-100"
              >
                <span className="flex h-5 items-end gap-0.5" aria-hidden="true">
                  <span className="barra-voz h-full w-1 rounded-full bg-cesfam-verde" />
                  <span
                    className="barra-voz h-full w-1 rounded-full bg-cesfam-azul"
                    style={{ animationDelay: "0.2s" }}
                  />
                  <span
                    className="barra-voz h-full w-1 rounded-full bg-cesfam-verde"
                    style={{ animationDelay: "0.4s" }}
                  />
                </span>
                <span>Detener voz</span>
                <VolumeX className="h-5 w-5 text-red-600" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onReproducir}
                className="inline-flex items-center gap-2 rounded-2xl bg-cesfam-amarillo px-5 py-2.5 text-base font-extrabold text-slate-950 shadow-md transition hover:bg-cesfam-amarillo-oscuro"
              >
                <Volume2 className="h-5 w-5" />
                Escuchar respuesta
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Franja corporativa fina */}
      <div className={`h-2 w-full ${colorFranja}`} />

      {/* 2. Banda con la pregunta realizada */}
      <div className="border-b border-slate-200 bg-cesfam-celeste/55 px-5 py-3.5 sm:px-7">
        <div className="border-l-4 border-cesfam-azul pl-3.5">
          <p className="text-xs font-bold tracking-wide text-cesfam-azul uppercase">
            Su consulta
          </p>
          <p className="mt-0.5 text-lg font-semibold text-slate-800">
            “{resultado.texto_consulta}”
          </p>
        </div>
      </div>

      {/* 3. Cuerpo de lectura clara (puntos separados + datos destacados) */}
      <div className="px-5 py-6 sm:px-7 sm:py-7">
        <ul className="space-y-4">
          {puntosRespuesta.map((punto, index) => (
            <li key={index} className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className={`mt-2.5 h-3 w-3 shrink-0 rounded-full ${
                  esAlerta
                    ? "bg-red-600"
                    : esSinCobertura
                    ? "bg-amber-500"
                    : "bg-cesfam-verde"
                }`}
              />
              <p className="text-xl leading-relaxed font-medium text-slate-900 sm:text-[22px]">
                {resaltarDatosClave(punto, esAlerta)}
              </p>
            </li>
          ))}
        </ul>

        {/* Tarjeta destacada solo cuando hay bloqueo clínico */}
        {esAlerta && (
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border-2 border-red-300 bg-red-50 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                <PhoneCall className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-wide text-red-800 uppercase">
                  Orientación médica gratuita 24 horas
                </p>
                <p className="text-2xl font-black tracking-tight text-red-950">
                  Salud Responde: 600 360 7777
                </p>
              </div>
            </div>
            <a
              href="tel:6003607777"
              className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-base font-extrabold text-white shadow hover:bg-red-700"
            >
              <PhoneCall className="h-5 w-5" />
              Llamar ahora
            </a>
          </div>
        )}

        {/* Sello de fuente oficial */}
        {resultado.documentos_fuente_lista?.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <BadgeCheck className="h-5 w-5 shrink-0 text-cesfam-verde-oscuro" />
            <span className="text-sm font-bold text-slate-500">
              Respaldo oficial:
            </span>
            {resultado.documentos_fuente_lista.map((doc) => (
              <span
                key={doc}
                className="text-sm font-extrabold text-cesfam-azul"
              >
                {NOMBRES_FUENTES[doc] || doc}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4. Pie de ficha: valoración y botón claro para reiniciar */}
      <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:px-7">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
          {feedbackEnviado === null ? (
            <>
              <span className="text-base font-bold text-slate-700">
                ¿Fue útil esta información?
              </span>
              <button
                type="button"
                onClick={() => onFeedback(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cesfam-verde px-4 py-2 text-sm font-extrabold text-white shadow-xs transition hover:bg-cesfam-verde-oscuro"
              >
                <ThumbsUp className="h-4 w-4" />
                Sí, gracias
              </button>
              <button
                type="button"
                onClick={() => onFeedback(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
              >
                <ThumbsDown className="h-4 w-4" />
                No me sirvió
              </button>
            </>
          ) : (
            <span className="text-base font-extrabold text-cesfam-azul">
              {feedbackEnviado
                ? "¡Muchas gracias! Nos alegra haberle ayudado."
                : "Gracias por avisarnos. Seguiremos mejorando SARA."}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onLimpiar}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border-2 border-cesfam-azul bg-white px-4 py-2 text-sm font-extrabold text-cesfam-azul transition hover:bg-cesfam-azul hover:text-white"
        >
          <RotateCcw className="h-4 w-4" />
          Nueva consulta
        </button>
      </div>
    </article>
  );
}