# Changelog

[Español](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/CHANGELOG.es.md) · [English](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/CHANGELOG.md)

## 0.1.2

- Se publica el tarball validado con la ruta local explícita `./artifacts/`, evitando que npm lo interprete como una referencia Git.
- Se incluyen la corrección del receptor de decoders y la documentación bilingüe preparadas para 0.1.1.
- Se conserva el tag fallido v0.1.1; esa versión no llegó a publicarse en npm.

## 0.1.1 — Sin publicación

- Se conserva el `this` original de los decoders al capturar opciones en promesas y RxJS, incluidos métodos heredados y asíncronos.
- Se añaden regresiones de identidad del receptor, campos privados y suscripciones repetidas.
- El README de npm se centra en instalación, primeros pasos e integraciones; la referencia detallada permanece en GitHub.
- Se incorporan diagramas, ejemplos, evidencia de calidad asociada a revisiones y guía de mantenimiento.
- Se incluyen README y changelog en inglés y español, con enlaces a las guías públicas bilingües.
- Se añaden keywords, enlace a documentación y seguimiento de incidencias.

Las firmas públicas y la versión del envelope de errores se mantienen. La disponibilidad en el registro se comprueba por separado del changelog.

## 0.1.0

Primera publicación pública de `@neslijhan/http-sdk`.

- GET, POST, PUT y DELETE con respuestas tipadas, configuración de endpoints/headers y decoders opcionales.
- Catálogo central de errores, timeout, cancelación, middleware y loading concurrente por cliente.
- Fetch sustituible, salida ESM y declaraciones TypeScript.
- Integraciones opcionales RxJS, Angular y React con cierre de clientes por ámbito.
- Pruebas HTTP, de ciclo de vida, integraciones y consumo externo del paquete.
