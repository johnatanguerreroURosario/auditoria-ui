# Suite de Testing Automatizado y Auditoría Web UI / Accesibilidad

Suite modular y extensible para evaluación y auditoría automatizada de sitios web basada en **Node.js, TypeScript, Playwright, Axe-core y ExcelJS**.

Evalúa sistemáticamente accesibilidad (WCAG 2.2), usabilidad, diseño responsive en múltiples viewports, calidad técnica de imágenes, funcionamiento de menús, enlaces, botones y apego a lineamientos de identidad visual corporativa.

---

## 📋 Tabla de Contenidos

- [Características Principales](#características-principales)
- [Arquitectura del Sistema](#arquitectura-del-sistema)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Instalación](#instalación)
- [Configuración](#configuración)
  - [1. Configuración de URLs (`urls.yaml`)](#1-configuración-de-urls-urlsyaml)
  - [2. Configuración de Viewports (`viewports.yaml`)](#2-configuración-de-viewports-viewportsyaml)
  - [3. Activación y Parámetros de Reglas (`rules.yaml`)](#3-activación-y-parámetros-de-reglas-rulesyaml)
  - [4. Identidad Visual de Marca (`visual-identity.yaml`)](#4-identidad-visual-de-marca-visual-identityyaml)
- [Ejecución de la Suite](#ejecución-de-la-suite)
  - [Comandos Principales](#comandos-principales)
  - [Opciones de CLI](#opciones-de-cli)
- [Reportes y Evidencias](#reportes-y-evidencias)
  - [Reporte HTML Interactivo (`reports/audit-report.html`)](#reporte-html-interactivo-reportsaudit-reporthtml)
  - [Reporte Excel Consolidado (`reports/audit-report.xlsx`)](#reporte-excel-consolidado-reportsaudit-reportxlsx)
  - [Capturas de Pantalla / Evidencias](#capturas-de-pantalla--evidencias)
- [Cómo Extender la Suite](#cómo-extender-la-suite)
  - [Cómo agregar una nueva Regla](#cómo-agregar-una-nueva-regla)
  - [Cómo agregar una nueva Categoría](#cómo-agregar-una-nueva-categoría)
- [Interpretación de Resultados](#interpretación-de-resultados)
- [Ejecución de Pruebas Automatizadas (Testing del Framework)](#ejecución-de-pruebas-automatizadas-testing-del-framework)

---

## ✨ Características Principales

- **Arquitectura Desacoplada**: El orquestador (`runner.ts`) no contiene lógica particular de ninguna regla. Agregar una regla nueva no requiere modificar el runner ni los reporteros.
- **Auditoría WCAG 2.2 con Axe-Core**: Motor oficial `@axe-core/playwright` evaluando violaciones, contraste, etiquetas y atributos ARIA sin duplicar esfuerzos.
- **Validaciones de Diseño Responsive**: Detección determinística de *horizontal overflow* (`scrollWidth > innerWidth`) en Desktop (1440x900), Tablet (768x1024) y Mobile (390x844).
- **Análisis de Medios e Imágenes**: Control de peso máximo en KB por tipo (estándar vs. hero), formatos modernos (WebP, AVIF) y texto alternativo descriptivo o decorativo.
- **Inspección de Identidad Visual**: Verificación automática de fuentes autorizadas y paleta de colores institucionales en elementos clave.
- **Tolerancia a Fallos (Fail-Safe)**: Si una página o regla lanza un error técnico, la suite no se detiene; se registra como incidencia técnica y continúa auditando el resto.
- **Doble Reporte Automático**: Dashboard HTML interactivo con filtros dinámicos y modal de evidencias fotográficas + Libro Excel con 4 hojas temáticas (`Resumen`, `Resultados`, `Accesibilidad`, `Imágenes`).

---

## 🏗️ Arquitectura del Sistema

```text
URLs (config/urls.yaml)
  │
  ▼
AuditRunner (core/runner.ts) ──► Playwright (Browser & Viewports Loop)
  │
  ▼
RuleRegistry (core/registry.ts) ──► Reglas Activas (AuditRule[])
  │                                    ├── accessibility/*
  │                                    ├── typography/*
  │                                    ├── responsive/*
  │                                    ├── images/*
  │                                    ├── interaction/*
  │                                    └── visual-identity/*
  ▼
Resultados Normalizados (AuditResult[])
  │
  ├────────────────────────────┐
  ▼                            ▼
Reporter HTML                Reporter Excel
(reports/audit-report.html)  (reports/audit-report.xlsx)
```

---

## 📁 Estructura del Proyecto

```text
auditoria-ui/
├── config/
│   ├── urls.yaml              # URLs a evaluar y metadatos
│   ├── rules.yaml             # Toggles de activación y umbrales por regla
│   ├── viewports.yaml         # Pantallas configuradas (desktop, tablet, mobile)
│   └── visual-identity.yaml   # Colores de marca, tipografías y border-radius
├── src/
│   ├── cli.ts                 # CLI entrypoint (--url, --category, --headed)
│   ├── core/
│   │   ├── audit-context.ts   # Tipos de contexto compartido inyectado a las reglas
│   │   ├── browser.ts         # Gestor del ciclo de vida de Playwright Chromium
│   │   ├── config-loader.ts   # Carga y normalización de configuraciones YAML
│   │   ├── evidence.ts        # Gestor de capturas de pantalla de fallos
│   │   ├── registry.ts        # Registro y filtrado de reglas activas
│   │   └── runner.ts          # Orquestador desacoplado de auditoría
│   ├── models/
│   │   ├── audit-result.ts    # Modelo unificado de resultados (AuditResult)
│   │   ├── config.ts          # Interfaces de configuración
│   │   └── rule.ts            # Contrato AuditRule
│   ├── rules/
│   │   ├── accessibility/     # axe-core, alt-text, headings, keyboard
│   │   ├── typography/        # font-family, font-size
│   │   ├── responsive/        # horizontal-overflow
│   │   ├── images/            # image-size, image-format
│   │   ├── interaction/       # menus, links, buttons
│   │   ├── visual-identity/   # colors, fonts
│   │   └── index.ts           # Factoría getAllStandardRules()
│   ├── reporters/
│   │   ├── html/html-reporter.ts   # Dashboard interactivo con filtros y visor de evidencias
│   │   ├── excel/excel-reporter.ts # Generador de hojas de cálculo con ExcelJS
│   │   └── index.ts
│   └── utils/
│       ├── dom.ts             # Helpers para selectores CSS y DOM
│       └── formatters.ts      # Conversión de KB, normalización Hex, etc.
├── tests/
│   ├── unit/                  # Tests unitarios de reglas aisladas
│   │   ├── font-size.test.ts
│   │   ├── heading-hierarchy.test.ts
│   │   └── image-size.test.ts
│   └── integration/           # Test de integración E2E con servidor local fixture
│       └── audit-flow.test.ts
├── reports/                   # Generado en ejecución (ignorado en Git)
│   ├── screenshots/           # Capturas de evidencias de fallos
│   ├── audit-report.html
│   └── audit-report.xlsx
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

---

## 🚀 Instalación

1. **Requisitos previos**:
   - Node.js versión **>= 18.0.0** (Recomendado v20+ o v22+).
   - npm versión **>= 9.0.0**.

2. **Instalar dependencias**:
   ```bash
   npm install
   ```

3. **Instalar binarios de Playwright Chromium**:
   ```bash
   npx playwright install chromium
   ```

---

## ⚙️ Configuración

Todo el comportamiento de la suite es configurable vía archivos YAML sin necesidad de tocar código TypeScript.

### 1. Configuración de URLs (`urls.yaml`)

Permite definir la lista de páginas a evaluar, soportando formato simple o con metadatos:

```yaml
project:
  name: "Auditoría Portal Web Universidad"

urls:
  - url: "https://ejemplo.edu.co/"
    name: "Home"
    type: "landing"

  - url: "https://ejemplo.edu.co/programas"
    name: "Programas Académicos"
    type: "listing"

  - url: "https://ejemplo.edu.co/contacto"
    name: "Formulario de Contacto"
    type: "form"
```

### 2. Configuración de Viewports (`viewports.yaml`)

Define las resoluciones en las cuales se evaluará cada URL:

```yaml
viewports:
  - name: desktop
    width: 1440
    height: 900

  - name: tablet
    width: 768
    height: 1024

  - name: mobile
    width: 390
    height: 844
```

### 3. Activación y Parámetros de Reglas (`rules.yaml`)

Permite prender/apagar cualquier validación individual y calibrar sus umbrales técnicos:

```yaml
rules:
  accessibility:
    axe: true
    altText: true
    headings: true
    keyboard: true

  typography:
    fontFamily: true
    fontSize: true

  responsive:
    horizontalOverflow: true

  images:
    maxSize: true
    format: true

  interaction:
    menus: true
    links: true
    buttons: true

  visualIdentity:
    colors: true
    fonts: true

typography:
  minimumFontSize:
    body: 16       # px
    button: 14     # px
    navigation: 14 # px
    heading: 18    # px

images:
  maxSize:
    default: 300   # KB
    hero: 500      # KB
  allowedFormats:
    - webp
    - avif
    - jpeg
    - jpg
    - png
    - svg

headings:
  allowMultipleH1: false
```

### 4. Identidad Visual de Marca (`visual-identity.yaml`)

Establece las directrices gráficas institucionales:

```yaml
visualIdentity:
  colors:
    primary:
      - "#00205B"
      - "#C8102E"
    secondary:
      - "#F2F4F7"
    text:
      - "#1A1A1A"
      - "#333333"
      - "#000000"
      - "#FFFFFF"

  fonts:
    allowed:
      - "Roboto"
      - "Arial"
      - "Montserrat"
      - "system-ui"
      - "sans-serif"

  borderRadius:
    allowed:
      - 0
      - 4
      - 8
      - 12
      - 16
```

---

## 💻 Ejecución de la Suite

### Comandos Principales

- **Ejecutar auditoría completa** (todas las URLs y viewports configurados):
  ```bash
  npm run audit
  ```

- **Auditar una URL específica desde la terminal**:
  ```bash
  npm run audit -- --url=https://ejemplo.edu.co/programas
  ```

- **Filtrar por una categoría de prueba**:
  ```bash
  npm run audit -- --category=accessibility
  npm run audit -- --category=responsive
  npm run audit -- --category=images
  npm run audit -- --category=typography
  npm run audit -- --category=interaction
  npm run audit -- --category=visualIdentity
  ```

- **Ejecutar con el navegador visible (modo headed)**:
  ```bash
  npm run audit -- --headed
  ```

- **Combinar parámetros**:
  ```bash
  npm run audit -- --url=https://ejemplo.edu.co/ --category=accessibility --headed
  ```

---

## 📊 Reportes y Evidencias

Al finalizar cada ejecución, los reportes consolidados se guardan automáticamente en la carpeta `reports/`:

### Reporte HTML Interactivo (`reports/audit-report.html`)
- **Dashboard Global**: Indicadores de URLs evaluadas, pruebas superadas, fallos, advertencias y errores de red.
- **Barras de Cumplimiento por Categoría**: Muestra el porcentaje de éxito de cada disciplina.
- **Filtros Dinámicos**: Permite filtrar al instante por URL, categoría, estado (`passed`, `failed`, `warning`, `error`), severidad (`critical`, `high`, `medium`, `low`) y búsqueda de texto libre.
- **Visor de Evidencias Integrado**: Abre un modal fotográfico con el screenshot del elemento o página al dar clic en `📷 Ver Evidencia Fotográfica`.

### Reporte Excel Consolidado (`reports/audit-report.xlsx`)
Generado con `ExcelJS` y estilos corporativos en 4 hojas de cálculo:
1. **`Resumen`**: Métrica consolidada por URL (total de pruebas, passed, failed, warnings, errors, % de aprobación).
2. **`Resultados`**: Detalle tabular completo de cada prueba (URL, Viewport, Categoría, Regla, Estado, Severidad, Mensaje, Selector, Esperado, Detectado, WCAG, Recomendación, Ruta de Evidencia).
3. **`Accesibilidad`**: Hoja especializada para Axe-core (Rule ID, Impact, Help, WCAG Tags, Selector, HTML Snippet, Help URL).
4. **`Imágenes`**: Hoja especializada de medios (Image URL, Selector, Formato, Tamaño en KB, Atributo Alt, Estado, Mensaje).

### Capturas de Pantalla / Evidencias
- Se guardan en `reports/screenshots/<url-slug>/<viewport>_<rule>_<timestamp>.png`.
- **Estrategia Selectiva**: Solo se generan capturas cuando una regla falla con severidad crítica/alta o en pruebas visuales/responsive, evitando saturar el disco.

---

## 🧩 Cómo Extender la Suite

### Cómo agregar una nueva Regla

1. Crea un nuevo archivo en la carpeta correspondiente a su categoría (ejemplo: `src/rules/accessibility/focus-visible.ts`).
2. Implementa la interfaz `AuditRule`:

```typescript
import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";

export class FocusVisibleRule implements AuditRule {
  readonly id = "accessibility.focus-visible";
  readonly name = "Visibilidad del Foco por Teclado";
  readonly category = "accessibility";
  readonly description = "Verifica que los elementos interactivos muestren un indicador visual de foco claro al navegar con Tab.";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    // Lógica de validación con Playwright
    // ...

    return results;
  }
}
```

3. Exporta la regla en `src/rules/index.ts` e inclúyela en la función `getAllStandardRules()`.
4. (Opcional) Agrega su toggle en `config/rules.yaml`:
   ```yaml
   rules:
     accessibility:
       focusVisible: true
   ```

*¡Listo! El runner, el reporter HTML y el reporter Excel la incorporarán de inmediato de forma transparente.*

### Cómo agregar una nueva Categoría

1. Si deseas crear una categoría completamente nueva (por ejemplo, `seo` o `performance`):
2. Crea la carpeta `src/rules/seo/` y añade tus reglas implementando `AuditRule` con `readonly category = "seo"`.
3. Agrégalas a `src/rules/index.ts`.
4. El reporter HTML y el reporter Excel crearán automáticamente los filtros, métricas de cumplimiento y columnas para esa nueva categoría.

---

## 🎯 Interpretación de Resultados

Los resultados utilizan los siguientes estados y severidades:

| Estado | Significado |
|---|---|
| **`PASSED`** | El elemento cumple plenamente con la directriz o estándar evaluado. |
| **`FAILED`** | Incumplimiento concreto y determinístico de una pauta de accesibilidad, responsive o UI. |
| **`WARNING`** | Posible desviación de diseño, recomendación de optimización o elemento que requiere verificación manual. |
| **`ERROR`** | Error técnico de ejecución (p. ej. fallo de red, URL inalcanzable, excepción de script). |
| **`NOT-APPLICABLE`** | La regla no aplica para la página evaluada (p. ej. no existen botones o imágenes en el documento). |

| Severidad | Nivel de Atención |
|---|---|
| **`CRITICAL`** | Barrera total de accesibilidad o fallo estructural crítico (ej. caída de página, contraste nulo, bloqueo de teclado). |
| **`HIGH`** | Incumplimiento grave de WCAG Nivel A/AA (ej. imagen sin alt, desbordamiento horizontal en mobile, botón sin etiqueta). |
| **`MEDIUM`** | Incumplimiento moderado o salto en jerarquía semántica (ej. salto de H1 a H3, imagen superior al límite de peso). |
| **`LOW`** | Desviación leve o recomendación visual (ej. formato de imagen optimizable, alt text muy largo). |
| **`INFO`** | Resultado informativo o confirmación de prueba superada. |

---

## 🧪 Ejecución de Pruebas Automatizadas (Testing del Framework)

El propio framework cuenta con una batería de pruebas unitarias e integración construidas con Vitest:

```bash
npm test
```

Para modo observador / desarrollo:
```bash
npm run test:watch
```

Las pruebas validan de forma aislada:
- Detección de encabezados H1-H6 faltantes o con saltos (`heading-hierarchy.test.ts`).
- Detección de tamaños mínimos de tipografía (`font-size.test.ts`).
- Control de umbrales de peso de imágenes (`image-size.test.ts`).
- Flujo de integración E2E con un servidor HTTP local fixture y verificación de generación en disco de los reportes HTML y Excel (`audit-flow.test.ts`).

---

## 📜 Licencia

MIT License.
