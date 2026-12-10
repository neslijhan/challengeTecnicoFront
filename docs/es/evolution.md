# Estrategia de evolución del SDK

[Español](evolution.md) · [English](../evolution.md)

La evolución propuesta amplía capacidades transversales de consumo HTTP manteniendo el núcleo agnóstico y la adopción independiente por aplicación. Las siguientes mejoras son propuestas futuras, no funcionalidades implementadas en la versión actual.

## Punto de partida

El SDK ya ofrece GET, POST, PUT y DELETE, configuración por cliente y solicitud, errores normalizados, timeout, cancelación, loading concurrente y decoders síncronos o asíncronos. Dispone de middleware, transporte sustituible e integraciones opcionales Angular, React y RxJS.

Estos puntos de extensión permiten incorporar capacidades sin introducir modelos bancarios ni dependencias de frameworks en el núcleo. Una capacidad ya resoluble mediante middleware o un decoder del consumidor no requiere modificar automáticamente el SDK.

## Capacidades futuras y prioridad

El orden propuesto prioriza diagnóstico y consistencia de integración antes de añadir automatismos que puedan repetir operaciones o compartir datos sensibles. La prioridad final dependería de necesidades verificadas con los equipos consumidores.

| Prioridad | Capacidad                              | Problema que resuelve                                                                                                                     | Propuesta técnica                                                                                                                                                                   | Criterio de aceptación                                                                                                                                                           |
| --------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1         | Observabilidad opcional                | Dificultad para distinguir fallos de red, timeout, contrato y backend entre aplicaciones.                                                 | Contrato de instrumentación con adaptador opcional a OpenTelemetry; duración, resultado y correlación por operación.                                                                | Registrar éxito, error y cancelación sin payloads, tokens ni URLs con datos sensibles; sin dependencia de telemetría en la raíz.                                                 |
| 1         | Contexto tipado de operación           | Las aplicaciones necesitan comunicar intención a políticas transversales sin usar headers como contenedor de toda la información interna. | Metadata opcional, por ejemplo `operationId` y `criticalOperation`, accesible al middleware. Una clave de idempotencia podría propagarse según un contrato acordado con el backend. | Conservar el contexto por operación y el aislamiento entre clientes; las llamadas existentes siguen siendo válidas.                                                              |
| 2         | Resiliencia configurable               | Errores transitorios en consultas y tratamiento inconsistente de reintentos.                                                              | Retry optativo con límite de intentos, backoff con jitter, respeto a `Retry-After` y al presupuesto total de timeout/cancelación.                                                   | Comprobar número de intentos, cancelación durante la espera y ausencia de reintentos por defecto. Repetir escrituras exige idempotencia acordada con el servidor.                |
| 2         | Adaptadores de validación de contratos | Repetición de decoders entre equipos y divergencia respecto a sus contratos de API.                                                       | Adaptadores opcionales de esquemas que reutilicen `decode`; generación de tipos y validadores a partir de contratos acordados cuando corresponda.                                   | El núcleo conserva `unknown` en la frontera; se prueban datos incompatibles, respuestas vacías y validación asíncrona. Generar interfaces TypeScript por sí solo no valida JSON. |
| 3         | Matriz de compatibilidad ampliada      | Los rangos peer declarados no cubren todas las combinaciones mediante pruebas ejecutadas.                                                 | CI con versiones seleccionadas de frameworks y navegadores adicionales; validación de Vue con promesas y de otros runtimes según demanda.                                           | Publicar combinaciones verificadas y pruebas de instalación, cancelación y cierre en cada plataforma soportada.                                                                  |

## Límites de responsabilidad

El contexto de una operación expresa intención; una marca de operación crítica o un rol enviado por frontend no concede permisos. Autenticación, autorización, verificación adicional e idempotencia deben coordinarse con el host y el backend. El SDK aporta contratos y extensiones, no una autoridad de seguridad.

El cifrado de datos de negocio requeriría acuerdos sobre claves, formatos, intercambio y tratamiento de respuestas con el backend y seguridad. No se propone cifrar URLs desde el SDK como mecanismo autónomo de protección.

La caché de respuestas requeriría políticas explícitas de vigencia, identidad de sesión, invalidación y exclusión de operaciones sensibles. No se incorporaría como comportamiento global implícito.

## Adopción sin romper consumidores

1. Mantener las firmas actuales y añadir capacidades optativas con defaults que conserven el comportamiento existente.
2. Introducir integraciones y dependencias especializadas en entradas opcionales. Los modelos y endpoints siguen en cada consumidor.
3. Validar cambios con pruebas de contrato del SDK, regresiones y un consumidor externo que instale el paquete real.
4. En `0.x`, separar correcciones compatibles en patch y cambios incompatibles en una nueva minor con migración. Tras `1.0.0`, utilizar major para rupturas.
5. Mantener independiente la versión del envelope de errores; los receptores conservan fallback ante códigos o versiones desconocidos.
6. Adoptar primero en un consumidor piloto y permitir que cada aplicación actualice su dependencia de forma explícita.

El pipeline actual comprueba tipos, comportamiento, cobertura, instalación y coincidencia entre tag y versión. Detectar cambios semánticos incompatibles sigue requiriendo revisión del contrato; una comparación automatizada de declaraciones públicas sería una mejora adicional del proceso.

## Cómo evaluar el resultado

La adopción se evaluaría con tiempo de integración, esfuerzo de actualización por consumidor, incidencias tras actualizar y tiempo de diagnóstico. Los umbrales se acordarían a partir de una línea base real. Las pruebas actuales demuestran contratos y reutilización; todavía no cuantifican resultados de operación en un banco.

[Arquitectura y decisiones](architecture.md) · [Referencia del SDK](sdk-reference.md) · [Pruebas y compatibilidad](testing-strategy.md).
