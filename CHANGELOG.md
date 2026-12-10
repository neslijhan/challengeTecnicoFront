# Changelog

## Unreleased

- Se retiran los scripts opcionales de comprobación arquitectónica y E2E aislado; se conservan ESLint y el comando normal de Playwright.

- Se conserva el `this` original de los decodificadores al capturar opciones de una solicitud, tanto en promesas como en RxJS. Incluye métodos heredados y decodificadores asíncronos.

Revisión de loading de la propuesta inicial: suscripciones independientes por registro, referencia estable al cerrar en cero y entrega ordenada de transiciones reentrantes con cierre terminal seguro. Se conservan firmas públicas y no se agregan dependencias.

## 0.1.0

- Primera implementación del SDK HTTP agnóstico con transporte Fetch sustituible.
- GET, POST, PUT y DELETE, configuración, respuestas tipadas y decodificadores opcionales.
- Errores normalizados, timeout, cancelación, middleware y loading concurrente.
- Consumidores Angular y React, mock REST, pruebas y pipeline de empaquetado.

Revisión de la primera implementación:

- Templates Angular separados en archivos HTML externos.
- Se preservan respuestas de texto formadas únicamente por espacios.
- Se evita ejecutar el decodificador ante respuestas tardías después de cancelar o agotar el timeout.

- Catálogo público e inmutable de errores con `sdkCode` separado del código del backend.
- Firma de HttpError basada en códigos; firma anterior conservada con deprecación.
- Validación estricta de timeout, headers y permanencia en el prefijo del endpoint.

La validación ahora rechaza timeouts fraccionarios/fuera de rango, headers inválidos y rutas que salen del prefijo. Cambios de la versión inicial aún no publicada.

- Ciclo de vida por cliente con dispose, cancelación de operaciones y liberación de observadores.
- Contrato versionado HttpErrorData, serialización segura y reconocimiento entre copias del SDK.
- Pruebas de dos copias del paquete instalado y coexistencia ESM en Chromium.

- Entrada pública /rxjs opcional con createObservableHttpClient: Observables fríos y cancelación por desuscripción.
- Cuentas Angular consume Observables y mantiene estado local con switchMap/catchError; React conserva promesas.
- Pruebas de peer opcional, límites públicos y cancelación real del paquete instalado.

- Validadores internos de headers y metadata compartidos por las fronteras HTTP/JSON.
- Rechazo de saltos de línea finales en nombres de headers, códigos e identificadores.

Versión experimental; sin publicación externa.

- Aborto de transporte pendiente cuando un middleware falla tras iniciar next, conservando el error original y observando rechazos del trabajo reenviado.
- Catálogo interno tipado de validadores de metadata, sin duplicación de campos permitidos.
- Identificadores externos con minúsculas, puntos y dos puntos, conservando límites y rechazo de espacios/controles. Política de la propuesta inicial aún no publicada; receptores anteriores pueden rechazar los formatos ampliados.
- Umbrales globales obligatorios de cobertura SDK: 95% statements, 90% branches, 95% functions y 95% lines.

- Entradas opcionales /angular y /react con providers, APIs nombradas y cierre por ámbito, reutilizando la fábrica y el adaptador RxJS.
- Ambas demos consumen dos bases ficticias locales; no se incorporan rutas bancarias reales.
- Pruebas de DestroyRef, StrictMode, reemplazo de configuración, peers opcionales y ejecución E2E aislada.

- Cierre durante preparación síncrona cancela la operación antes del pipeline; la señal propia del SDK se conserva a través de middleware para asegurar timeout, cancelación externa y dispose. Se mantienen las firmas públicas y códigos existentes de la propuesta inicial.

Endurecimiento de las fronteras de la propuesta inicial 0.1.0:

- Rechazo de query/fragmento vacíos en baseURL; preservación de caracteres de ruta codificados.
- Validación del estado HTTP del transporte antes de clasificar/decodificar, reutilizando el validador existente y SDK_RESPONSE_INVALID.
- Contexto de pipeline por operación, cierre de continuaciones y detección de transporte pendiente al finalizar la cadena.
- Códigos SDK_MIDDLEWARE_CLOSED y SDK_MIDDLEWARE_INCOMPLETE; se conserva SDK_MIDDLEWARE_NEXT_REUSED para llamadas duplicadas.
- Regresiones de URL, transporte, continuación tardía y concurrencia; integración Fetch real para timeout durante descarga y redirecciones rechazadas.

Las firmas y exports públicos se conservan. Los códigos nuevos amplían el catálogo de la versión inicial aún no publicada; el envelope sigue en v1 y los receptores anteriores deben aplicar fallback para códigos desconocidos. No se añadieron dependencias, retry, caché implícita ni cambios en los consumidores.
