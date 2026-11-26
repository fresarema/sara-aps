from django.db import models


class ConsultaLog(models.Model):
    """Registra cada interacción con SARA para trazabilidad y MLOps."""

    CANAL_CHOICES = [
        ("voz", "Voz"),
        ("texto", "Texto"),
    ]

    texto_consulta = models.TextField()
    canal = models.CharField(max_length=10, choices=CANAL_CHOICES, default="voz")
    intencion_predicha = models.CharField(max_length=60)
    confianza_intencion = models.FloatField()
    bloqueada_por_seguridad = models.BooleanField(default=False)
    sin_cobertura = models.BooleanField(default=False)
    respuesta_generada = models.TextField()
    documentos_fuente = models.CharField(max_length=255, blank=True, default="")
    similitud_maxima = models.FloatField(null=True, blank=True)
    latencia_segundos = models.FloatField()
    utilidad_usuario = models.BooleanField(null=True, blank=True)
    modelo_version = models.CharField(max_length=50, default="1.1.0")
    llm_usado = models.CharField(max_length=80, blank=True, default="")
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-creado_en"]
        verbose_name = "Registro de Consulta"
        verbose_name_plural = "Registros de Consultas"

    def __str__(self):
        return f"[{self.intencion_predicha}] {self.texto_consulta[:50]}"