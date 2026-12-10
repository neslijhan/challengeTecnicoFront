# Instrucciones para Codex — Frontend Platform Engineering

## 1. Misión y contexto

Actúa como ingeniero Senior Frontend Platform Engineering. Lee primero `CASO_TECNICO.md`, que contiene el enunciado original íntegro y es la fuente de verdad. Implementa una solución funcional, reproducible y sustentable para el caso técnico bancario. La entrega será un único enlace a un repositorio GitHub. Fecha objetivo: jueves 10 de diciembre de 2026. El esfuerzo estimado del caso es de 6 a 8 horas; prioriza los requerimientos obligatorios antes de mejoras.

No te limites a proponer código: inspecciona el workspace, planifica, implementa por fases, ejecuta las pruebas y documenta resultados reales. Respeta archivos existentes, instrucciones AGENTS.md y trabajo del usuario. Si hay un repositorio existente, no lo reinicialices ni sobrescribas cambios. No publiques ni hagas push, no registres paquetes públicos ni uses credenciales sin autorización explícita. No uses servicios bancarios reales, datos personales ni activos propietarios.

## 2. Decisiones técnicas

- Producto: librería HTTP reutilizable, también denominada HTTP SDK en sentido acotado (no es un framework).
- Propiedades: framework-agnostic y headless. Núcleo TypeScript puro sin Angular, React, RxJS ni componentes visuales como dependencia; sin dependencias de runtime innecesarias.
- Arquitectura principal: Ports and Adapters (hexagonal pragmática), combinada con pipeline/middleware para solicitudes HTTP y Observer para estados de carga. No agregar capas de dominio ficticias ni un sistema general de plugins.
- Monorepo: pnpm Workspaces, una sola raíz Git. Turborepo opcional solo si aporta orquestación verificable; no bloquear la entrega por ello.
- Consumidor A: Angular standalone, Signals y arquitectura feature-based.
- Consumidor B: React con Vite, hooks y arquitectura feature-based.
- Transporte: Fetch API detrás de un contrato inyectable.
- Mock REST: servidor local compartido, determinista y con datos ficticios; Node/TypeScript. MSW puede utilizarse en las pruebas de integración.
- Build de librería: tsc para ESM y declaraciones TypeScript, sin bundler al no existir dependencias de runtime; decisión en docs/adr/002-distribution-and-consumers.md.
- Calidad: TypeScript strict, ESLint, Prettier, Vitest, Playwright para flujos prioritarios.
- CI/CD: GitHub Actions; instalación reproducible con lockfile, lint, typecheck, tests, build, prueba del paquete y artifact .tgz.
- Versionamiento: SemVer, CHANGELOG, Changesets si resulta útil, política de compatibilidad y deprecaciones.
- Verifica versiones compatibles, documentación oficial y requisitos de Node/pnpm antes de instalar. Fija versiones reproducibles; no dependas de 'latest' sin control.

## 3. Estructura objetivo

```text
frontend-platform-engineering/
├── apps/
│   ├── accounts-angular/
│   └── transactions-react/
├── packages/
│   └── http-sdk/
│       ├── src/
│       │   ├── core/
│       │   │   ├── client/
│       │   │   ├── contracts/
│       │   │   └── errors/
│       │   ├── ports/
│       │   ├── adapters/
│       │   ├── pipeline/
│       │   ├── loading/
│       │   ├── config/
│       │   └── index.ts
│       ├── tests/
│       ├── package.json
│       └── README.md
├── mocks/
│   └── server/
├── tests/
│   ├── e2e/
│   └── package/
├── docs/
│   ├── architecture.md
│   ├── integration-guide.md
│   ├── testing-strategy.md
│   ├── versioning-strategy.md
│   └── adr/
├── .github/workflows/
├── .changeset/
├── CASO_TECNICO.md
├── README.md
├── CHANGELOG.md
├── package.json
├── pnpm-workspace.yaml
└── pnpm-lock.yaml
```

Adapta nombres según necesidades reales. Mantén dependencias dirigidas hacia contratos internos; la composición de adaptadores concretos pertenece a la fábrica pública. No permitas imports desde apps hacia src interno ni dependencias SDK -> apps. Los consumidores deben depender de @frontend-platform/http-sdk mediante workspace:* y consumir únicamente su API pública compilada.

## 4. Contrato y comportamiento de la librería

Diseña una API pequeña y consistente:
- createHttpClient(config) con baseURL, headers por defecto, timeout y transporte opcional.
- get<T>, post<TResponse, TBody>, put<TResponse, TBody>, delete<T> y, si aporta valor, request<T>.
- opciones por solicitud: query params, headers, signal y timeout; definir precedencia de configuración.
- HttpTransport como puerto inyectable, Fetch como adaptador predeterminado.
- Tipos públicos de request/response/config/error/loading. Documentar que un genérico TypeScript no valida JSON en runtime; soportar un validador opcional si se implementa.
- Manejar respuestas JSON, texto según contrato documentado, 204 y cuerpos vacíos; no forzar JSON en todos los casos.
- Normalizar errores HTTP 4xx/5xx, red, timeout, cancelación, parseo y errores desconocidos. Si el servidor ofrece un código/correlation ID, preservar los campos permitidos. No exponer información sensible en mensajes o logs.
- Distinguir errores técnicos de mensajes visuales: el SDK no abre modales, no navega ni renderiza.
- Gestionar loading por instancia con contador o registro de identificadores activos, snapshot de estado y subscribe/unsubscribe. Garantizar limpieza en finally en éxito, error, cancelación y timeout. Probar concurrencia e independencia de instancias.
- Pipeline de middleware/interceptores con orden explícito y comportamiento documentado ante errores. Evitar complejidad innecesaria.

Ejemplo de API orientativo (ajustar al contrato definitivo):

```ts
import { createHttpClient } from '@frontend-platform/http-sdk';

const client = createHttpClient({
  baseURL: 'http://localhost:3001',
  timeout: 10000,
});

const accounts = await client.get<Account[]>('/accounts');
const movement = await client.post<Movement, CreateMovement>(
  '/movements', { accountId: 'a1', amount: 150, type: 'DEPOSIT' }
);
```

Mejoras después del mínimo: política de retry opt-in, limitada y solo para operaciones cuya seguridad/idempotencia esté garantizada; no reintentar POST/PATCH financieros automáticamente. Respetar cancelación y Retry-After cuando corresponda. Hooks opcionales de instrumentación que no recolecten datos sensibles, sin montar una plataforma externa. No inventar funcionalidades bancarias.

## 5. Consumidores independientes y mocks

| Método | Ruta | Comportamiento |
|---|---|---|
| GET | /accounts | Listar cuentas |
| GET | /accounts/:id | Consultar detalle |
| GET | /movements | Listar movimientos |
| GET | /movements/:id | Consultar detalle |
| POST | /movements | Registrar movimiento simulado |

PUT/DELETE deben existir y probarse en la librería aunque no haya pantallas para esas operaciones.

- A — Cuentas: listado, detalle, loading, error, vacío y reintento manual cuando corresponda.
- B — Movimientos: listado, detalle, formulario de registro, validación, confirmación, loading y error. Evitar doble envío accidental. Actualizar listado tras registro exitoso.
- Ambos consumen la misma librería como dependencia independiente, sin duplicar manejo técnico HTTP. Angular adapta subscribe a Signals y React a estado/hooks; limpiar suscripciones al desmontar.
- UI original, sobria, responsive, accesible y clara. Priorizar la demostración de comportamientos técnicos antes que diseño visual.
- El mock expone errores y latencias controlados para demostrar escenarios positivos y negativos; utilizar fixtures ficticios, CORS restringido al entorno de desarrollo y puertos configurables. El registro puede persistir en memoria y reiniciarse con el servidor; documentarlo.

## 6. Estrategia de pruebas y aceptación

Unitarias:
- Métodos HTTP, serialización y configuración de headers/URL/query.
- Normalización de errores y respuesta 204.
- Loading concurrente, limpieza y unsubscribe.
- Interceptores, timeout y cancelación, si se implementan.

Integración:
- SDK contra mock REST (éxito y errores deterministas).
- Registro de movimiento y consulta posterior.
- Consumo del paquete real compilado, incluyendo tipos.

E2E prioritarias:
- Cuentas: lista -> detalle, loading y recuperación de error.
- Movimientos: lista -> detalle -> registro -> actualización, error de registro.

Empaquetado:
- package.json propio, exports públicos, tipos y files limitados a contenido distribuible.
- Instalar el .tgz en un proyecto temporal fuera del monorepo y verificar importación y typecheck. No publicar en npm.
- Documentar comandos y evidencias. Meta orientativa de cobertura del núcleo: 85% si es razonable; no sustituye la calidad de escenarios y no es requisito oficial.

## 7. Automatización y Developer Experience

Proporciona scripts de raíz coherentes y ejecutables:
- pnpm install (CI con --frozen-lockfile)
- pnpm dev (mock y ambas aplicaciones, incluyendo build previo o watch de SDK)
- pnpm lint
- pnpm typecheck
- pnpm test
- pnpm build
- pnpm test:e2e
- pnpm pack:sdk

Ajusta los scripts a los nombres reales. Evita que el evaluador tenga que ejecutar manualmente pasos no documentados. Define puertos y requisitos de Node/pnpm; incluye configuración de ejemplo sin secretos. GitHub Actions debe ejecutar verificaciones, generar artifact y fallar si una comprobación falla. Pipeline de release opcional, condicionado a tags/versiones y sin publicar externamente por defecto. Documentar descarga del artifact o release y mecanismo de instalación local.

## 8. Documentación y sustentación

README raíz en español, nombres de código en inglés:
1. Problema y objetivo.
2. Requisitos y quick start reproducible.
3. Diagrama Mermaid de arquitectura y dependencias.
4. Explicación de SDK, framework-agnostic, headless, hexagonal y pipeline.
5. Ejemplos de integración Angular, React y TypeScript puro.
6. API pública, contratos de errores/loading y límites del tipado.
7. Tests, CI/CD, empaquetado, versionamiento.
8. Trade-offs, limitaciones, evolución y matriz de trazabilidad contra CASO_TECNICO.md.
9. Uso de IA de forma transparente y revisión humana pendiente cuando corresponda.

ADRs breves: organización monorepo, agnosticismo/arquitectura, Fetch vs alternativas, manejo de errores y concurrencia, estrategia de distribución/versionamiento. Explicar consecuencias y alternativas descartadas; no inventar resultados o decisiones implementadas. Preparar una guía de sustentación de 30–45 minutos con demo, decisiones, preguntas difíciles y próximos pasos. Diferenciar requisitos del caso de mejoras opcionales.

## 9. Orden de ejecución

1. Inspecciona los archivos, Git, Node y herramientas disponibles. Resume plan y riesgos.
2. Crea workspace y SDK, contratos, transporte, errores y loading. Ejecuta pruebas.
3. Compila y verifica exports del paquete.
4. Implementa mocks y consumidores; prueba flujos reales.
5. Completa CI, empaquetado y smoke test fuera del monorepo.
6. Agrega mejoras solo tras cumplir el mínimo.
7. Completa documentación y revisa trazabilidad requisito -> implementación -> prueba.
8. Ejecuta los comandos de validación en un entorno limpio o equivalente. Corrige los fallos dentro del alcance.
9. Entrega resumen con estructura, comandos ejecutados y sus resultados reales, rutas de evidencias, limitaciones y pendientes. No afirmes que CI remoto pasó si solo ejecutaste pruebas locales.

Trabaja incrementalmente. Si una decisión afecta sustancialmente alcance o requiere acciones externas irreversibles, consulta primero. No cruces de forma silenciosa a otro repositorio. Conserva el enunciado original sin modificaciones.


## 10. Contrato consolidado de la primera implementación

Estas decisiones concretan el diseño orientativo anterior. La estructura efectiva y sus motivos se describen en `docs/architecture.md`.

- Puertos, configuración, loading y pipeline pertenecen al núcleo; Fetch queda fuera y la fábrica compone ambos.
- Respuesta pública `{ data: T | undefined, status, headers }`; cuerpos vacíos no inventan un valor T.
- Transporte propio con cuerpo de texto consumido y AbortSignal, sin tipos Request/Response de Fetch.
- Decodificador opcional por solicitud; modelos bancarios y validadores en cada consumidor.
- Middleware de ida en orden declarado, retorno inverso y next como máximo una vez. Retry queda fuera.
- Actividad concurrente por cliente; estado visual y cancelación por operación en cada app.
- Liberación de recursos en finally; observadores no pueden romper solicitudes.
- Compilación con tsc, distribución ESM, exports raíz y comprobación del tarball fuera del workspace.
- Validación mediante pnpm lint/typecheck/test/test:e2e/test:package y GitHub Actions.
- Referencia BanBif adaptada solo en criterios de estado/cancelación/fronteras, sin dependencias propietarias.
