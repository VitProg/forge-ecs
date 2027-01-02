# Historial de cambios

## 0.1.0 — 2027-01-02

- Se incorpora un controlador de destrucción staged independiente del backend con validación exacta de GID/revision y colas de trabajo acotadas.
- Agrupa cutters por objetivo, prepara datos inmutables de fragmentos carved/split/destroyed y cambia registros solo tras el ACK de aplicación del host.
- El contrato GeometryBackend expone triangulación, piezas convexas y centro de masa source-local.
