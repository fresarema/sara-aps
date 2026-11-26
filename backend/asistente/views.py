import json
from pathlib import Path

from django.conf import settings
from django.db.models import Avg, Count
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ConsultaLog
from .serializers import (
    ConsultaInputSerializer,
    ConsultaLogSerializer,
    FeedbackInputSerializer,
)
from .services.ia_pipeline import sara_service


class ConsultarView(APIView):
    """Ejecuta el pipeline IA de SARA y persiste el resultado anonimizado en SQLite."""

    def post(self, request):
        serializer = ConsultaInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        texto = serializer.validated_data["texto"]
        canal = serializer.validated_data["canal"]

        try:
            resultado = sara_service.procesar_consulta(texto)
        except Exception as exc:
            return Response(
                {"error": f"Error al procesar la consulta: {exc}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        registro = ConsultaLog.objects.create(
            texto_consulta=texto,
            canal=canal,
            intencion_predicha=resultado["intencion"],
            confianza_intencion=resultado["confianza"],
            bloqueada_por_seguridad=resultado["bloqueada_por_seguridad"],
            sin_cobertura=resultado["sin_cobertura"],
            respuesta_generada=resultado["respuesta"],
            documentos_fuente=", ".join(resultado["documentos_fuente"]),
            similitud_maxima=resultado["similitud_maxima"],
            latencia_segundos=resultado["latencia_segundos"],
            modelo_version=resultado["modelo_version"],
            llm_usado=resultado.get("llm_usado", ""),
        )

        return Response(
            ConsultaLogSerializer(registro).data,
            status=status.HTTP_201_CREATED,
        )


class FeedbackView(APIView):
    """Registra la valoración de utilidad de una respuesta para monitoreo MLOps."""

    def patch(self, request, pk):
        registro = get_object_or_404(ConsultaLog, pk=pk)
        serializer = FeedbackInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        registro.utilidad_usuario = serializer.validated_data["utilidad_usuario"]
        registro.save(update_fields=["utilidad_usuario"])

        return Response(ConsultaLogSerializer(registro).data, status=status.HTTP_200_OK)


class HistorialMetricasView(APIView):
    """Entrega métricas agregadas del sistema, metadata del modelo y consultas recientes."""

    def get(self, request):
        qs = ConsultaLog.objects.all()
        total = qs.count()
        latencia_prom = qs.aggregate(prom=Avg("latencia_segundos"))["prom"] or 0.0
        bloqueadas = qs.filter(bloqueada_por_seguridad=True).count()
        sin_cobertura = qs.filter(sin_cobertura=True).count()

        evaluadas = qs.filter(utilidad_usuario__isnull=False)
        total_eval = evaluadas.count()
        utiles = evaluadas.filter(utilidad_usuario=True).count()
        tasa_utilidad = round((utiles / total_eval) * 100, 1) if total_eval > 0 else None

        por_intencion = list(
            qs.values("intencion_predicha")
            .annotate(total=Count("id"))
            .order_by("-total")
        )

        metadata = {}
        ruta_meta = Path(settings.ML_MODELS_DIR) / "metadata_modelo.json"
        if ruta_meta.exists():
            with open(ruta_meta, "r", encoding="utf-8") as f:
                metadata = json.load(f)

        recientes = ConsultaLogSerializer(qs[:30], many=True).data

        return Response(
            {
                "resumen": {
                    "total_consultas": total,
                    "latencia_promedio_seg": round(latencia_prom, 3),
                    "bloqueadas_seguridad": bloqueadas,
                    "sin_cobertura": sin_cobertura,
                    "total_evaluadas": total_eval,
                    "tasa_utilidad_pct": tasa_utilidad,
                },
                "por_intencion": por_intencion,
                "modelo_metadata": metadata,
                "consultas": recientes,
            },
            status=status.HTTP_200_OK,
        )


class DocumentosView(APIView):
    """Lista los documentos oficiales cargados en la base de conocimiento del CESFAM."""

    def get(self, request):
        docs_dir = Path(settings.DOCS_CESFAM_DIR)
        documentos = []

        for archivo in sorted(docs_dir.glob("*.txt")):
            contenido = archivo.read_text(encoding="utf-8").strip()
            primera_linea = contenido.splitlines()[0] if contenido else archivo.name
            bloques = [b for b in contenido.split("\n\n") if b.strip()]
            fragmentos = max(1, len(bloques) - 1) if len(bloques) > 1 else len(bloques)

            documentos.append(
                {
                    "archivo": archivo.name,
                    "titulo": primera_linea.replace("DOCUMENTO OFICIAL:", "").strip(),
                    "fragmentos": fragmentos,
                    "caracteres": len(contenido),
                }
            )

        return Response(
            {
                "total_documentos": len(documentos),
                "documentos": documentos,
            },
            status=status.HTTP_200_OK,
        )


class ReconstruirIndiceView(APIView):
    """Re-indexa los documentos del CESFAM en FAISS sin reiniciar el servidor."""

    def post(self, request):
        sara_service.inicializar()
        total_chunks = sara_service.reconstruir_indice()
        return Response(
            {
                "mensaje": "Índice vectorial FAISS reconstruido correctamente.",
                "total_fragmentos": total_chunks,
            },
            status=status.HTTP_200_OK,
        )