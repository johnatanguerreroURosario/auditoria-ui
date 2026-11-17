# Suite de Testing Automatizado y Auditoría Web UI / Accesibilidad

Suite modular y extensible para evaluación y auditoría automatizada de sitios web basada en **Node.js, TypeScript, Playwright, Axe-core y ExcelJS**.

Evalúa sistemáticamente accesibilidad (WCAG 2.2), usabilidad, diseño responsive en múltiples viewports, calidad técnica de imágenes, funcionamiento de menús, enlaces, botones y apego a lineamientos de identidad visual corporativa.

---

## 🚀 Uso rápido en tu computador (para diseñadores)

Para ejecutar la herramienta localmente en tu computador (sin depender de servidores externos ni competir por recursos con otros usuarios):

### 1. Requisito único (solo la primera vez)
- Instala **Node.js (versión LTS)** desde [nodejs.org](https://nodejs.org/) (instalador estándar: *Siguiente → Siguiente → Finalizar*).

### 2. Descarga el proyecto
- Clona el repositorio con Git o descarga el proyecto en `.zip` desde el botón **Code → Download ZIP** y descomprímelo en una carpeta.

### 3. Inicia la herramienta con doble clic
- **En Windows:** haz doble clic en **`Iniciar-Auditoria.bat`**.
- **En Mac:** haz doble clic en **`Iniciar-Auditoria.command`**.
  > **Nota en Mac (solo la primera vez):** si macOS bloquea el archivo por seguridad o falta permiso de ejecución, abre Terminal en la carpeta del proyecto y ejecuta `chmod +x Iniciar-Auditoria.command` (o haz clic derecho → *Abrir*).

La primera vez instalará automáticamente las dependencias, descargará Chromium y compilará la interfaz (puede tardar 1–2 minutos). Después abrirá automáticamente **`http://localhost:3001`** en tu navegador.  
Mientras uses la herramienta, **no cierres la ventana de terminal** que se abrió; ciérrala cuando termines de auditar.

---

## 📋 Tabla de Contenidos

- [Uso rápido en tu computador (para diseñadores)](#-uso-rápido-en-tu-computador-para-diseñadores)
- [Características Principales](#características-principales)
- [Arquitectura del Sistema](#arquitectura-del-sistema)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Instalación](#instalación)
- [Configuración Base (`config/`)](#configuración-base-config)
- [Ejecución de la Suite (Interfaz Web)](#ejecución-de-la-suite-interfaz-web)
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

```mermaid
flowchart TD
    subgraph Frontend ["Interfaz de Usuario (React + Vite)"]
        UI["Audit Setup Panel"]
        Prog["Progress Dashboard"]
        ResUI["Results Viewer"]
    end

    subgraph API ["Servidor API (Express)"]
        Route["Rutas /api/audit"]
        State["In-Memory Session Store"]
    end

    subgraph Core ["Motor de Auditoría"]
        Runner["AuditRunner"]
        Registry["RuleRegistry"]
        PW["Playwright Browser"]
    end

    subgraph Rules ["Categorías de Reglas"]
        R1["Accesibilidad"]
        R2["Tipografía"]
        R3["Imágenes"]
        R4["Interacción"]
        R5["Identidad Visual"]
        R6["Responsive"]
    end

    subgraph Config ["Configuración Base"]
        YAML["YAML Files\nExclusions / Reglas"]
    end

    subgraph Outputs ["Artefactos de Salida"]
        ReportHTML["HTML Interactivo\nTemplate React"]
        ReportExcel["Libro Excel\nExcelJS"]
        Screenshots["Capturas de Pantalla"]
    end

    UI -->|1. Iniciar Auditoría| Route
    Route --> State
    Route -.->|2. Dispara Tarea Asíncrona| Runner
    Prog -->|Polling /status| State
    Runner <-->|Controla| PW
    Runner -->|Usa| Registry
    Registry -->|Carga| Rules
    YAML --> Route
    
    Rules -->|Valida DOM & Network| PW
    Rules -->|Genera| Results[(AuditResults)]
    
    Runner -->|3. Recopila| Results
    Results -->|4. Construye| ReportHTML
    Results -->|5. Construye| ReportExcel
    Results -->|Guarda| Screenshots
    
    ReportHTML -.->|Descargable| ResUI
    ReportExcel -.->|Descargable| ResUI
    State -.->|Resultados JSON| ResUI
```

---

## 📁 Estructura del Proyecto

```text
auditoria-ui/
├── config/
│   ├── exclusions.yaml        # Reglas globales y específicas de exclusión de elementos (selectores CSS)
│   ├── rules.yaml             # Toggles de activación y umbrales técnicos base por regla
│   └── visual-identity.yaml   # Colores de marca, tipografías y border-radius
├── frontend/                  # Interfaz de usuario React + Vite
├── src/
│   ├── api-server.ts          # Backend orquestador (Express)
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

4. **Instalar dependencias del frontend**:
   ```bash
   cd frontend
   npm install
   cd ..
   ```

---

## ⚙️ Configuración Base (`config/`)

Aunque la selección de URLs, dispositivos (Viewports) y qué reglas auditar se realiza cómodamente **desde la Interfaz de Usuario**, existen algunos parámetros técnicos globales que se configuran directamente en los archivos YAML de la carpeta `config/`:

### 1. Umbrales y Parámetros Base (`rules.yaml`)
Define los umbrales de validación, por ejemplo, los KB permitidos por imagen o los tamaños mínimos de tipografía:

```yaml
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
```

### 2. Identidad Visual de Marca (`visual-identity.yaml`)
Establece las directrices gráficas institucionales para la prueba de diseño corporativo:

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
```

### 3. Exclusiones (`exclusions.yaml`)
Permite definir reglas globales para omitir de las validaciones elementos que, por naturaleza técnica o de terceros, sabemos que no cumplirán (ej. chat de soporte, iframes, componentes inyectados):

```yaml
global:
  - "#chat-widget"
  - ".cookie-banner"

accessibility:
  - "iframe[src*='youtube']"
```

---

## 💻 Ejecución de la Suite (Interfaz Web)

El proyecto funciona con una arquitectura cliente/servidor. Para ejecutar la suite necesitas iniciar el backend y el frontend.

1. **Iniciar el servidor API (Backend)**
   En una terminal, ejecuta:
   ```bash
   npm run api
   ```
   *(El servidor correrá en http://localhost:3001)*

2. **Iniciar la Interfaz Gráfica (Frontend)**
   Abre una **nueva pestaña** en tu terminal y ejecuta:
   ```bash
   cd frontend
   npm run dev
   ```
   *(El frontend estará disponible en http://localhost:5173)*

Una vez ambos estén corriendo, abre **http://localhost:5173** en tu navegador. Desde allí podrás:
- Agregar múltiples URLs a auditar al mismo tiempo.
- Elegir si auditar en Desktop o Mobile.
- Prender o apagar categorías de reglas específicas (Accesibilidad, Tipografía, Imágenes, etc).
- Monitorear el progreso en tiempo real de cada dispositivo evaluado.
- Descargar el reporte completo y auto-contenido una vez finalizada la prueba.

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
