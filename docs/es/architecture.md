# Arquitectura y decisiones de diseño

[Español](architecture.md) · [English](../architecture.md)

El SDK estandariza una capacidad técnica: las solicitudes HTTP. Los modelos de cuentas, reglas de negocio, políticas de autenticación y estado de UI pertenecen a la aplicación consumidora.

El núcleo de promesas es agnóstico de frameworks: Angular, React, Vue y JavaScript sin framework pueden consumirlo si el entorno dispone de las APIs necesarias. Vue no necesita un adaptador específico para utilizar promesas. Las entradas Angular, React y RxJS añaden sus respectivos peers opcionales. Esto no implica una matriz verificada de todas las versiones, entornos SSR o plataformas móviles.

## Composición y fronteras

```mermaid
flowchart LR
  A[Consumidor de promesas] --> API[Entrada principal]
  B[Consumidor Angular] --> NG[Entrada Angular]
  C[Consumidor React] --> RE[Entrada React]
  NG --> REG[Registro de clientes por ámbito]
  RE --> REG
  NG --> RX[Adaptador RxJS]
  REG --> FACTORY[Fábrica de clientes]
  API --> FACTORY
  FACTORY --> CORE[Políticas del núcleo]
  FACTORY --> FETCH[Adaptador Fetch]
  CORE --> PORT[Contrato HttpTransport]
  FETCH -. cumple .-> PORT
  RX -. usa contrato de cliente .-> CORE
```

El diagrama muestra composición y dependencias de código, no el orden de una petición HTTP. El núcleo define el contrato del transporte y no importa Fetch, Angular, React ni RxJS. Las integraciones opcionales dependen de contratos públicos y de la fábrica compartida; no introducen frameworks en la entrada principal.

`HttpTransport` es un tipo de función TypeScript, no un servicio intermedio en ejecución. El núcleo y el adaptador usan ese contrato; la flecha punteada indica que el adaptador lo cumple. La fábrica pasa `config.transport ?? fetchTransport` a `buildHttpClient`. Durante la ejecución, el pipeline llama a esa función inyectada para comunicarse con la API configurada. Fetch puede llamar a servicios reales; el mock es el backend utilizado en esta demo.

| Área          | Responsabilidad                                                                         | Código                                                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| API pública   | Exports y tipos explícitos                                                              | [`src/index.ts`](../../packages/http-sdk/src/index.ts)                                                                                           |
| Composición   | Seleccionar Fetch u otro transporte                                                     | [`create-http-client.ts`](../../packages/http-sdk/src/create-http-client.ts)                                                                     |
| Núcleo        | Validación de URL y headers, errores, middleware, cancelación, decodificación y loading | [`core/`](../../packages/http-sdk/src/core/)                                                                                                     |
| Transporte    | Traducir el contrato del SDK a Fetch y leer el cuerpo de respuesta                      | [`adapters/fetch/`](../../packages/http-sdk/src/adapters/fetch/)                                                                                 |
| Integraciones | Conversión a observables y clientes por ámbito                                          | [`rxjs/`](../../packages/http-sdk/src/rxjs/), [`angular/`](../../packages/http-sdk/src/angular/), [`react/`](../../packages/http-sdk/src/react/) |
| Aplicaciones  | Endpoints, decodificadores, sesión y presentación                                       | [`apps/`](../../apps/)                                                                                                                           |

Solo la raíz, `/rxjs`, `/angular` y `/react` son entradas públicas. El mapa de exports impide importar archivos internos. ESLint comprueba restricciones seleccionadas y la prueba de instalación externa verifica el rechazo de subpaths privados.

## Ciclo de una solicitud

```mermaid
sequenceDiagram
  participant App as Consumidor
  participant Client as Cliente HTTP
  participant Loading as Contador de actividad
  participant Pipeline as Middleware
  participant Transport as Transporte inyectado
  participant Server as API REST
  App->>Client: get/post/put/delete con opciones
  Note over Client: Capturar decoder y opciones, validar solicitud
  Client->>Loading: Iniciar operación
  Client->>Pipeline: Ejecutar con señal propia del SDK
  Pipeline->>Transport: Validar URL y headers finales, reenviar una vez
  Transport->>Server: Petición HTTP
  Server-->>Transport: Estado, headers y cuerpo
  Transport-->>Pipeline: TransportResponse
  Pipeline-->>Client: Respuesta
  Note over Client: Clasificar estado y decodificar datos
  Client->>Loading: Finalizar operación en finally
  Client-->>App: HttpResponse o HttpError
```

Cada operación administra su timeout, listeners de cancelación externa y registro de solicitudes pendientes. `finally` libera recursos tanto en éxito como en fallo. El timeout cubre middleware, transporte, descarga del cuerpo y decodificación asíncrona; no interrumpe JavaScript síncrono. Cancelar no revierte trabajo ya aplicado por el servidor.

Un middleware puede responder sin utilizar el transporte. Reenviar dos veces, continuar después del cierre o devolver una respuesta mientras queda transporte pendiente produce un error definido por el SDK. La [referencia](sdk-reference.md#middleware-y-transporte) detalla estos casos.

## Beneficios y compromisos

| Decisión                                     | Beneficio                                                                | Coste o responsabilidad                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Núcleo de promesas y entradas opcionales     | Cada aplicación adopta la integración que necesita                       | Instalar los peers de la entrada elegida                                              |
| Políticas HTTP propias con Fetch por defecto | Comportamiento consistente entre consumidores                            | No se ejecutan interceptores Angular; utilizar middleware o un transporte alternativo |
| Loading y cancelación por cliente            | Las aplicaciones no comparten estado mutable de solicitudes              | El propietario dispone el cliente; cada componente cancela sus operaciones            |
| Decoder explícito                            | Modelos y reglas permanecen en el consumidor                             | El genérico no valida la respuesta en ejecución                                       |
| Restricción de origen y prefijo              | Evita reenviar solicitudes con credenciales fuera de la base configurada | Crear otro cliente para otra API                                                      |
| Sin retry automático                         | Evita repetir escrituras tras fallos ambiguos                            | Acordar idempotencia y reintentos con el backend                                      |
| ESM y declaraciones TypeScript               | Imports directos y contrato público explícito                            | Tooling compatible con ESM                                                            |
| Copias aisladas y errores versionados        | Intercambio de errores entre copias compatibles y fronteras JSON         | Validar el envelope y aplicar fallback ante códigos o versiones desconocidos          |

Fetch omite cookies y rechaza redirecciones. Una integración basada en cookies requiere un transporte configurado deliberadamente para esa política.

## Consumidores independientes

- **Cuentas:** integración DI de Angular y observables fríos; operaciones locales gestionan reemplazo, errores y cierre.
- **Movimientos:** cliente de promesas mediante InjectionTokens locales; Signals representan el estado visual y el middleware consulta la sesión simulada en cada petición.

Ambas aplicaciones instalan el paquete público de npm y mantienen una versión fija hasta adoptar otra publicación. Las pruebas de la raíz compilan y verifican el SDK local por separado. La integración React tiene pruebas y un fixture externo; las dos aplicaciones entregadas son Angular.

## Propiedad en microfrontends

Crea un cliente por ámbito propietario. `dispose()` es terminal e idempotente: un nuevo montaje crea otro cliente. Los providers administran sus propios clientes; un componente hijo cancela su solicitud en lugar de disponer el cliente compartido.

Las pruebas de copias independientes verifican reconocimiento de errores, cancelación, cierre y remontaje mediante un host ESM mínimo. La configuración específica de Federation queda a cargo de la integración. [Ciclo de vida y protocolo de errores](sdk-reference.md#errores-entre-copias-del-paquete).
