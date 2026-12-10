# Changelog

[Español](CHANGELOG.md) · [English](CHANGELOG.en.md)

## Unreleased

- Ambos consumidores Angular adoptan la versión publicada `@neslijhan/http-sdk@0.1.2`, con dependencia exacta y lockfile actualizado.

## 0.1.2

- Se publica el tarball validado con la ruta local explícita `./artifacts/`, evitando que npm lo interprete como una referencia Git.
- Se incluyen la corrección del receptor de decoders y la documentación bilingüe preparadas para 0.1.1.
- Se conserva el tag fallido v0.1.1; esa versión no llegó a publicarse en npm.

## 0.1.1 — Sin publicación

- Se retira GitHub Pages y los scripts opcionales de límites arquitectónicos y E2E aislado.
- La prueba de instalación externa se organiza en pasos con nombres claros y comandos reutilizados.

- Se conserva el `this` original de los decodificadores en promesas y RxJS, con pruebas de regresión.
- El README de npm prioriza adopción, instalación y primeros ejemplos; las guías avanzadas pasan a GitHub.
- Se documentan arquitectura con diagramas, integraciones, evidencia de calidad y trade-offs.
- Se añaden keywords, enlace a documentación y seguimiento de incidencias al paquete.
- Se ofrecen README, changelogs y cinco guías públicas en español e inglés, con navegación entre idiomas.
- Se exige PR y `verify` para integrar cambios en `main`; CI conserva validación tras merge y publicación por tag.
- Los consumidores Angular mantienen `@neslijhan/http-sdk@0.1.0` hasta adoptar la nueva publicación.

## 0.1.0

- Primera publicación pública de `@neslijhan/http-sdk`, con promesas e integraciones opcionales RxJS, Angular y React.
- Dos consumidores Angular independientes con consulta, detalle y registro sobre servicios simulados.
- CI con cobertura, Playwright, prueba de instalación externa, artefactos y publicación por tag mediante OIDC.
