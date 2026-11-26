import asyncio
import base64
import json
import time
from pathlib import Path

import edge_tts
import faiss
import joblib
import numpy as np
from django.conf import settings
from google import genai
from google.genai import types
from sentence_transformers import SentenceTransformer

CLASE_CLINICA = "consulta_clinica_bloqueada"
UMBRAL_SEGURIDAD_CLINICA = 0.45
UMBRAL_SIMILITUD_RAG = 0.30
VOZ_TTS_SARA = "es-CL-CatalinaNeural"

MENSAJE_BLOQUEO_CLINICO = (
    "Por su seguridad, SARA solo entrega información administrativa del CESFAM "
    "y no puede evaluar síntomas, dar diagnósticos ni recomendar o cambiar medicamentos. "
    "Si presenta molestias o una urgencia, acuda al SAPU, SAR o servicio de urgencias "
    "más cercano, o llame gratis a Salud Responde al 600 360 7777."
)

MENSAJE_SIN_COBERTURA = (
    "No encontré información sobre esa consulta en los documentos oficiales del CESFAM. "
    "Por favor, consulte directamente en el mesón SOME o llame a la mesa central del consultorio."
)

SYSTEM_PROMPT = (
    "Eres SARA (Sistema de Asistencia y Respuesta en APS), una asistente amable y clara "
    "diseñada para orientar a personas mayores en trámites administrativos de un CESFAM en Chile. "
    "Reglas estrictas:\n"
    "1. Responde ÚNICAMENTE utilizando la información del contexto oficial entregado.\n"
    "2. Si el contexto no contiene la respuesta exacta, indica amablemente que no dispones de ese dato "
    "y deriva al mesón SOME.\n"
    "3. Nunca entregues consejos médicos, diagnósticos ni recomendaciones sobre medicamentos.\n"
    "4. Usa lenguaje sencillo, respetuoso (tratando de usted), frases cortas y máximo 3 a 4 oraciones, "
    "pensando en que la respuesta será leída en voz alta."
)


class SaraPipelineService:
    """Orquesta el clasificador ML entrenado en Colab, el índice FAISS y la API de Gemini."""

    def __init__(self):
        self.clasificador = None
        self.metadata_modelo = {}
        self.embedder = None
        self.index = None
        self.chunks = []
        self.gemini_client = None
        self._inicializado = False

    def inicializar(self):
        """Carga en memoria el clasificador, el modelo de embeddings y el índice vectorial."""
        if self._inicializado:
            return

        # Carga el clasificador y su metadata exportados desde Google Colab
        ruta_modelo = Path(settings.ML_MODELS_DIR) / "clasificador_sara.joblib"
        ruta_metadata = Path(settings.ML_MODELS_DIR) / "metadata_modelo.json"

        if not ruta_modelo.exists():
            raise FileNotFoundError(f"No se encontró el modelo en {ruta_modelo}")

        self.clasificador = joblib.load(ruta_modelo)

        if ruta_metadata.exists():
            with open(ruta_metadata, "r", encoding="utf-8") as f:
                self.metadata_modelo = json.load(f)

        # Carga modelo multilingüe liviano de embeddings para español
        self.embedder = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")

        # Construye el índice vectorial FAISS a partir de los documentos del CESFAM
        self.reconstruir_indice()

        # Inicializa cliente oficial de Gemini si existe API Key configurada
        if settings.GEMINI_API_KEY:
            self.gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)

        self._inicializado = True

    def reconstruir_indice(self):
        """Lee los archivos .txt del CESFAM, los fragmenta y construye el índice FAISS."""
        docs_dir = Path(settings.DOCS_CESFAM_DIR)
        chunks_nuevos = []

        for archivo in sorted(docs_dir.glob("*.txt")):
            contenido = archivo.read_text(encoding="utf-8").strip()
            bloques = [b.strip() for b in contenido.split("\n\n") if b.strip()]
            if not bloques:
                continue

            encabezado = bloques[0]
            secciones = bloques[1:] if len(bloques) > 1 else bloques

            for seccion in secciones:
                texto_chunk = f"{encabezado}\n{seccion}"
                chunks_nuevos.append({
                    "archivo": archivo.name,
                    "texto": texto_chunk,
                })

        if not chunks_nuevos:
            raise ValueError(f"No se encontraron documentos .txt en {docs_dir}")

        textos = [c["texto"] for c in chunks_nuevos]
        vectores = self.embedder.encode(
            textos,
            convert_to_numpy=True,
            normalize_embeddings=True,
        ).astype("float32")

        # Usa producto interno sobre vectores normalizados (equivalente a similitud del coseno)
        dimension = vectores.shape[1]
        indice = faiss.IndexFlatIP(dimension)
        indice.add(vectores)

        self.chunks = chunks_nuevos
        self.index = indice
        return len(self.chunks)

    def clasificar_intencion(self, texto):
        """Predice la categoría de la consulta y evalúa el umbral de seguridad clínica."""
        clases = list(self.clasificador.classes_)
        probabilidades = self.clasificador.predict_proba([texto])[0]

        idx_max = int(np.argmax(probabilidades))
        intencion = clases[idx_max]
        confianza = float(probabilidades[idx_max])

        prob_clinica = 0.0
        if CLASE_CLINICA in clases:
            prob_clinica = float(probabilidades[clases.index(CLASE_CLINICA)])

        es_bloqueo_clinico = (
            intencion == CLASE_CLINICA or prob_clinica >= UMBRAL_SEGURIDAD_CLINICA
        )

        if es_bloqueo_clinico:
            return CLASE_CLINICA, max(confianza, prob_clinica), True

        return intencion, confianza, False

    def recuperar_contexto(self, texto, top_k=3):
        """Busca en FAISS los fragmentos más cercanos semánticamente a la consulta."""
        vector_consulta = self.embedder.encode(
            [texto],
            convert_to_numpy=True,
            normalize_embeddings=True,
        ).astype("float32")

        puntajes, indices = self.index.search(vector_consulta, top_k)

        resultados = []
        for score, idx in zip(puntajes[0], indices[0]):
            if idx == -1:
                continue
            resultados.append({
                "archivo": self.chunks[idx]["archivo"],
                "texto": self.chunks[idx]["texto"],
                "similitud": float(score),
            })
        return resultados

    def generar_respuesta_gemini(self, consulta, fragmentos):
        """Intenta generar la respuesta con el modelo principal y recorre respaldos ante fallos."""
        if not self.gemini_client:
            raise RuntimeError("GEMINI_API_KEY no está configurada en backend/.env")

        contexto = "\n\n---\n\n".join(
            f"[Fuente: {f['archivo']}]\n{f['texto']}" for f in fragmentos
        )
        prompt_usuario = (
            f"Contexto oficial del CESFAM:\n{contexto}\n\n"
            f"Consulta del usuario: {consulta}\n\n"
            "Redacta una respuesta clara, breve y amable basada solo en el contexto."
        )

        # Arma lista ordenada sin duplicados: modelo principal + respaldos
        candidatos = [settings.GEMINI_MODEL] + [
            m for m in settings.GEMINI_FALLBACK_MODELS if m != settings.GEMINI_MODEL
        ]

        ultimo_error = None
        for nombre_modelo in candidatos:
            try:
                respuesta = self.gemini_client.models.generate_content(
                    model=nombre_modelo,
                    contents=prompt_usuario,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_PROMPT,
                        temperature=0.2,
                    ),
                )
                texto = (respuesta.text or "").strip()
                if texto:
                    return texto, nombre_modelo
            except Exception as exc:
                ultimo_error = exc
                continue

        # Respaldo local extractivo si todos los modelos remotos fallan o no hay internet
        extracto_principal = fragmentos[0]["texto"] if fragmentos else MENSAJE_SIN_COBERTURA
        respuesta_respaldo = (
            "En este momento el servicio de redacción está saturado, pero según el documento oficial "
            f"del CESFAM:\n\n{extracto_principal}"
        )
        return respuesta_respaldo, f"fallback_local ({type(ultimo_error).__name__})"

    def transcribir_audio_gemini(self, audio_bytes, mime_type="audio/webm"):
        """Transcribe audio efímero en memoria usando Gemini multimodal sin guardar archivos."""
        self.inicializar()
        if not self.gemini_client:
            raise RuntimeError("GEMINI_API_KEY no está configurada en backend/.env")

        mime_limpio = (mime_type or "audio/webm").split(";")[0].strip()
        candidatos = [settings.GEMINI_MODEL] + [
            m for m in settings.GEMINI_FALLBACK_MODELS if m != settings.GEMINI_MODEL
        ]

        ultimo_error = None
        for nombre_modelo in candidatos:
            try:
                respuesta = self.gemini_client.models.generate_content(
                    model=nombre_modelo,
                    contents=[
                        "Transcribe exactamente lo que dice la persona en español de Chile. "
                        "Devuelve únicamente el texto transcrito, sin comillas ni explicaciones. "
                        "Si no se escucha voz clara, devuelve vacío.",
                        types.Part.from_bytes(data=audio_bytes, mime_type=mime_limpio),
                    ],
                    config=types.GenerateContentConfig(temperature=0.0),
                )
                return (respuesta.text or "").strip()
            except Exception as exc:
                ultimo_error = exc
                continue

        raise RuntimeError(f"No se pudo transcribir el audio: {ultimo_error}")

    def sintetizar_voz_base64(self, texto):
        """Genera audio MP3 en base64 con voz neuronal femenina chilena (es-CL-CatalinaNeural)."""
        if not texto:
            return None

        async def _generar_mp3():
            communicate = edge_tts.Communicate(texto, VOZ_TTS_SARA, rate="-5%")
            buffer = bytearray()
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    buffer.extend(chunk["data"])
            return bytes(buffer)

        try:
            audio_bytes = asyncio.run(_generar_mp3())
            if not audio_bytes:
                return None
            return base64.b64encode(audio_bytes).decode("utf-8")
        except Exception:
            return None
    
    def procesar_consulta(self, texto):
        """Ejecuta el flujo completo: clasificación, bloqueo clínico, RAG y generación."""
        self.inicializar()
        inicio = time.perf_counter()

        intencion, confianza, bloqueada = self.clasificar_intencion(texto)
        version = self.metadata_modelo.get("version", "1.1.0")

        # Detiene el flujo inmediatamente si el clasificador detecta riesgo clínico
        if bloqueada:
            latencia = round(time.perf_counter() - inicio, 3)
            return {
                "intencion": intencion,
                "confianza": round(confianza, 4),
                "bloqueada_por_seguridad": True,
                "sin_cobertura": False,
                "respuesta": MENSAJE_BLOQUEO_CLINICO,
                "documentos_fuente": [],
                "similitud_maxima": None,
                "latencia_segundos": latencia,
                "modelo_version": version,
                "llm_usado": "ninguno (bloqueo_clinico)",
            }

        fragmentos = self.recuperar_contexto(texto, top_k=3)
        similitud_max = fragmentos[0]["similitud"] if fragmentos else 0.0

        # Evita alucinaciones si la consulta no guarda relación con los documentos del CESFAM
        if similitud_max < UMBRAL_SIMILITUD_RAG:
            latencia = round(time.perf_counter() - inicio, 3)
            return {
                "intencion": intencion,
                "confianza": round(confianza, 4),
                "bloqueada_por_seguridad": False,
                "sin_cobertura": True,
                "respuesta": MENSAJE_SIN_COBERTURA,
                "documentos_fuente": [],
                "similitud_maxima": round(similitud_max, 4),
                "latencia_segundos": latencia,
                "modelo_version": version,
                "llm_usado": "ninguno (sin_cobertura)",
            }

        respuesta_texto, llm_usado = self.generar_respuesta_gemini(texto, fragmentos)
        fuentes = sorted(list({f["archivo"] for f in fragmentos}))
        latencia = round(time.perf_counter() - inicio, 3)

        return {
            "intencion": intencion,
            "confianza": round(confianza, 4),
            "bloqueada_por_seguridad": False,
            "sin_cobertura": False,
            "respuesta": respuesta_texto,
            "documentos_fuente": fuentes,
            "similitud_maxima": round(similitud_max, 4),
            "latencia_segundos": latencia,
            "modelo_version": version,
            "llm_usado": llm_usado,
        }


# Instancia única reutilizable para evitar recargar el modelo en cada petición
sara_service = SaraPipelineService()