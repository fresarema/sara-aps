from django.urls import path
from .views import (
    ConsultarView,
    DocumentosView,
    FeedbackView,
    HistorialMetricasView,
    ReconstruirIndiceView,
)

urlpatterns = [
    path("consultar/", ConsultarView.as_view(), name="api-consultar"),
    path("consultas/<int:pk>/feedback/", FeedbackView.as_view(), name="api-feedback"),
    path("historial/", HistorialMetricasView.as_view(), name="api-historial"),
    path("documentos/", DocumentosView.as_view(), name="api-documentos"),
    path("documentos/reconstruir/", ReconstruirIndiceView.as_view(), name="api-reconstruir"),
]