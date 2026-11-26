from rest_framework import serializers
from .models import ConsultaLog


class ConsultaInputSerializer(serializers.Serializer):
    """Valida la entrada de una consulta enviada desde voz o texto."""

    texto = serializers.CharField(min_length=2, max_length=1000, trim_whitespace=True)
    canal = serializers.ChoiceField(choices=["voz", "texto"], default="voz")


class FeedbackInputSerializer(serializers.Serializer):
    """Valida la calificación de utilidad marcada por el usuario."""

    utilidad_usuario = serializers.BooleanField()


class ConsultaLogSerializer(serializers.ModelSerializer):
    """Serializa el registro de consulta con las fuentes en formato de lista."""

    documentos_fuente_lista = serializers.SerializerMethodField()

    class Meta:
        model = ConsultaLog
        fields = [
            "id",
            "texto_consulta",
            "canal",
            "intencion_predicha",
            "confianza_intencion",
            "bloqueada_por_seguridad",
            "sin_cobertura",
            "respuesta_generada",
            "documentos_fuente",
            "documentos_fuente_lista",
            "similitud_maxima",
            "latencia_segundos",
            "utilidad_usuario",
            "modelo_version",
            "llm_usado",
            "creado_en",
        ]

    def get_documentos_fuente_lista(self, obj):
        if not obj.documentos_fuente:
            return []
        return [d.strip() for d in obj.documentos_fuente.split(",") if d.strip()]