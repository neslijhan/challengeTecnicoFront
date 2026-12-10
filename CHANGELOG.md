# Changelog

## 0.1.1 — En preparación

- Se retira GitHub Pages y los scripts opcionales de límites arquitectónicos y E2E aislado.
- La prueba de instalación externa se organiza en pasos con nombres claros y comandos reutilizados.

- Se conserva el `this` original de los decodificadores en promesas y RxJS, con pruebas de regresión.
- El README de npm prioriza adopción, instalación y primeros ejemplos; las guías avanzadas pasan a GitHub.
- Se documentan arquitectura con diagramas, integraciones, evidencia de calidad y trade-offs.
- Se añaden keywords, enlace a documentación y seguimiento de incidencias al paquete.
- Los consumidores Angular mantienen `@neslijhan/http-sdk@0.1.0` hasta adoptar la nueva publicación.

## 0.1.0

- Primera publicación pública de `@neslijhan/http-sdk`, con promesas e integraciones opcionales RxJS, Angular y React.
- Dos consumidores Angular independientes con consulta, detalle y registro sobre servicios simulados.
- CI con cobertura, Playwright, prueba de instalación externa, artefactos y publicación por tag mediante OIDC.
