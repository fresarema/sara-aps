const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

/**
 * Envía una consulta de voz o texto al pipeline IA del backend.
 */
export async function enviarConsulta(texto, canal = "voz") {
  const response = await fetch(`${API_BASE_URL}/consultar/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto, canal }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.detail || "No se pudo procesar la consulta.");
  }
  return data;
}

/**
 * Envía una grabación de audio efímera al backend para transcripción y consulta.
 */
export async function enviarAudioConsulta(audioBlob) {
  const formData = new FormData();
  const extension = audioBlob.type.includes("mp4") ? "mp4" : "webm";
  formData.append("audio", audioBlob, `consulta.${extension}`);

  const response = await fetch(`${API_BASE_URL}/consultar-audio/`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.detail || "No se pudo procesar el audio.");
  }
  return data;
}

/**
 * Registra la valoración de utilidad de una respuesta persistida.
 */
export async function enviarFeedback(consultaId, utilidadUsuario) {
  const response = await fetch(`${API_BASE_URL}/consultas/${consultaId}/feedback/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ utilidad_usuario: utilidadUsuario }),
  });

  if (!response.ok) {
    throw new Error("No se pudo guardar la valoración.");
  }
  return response.json();
}

/**
 * Obtiene métricas agregadas, metadata del modelo ML y consultas recientes.
 */
export async function obtenerHistorial() {
  const response = await fetch(`${API_BASE_URL}/historial/`);
  if (!response.ok) {
    throw new Error("No se pudo cargar el historial de consultas.");
  }
  return response.json();
}

/**
 * Lista los documentos oficiales cargados para el motor RAG.
 */
export async function obtenerDocumentos() {
  const response = await fetch(`${API_BASE_URL}/documentos/`);
  if (!response.ok) {
    throw new Error("No se pudieron cargar los documentos del CESFAM.");
  }
  return response.json();
}

/**
 * Solicita la re-indexación del índice vectorial FAISS en caliente.
 */
export async function reconstruirIndice() {
  const response = await fetch(`${API_BASE_URL}/documentos/reconstruir/`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error("No se pudo reconstruir el índice FAISS.");
  }
  return response.json();
}