# ¿Alcanzo? — Tu micro a clases

**PWA offline-first con motor propio de rutas en transporte público (RAPTOR en TypeScript)** diseñada para estudiantes de educación superior en Chile, comenzando con **INACAP Sede Antofagasta** a partir del GTFS oficial de la DTPR.

> **Estado actual:** Motor de micros activo para **Antofagasta** (con *Horario de referencia 2025*). Otras 19 ciudades de norte a sur (28 sedes en total) ya están configuradas en el catálogo y marcadas como *"Micros próximamente"*.

---

## Características principales

- **Configuración inicial en menos de 1 minuto:** elige ciudad, sede (preseleccionada si hay solo una) y casa (GPS con confirmación *"¿Estás en tu casa ahora?"* o dirección con autocompletado y pin arrastrable en el mapa). Solo aparece la primera vez y se guarda localmente.
- **Motor propio RAPTOR 100% offline (Web Worker):** calcula rutas en micro dentro del teléfono en pocos milisegundos sin servidor propio ni APIs no oficiales.
  - Hasta **3 alternativas**: *Más rápida*, *Intermedia* y *Llega más tarde* (o *A pie* si caminar conviene más).
  - Modos **"Salgo ahora"** y **"Llegar a las"** (respetando tu preferencia de holgura: `0`, `5`, `10` o `15 min` antes).
  - Regla de **5 minutos**: descarta trasbordos extra que ahorren menos de 5 minutos frente a una micro directa.
  - Personalizable en tiempo real: **ritmo al caminar** (*lento*, *normal*, *rápido*), **tarifa** (*adulto $650*, *estudiante $210*, *adulto mayor $320*), **máximo de caminata** (`400`, `600`, `900 m`) y **máximo de transbordos** (`0`, `1`, `2`).
- **Guía paso a paso ("Iniciar"):** máquina de 6 estados (*Caminando al paradero → Esperando → A bordo → Prepárate para bajar → Caminando → ¡Llegaste!*), mapa con trazado real de la micro, proyección GPS sobre segmentos, filtro de precisión (`> 80 m`), alerta de desvío (`> 150 m` por `30 s`), alerta de micro atrasada (`5 min`), **Screen Wake Lock** y aviso sonoro compatible con iPhone.
- **Pase de Ruta (Gamificación + Leaderboard):**
  - Cuentas locales offline-first (registro/login con `SHA-256`, 6 avatares y modo invitado con migración de XP).
  - **10 niveles con rangos**, XP por viajes reales, bonos (*puntualidad*, *línea nueva*, *caminata*), multiplicador de **racha de días**, **4 misiones diarias**, **5 misiones secundarias con medallas** y **Leaderboard en 5 categorías** (*Top XP*, *Racha*, *Viajes*, *Caminata*, *Líneas*) + estadísticas de **transporte más usado**.
- **Diseño responsivo móvil + escritorio y tema oscuro:** experiencia mobile-first con barra inferior de 4 pestañas (`Inicio`, `Viaje`, `Micros`, `Perfil`), vista de escritorio (`>= 1024 px`) con sidebar, vista dividida mapa + alternativas, y tema **Automático / Claro / Oscuro**.
- **Ajustes completos (desde el engranaje en Perfil):** edición de casa y sede/ciudad, preferencias conectadas al motor, permiso de ubicación con instrucciones si está bloqueado, instalación PWA, respaldo y restauración de perfil en JSON, solicitud de almacenamiento persistente (`navigator.storage.persist()`), pantalla **Acerca de** y **"Borrar todo"** con detalle explícito.

---

## Arquitectura

```mermaid
flowchart LR
    GTFS["GTFS oficial DTPR<br/>(antofagasta.zip)"] -->|preparador Node/TS| JSON["ciudad.json + trazados.json<br/>+ config.json"]
    JSON -->|precaché PWA Service Worker| Worker["Motor RAPTOR<br/>(Web Worker, offline)"]
    Worker -->|3 alternativas| UI["PWA React + Tailwind<br/>(Móvil + Desktop)"]
    UI -->|botón Iniciar| Guide["Guía GPS paso a paso<br/>(Wake Lock + Audio)"]
    Guide -->|viaje completado| Game["Pase de Ruta<br/>(XP, Misiones, Leaderboard)"]
```

### Estructura del repositorio

```text
├── antofagasta.zip              # GTFS oficial DTPR (entrada del preparador)
├── preparador/                  # Validador y generador Node/TS (Fase 1)
│   ├── src/
│   │   ├── zip.ts               # Lector CSV en streaming sobre yauzl
│   │   ├── geometry.ts          # Distancia plana (111.200 m/grado) y tiempos a pie
│   │   ├── buildCity.ts         # Patrones FIFO, perfiles, caminatas, trazados y config
│   │   └── cli.ts               # CLI: npm run preparar:antofagasta
│   └── __tests__/
├── motor/                       # Motor puro en TypeScript, sin DOM (Fases 2–4)
│   ├── src/
│   │   ├── types.ts             # Point, Query, Leg, Journey, DelayMap
│   │   ├── indexCity.ts         # Pre-índice por servicio y búsqueda binaria
│   │   ├── direct.ts            # Viaje directo entre paraderos
│   │   ├── raptor.ts            # Algoritmo RAPTOR (hasta 3 micros, best vs bestBus)
│   │   ├── csa.ts               # Connection Scan independiente (verificador en tests)
│   │   └── plan.ts              # Clasificador de 3 alternativas y modo "llegar a las"
│   └── __tests__/
├── worker/                      # Web Worker para cálculo sin congelar la UI
│   └── src/routerWorker.ts
├── guia/                        # Máquina de estados GPS, Wake Lock y audio (Fase 5)
│   ├── src/
│   │   ├── guideMachine.ts
│   │   └── wakeLock.ts
│   └── __tests__/
├── datos/antofagasta/           # JSON generados (espejados en public/datos/antofagasta/)
├── public/
│   ├── icons/                   # Íconos oficiales de ¿Alcanzo? (SVG + PNG PWA)
│   └── datos/antofagasta/       # Archivos precacheados por el Service Worker
└── src/                         # Interfaz PWA (React 19 + Vite + Tailwind v4 + Leaflet)
    ├── components/              # AppHeader, BrandMark, MobileShell, DesktopSidebar, BottomNav, RouteMap, DraggableMap, LeaderboardPanel
    ├── screens/                 # Welcome, City, Campus, HomeLocation, Confirm, HomeMenu, Trip, Guide, Buses, Profile, Auth, Settings, About
    ├── services/                # transitEngine, storage, geocoding, preferences, auth, gamification, leaderboard
    ├── data/campuses.ts         # 20 ciudades de norte a sur y 28 sedes
    └── __tests__/               # Pruebas unitarias y de integración UI
```

---

## Datos de Antofagasta (GTFS DTPR)

Procesados y verificados automáticamente por `preparador/` sobre `antofagasta.zip`:

| Métrica | Valor verificado |
|---|---:|
| Vigencia declarada | `2025-01-01` a `2025-12-31` |
| Recorridos (con variantes) | 31 |
| Paraderos | 746 |
| Viajes totales (`L` / `S` / `D`) | 9.312 (`4.074` / `2.913` / `2.325`) |
| Filas de `stop_times` | 787.493 |
| Secuencias únicas de paraderos | 46 |
| Grupos FIFO sin adelantamientos (`L` / `S` / `D`) | `50` / `34` / `33` |
| Perfiles de tiempo únicos | 445 |
| Caminatas entre paraderos (≤ 300 m) | 4.992 conexiones (9 aislados) |

> **Aviso de horarios:** Mientras no exista un GTFS vigente publicado por la DTPR, todos los resultados y la guía muestran siempre **"Horario de referencia 2025: confirma en el paradero"** y nunca presentan horarios estáticos como tiempo real.

---

## Instalación y uso local

### Requisitos
- **Node.js 20+** y **npm** (en Windows PowerShell con política de ejecución restringida, usa `npm.cmd`).

### Comandos principales

```bash
# 1. Instalar dependencias
npm install

# 2. (Opcional) Regenerar los JSON de Antofagasta desde antofagasta.zip
npm run preparar:antofagasta

# 3. Levantar servidor de desarrollo local
npm run dev

# 4. Ejecutar toda la suite de pruebas (Vitest)
npm test -- --run

# 5. Compilar build de producción + Service Worker PWA
npm run build
```

---

## Verificación y pruebas

El proyecto cuenta con pruebas automatizadas en Vitest cubriendo cada fase del motor y la interfaz:

- **Fase 1 (`preparador.test.ts`):** reproduce todas las cifras de `antofagasta.zip`, valida el invariante FIFO estricto en cada grupo y verifica los paraderos cercanos a INACAP Antofagasta (`11-5-NS` y `11-5-SN`).
- **Fase 2 (`phase2-direct.test.ts`):** valida los 3 tramos directos de referencia (línea `119` bajando en `11-5-SN`).
- **Fase 3 (`phase3-raptor.test.ts`):** valida los 6 casos de referencia, red sintética de casos borde (horas `>= 24:00`, último viaje, trasbordo al límite de `60 s`) y **1.000 consultas aleatorias** comparando RAPTOR contra un verificador independiente **Connection Scan (CSA)** con **1.000/1.000 coincidencias exactas**.
- **Fase 4 (`phase4-plan.test.ts`):** valida la regla de 5 min (casos 2 y 3 mostrando la `119` directa), modo `"llegar a las 08:30"`, opción `"A pie"`, día siguiente y tiempo de cálculo `< 500 ms`.
- **Fase 5 (`phase5-guide.test.ts`):** valida las transiciones de los 6 estados de la guía GPS y todas las alertas (precisión `> 80 m`, velocidad `> 5 m/s`, desvío `> 150 m` por `30 s`, `5 min` sin subir).
- **App, preferencias y gamificación:** `campuses.test.ts`, `distance.test.ts`, `storage.test.ts`, `onboarding.test.tsx`, `preferences.test.ts`, `gamification.test.ts`, `leaderboard.test.ts`.

---

## Privacidad

- **Local en tu dispositivo:** tu casa, sede, preferencias, cuenta local, nivel, XP, racha, misiones e historial se guardan únicamente en `localStorage` (con solicitud de almacenamiento persistente). No hay servidor propio ni cuentas en la nube.
- **Rutas 100% offline:** el cálculo de recorridos en micro corre dentro del teléfono sin enviar tu ubicación a internet.
- **Qué sí sale a internet cuando hay conexión:**
  - **Photon (Komoot)** y/o **Nominatim (OpenStreetMap):** reciben el texto de búsqueda o coordenadas del pin cuando buscas o ajustas tu dirección.
  - **`tile.openstreetmap.org`:** recibe tu IP y la zona del mapa visible al cargar mosaicos de mapa.
  - **Google Fonts:** solicita las tipografías `Outfit` y `Plus Jakarta Sans` al cargar en línea.

---

## Hoja de ruta (Fase 6)

- Red peatonal real de OpenStreetMap (Antofagasta) con A* para reemplazar la caminata en línea recta con factor `1,3`.
- Capa de retrasos en vivo (`DelayMap` ya soportado en el motor) cuando la DTPR habilite acceso oficial a GTFS Realtime.
- Incorporación de nuevas ciudades a medida que se integren sus GTFS oficiales.

---

## Fuentes

- GTFS oficial Antofagasta — División de Transporte Público Regional (DTPR)
- Algoritmo RAPTOR — Delling, Pajor y Werneck (*Round-Based Public Transit Routing*)
- Mapas y geocodificación — Colaboradores de OpenStreetMap (ODbL) y Photon
- Tarifas de transporte público Antofagasta 2026 (`$650` adulto, `$210` estudiante, `$320` adulto mayor)
