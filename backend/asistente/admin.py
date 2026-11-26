from django.contrib import admin
from .models import ConsultaLog


@admin.register(ConsultaLog)
class ConsultaLogAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "intencion_predicha",
        "confianza_intencion",
        "bloqueada_por_seguridad",
        "latencia_segundos",
        "llm_usado",
        "creado_en",
    )
    list_filter = ("intencion_predicha", "bloqueada_por_seguridad", "canal")
    search_fields = ("texto_consulta", "respuesta_generada")