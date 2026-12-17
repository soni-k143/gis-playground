# GIS Playground — Full Feature Blueprint & Execution Plan

## 1. Core Architectural Principles

1. **Non-Destructive Card Closing vs. Explicit Reset**:
   - Closing a tool card (`X`) or switching to another card only hides the card UI (`openPanelId = null`).
   - All entities, layers, camera locks, exaggeration, magnifier, inset map, and analysis results **remain live on the map** until the user explicitly clicks that feature's **Reset** button or the global **Clear All** button.
2. **Entry Point ("See All" New Tab)**:
   - Existing routes (`/`, `/geometry`, `/measurement`, `/spatial-analysis`, `/geojson`, `/terrain`) stay intact.
   - On [src/app/page.tsx](file:///e:/SONI/React/gis-playground/src/app/page.tsx), add a prominent **"See All Tools / Open Full Workspace"** action (and Navbar link) with `target="_blank" rel="noopener noreferrer"` opening `/workspace` in a new tab.
3. **Global Top-Left HUD Controls (4 Controls)**:
   - **Head to North Arrow**: Displays live camera heading and smoothly resets heading to `0°` North on click.
   - **Zoom In (`+`)**: Smooth camera zoom in.
   - **Zoom Out (`-`)**: Smooth camera zoom out.
   - **Clear All**: Clears all active drawings, measurements, analysis results, visibility cones, symbols, and resets active overlays across the map.
4. **2D / 3D Mode Gating**:
   - Switching `2D/3D` morphs Cesium between `SceneMode.SCENE2D` and `SceneMode.SCENE3D`.
   - **3D-only features** (Elevation & Slope Analysis, Cut & Fill Analysis, Contour, Ballistic Trajectory, Exaggeration, 3D shapes, 3D Perspective pitch) are automatically disabled with a clear `"3D Mode Only"` tooltip when in `2D` mode (matching the dimmed mountain icon in your screenshot).
5. **Consistent UI System**:
   - **Right Dock (`TOOLS`)**: Dark translucent navy panel matching screenshots 1–3 (`Expand/Collapse All`, `Search code/name...`, `Hide Dock`, 6 categories, active cyan ring, enabled blue tiles, disabled slate tiles).
   - **Floating Feature Card**: Light clean card positioned to the left of the `TOOLS` dock matching your `LAYER CONTROL` screenshot (header icon + uppercase title + `X` close button, consistent inputs/sliders, `Submit` / `Reset` action bar).
6. **Bug-Prevention Safeguards**:
   - `window.CESIUM_BASE_URL = "/cesium/"` and `preserveDrawingBuffer: true` (or explicit render before `toDataURL`) configured centrally so `Map Snapshot` and `Magnifier` never capture blank frames.
   - Single `ScreenSpaceEventHandler` router (`useGlobalInteraction`) so tools never fight over globe click events.
   - Chunked `Cesium.sampleTerrainMostDetailed` calls with cancellation tokens and `requestRender()` discipline for `requestRenderMode: true`.
   - Lightweight 2D canvas/SVG rendering for `Small Map` and `Magnifier` instead of spawning extra WebGL contexts (avoids browser WebGL context loss).

---

## 2. Complete Feature & Sub-Feature Specification

### Category 1: LAYERS
1. **Layers Tree (`LAYER CONTROL`)**
   - Live search (`Search layers or groups...`).
   - Drag-and-drop reorder layers and drag onto another layer/folder to regroup (`BASEMAPS`, `GRID`, `USER DRAWINGS`, `MEASUREMENTS`, `ANALYSIS`, `TACTICAL`, `GEOJSON`).
   - Per-group & per-layer controls: Zoom-to-extent (crosshair), Show/Hide (eye), Opacity/Properties/Delete, plus GeoJSON file import.
2. **Draw & Selection**
   - **2D Shapes**: `Point`, `Polyline`, `Freehand`, `Polygon`, `Triangle`, `Square`, `Rectangle`, `Pentagon`, `Hexagon`, `Circle`, `Ellipse`, `Donut` (annulus), `Sector` (pie wedge).
   - **3D Shapes** *(3D mode)*: All 2D shapes (with configurable extrusion height) + `3D Box`, `3D Sphere`, `3D Cylinder`, `3D Cone`, `3D Prism`.
   - **Selection & Editing**: Click to select drawn feature, edit fill/stroke color, label, height/radius, delete individual feature, or **Reset**.
3. **Ruler Measurement**
   - Simple 2D draw tools (Distance/Bearing, Polyline, Area/Perimeter, Circle/Radius, Point Coordinates).
   - Live metrics (area in `km²`, length in `km`/`m`) with **Unit Conversions** (`m`, `km`, `mi`, `nm`, `ft`, `m²`, `km²`, `ha`, `acres`, `sq mi`) + **Reset**.

### Category 2: MAP TOOLS
1. **2D / 3D**: Toggle `2D` ↔ `3D` scene mode (`2D`/`3D` badge on tile).
2. **Home**: Smooth `flyTo` India extent (`68.1°E–97.4°E`, `6.5°N–35.7°N`).
3. **Perspective View**:
   - **Lock Camera** onto center/picked pivot point.
   - **Pitch Up**, **Pitch Down**, **Yaw CCW**, **Yaw CW** buttons.
   - Live **Pitch (°)** & **Heading (°)** readout.
   - **Play / Pause** continuous orbit rotation + **Reset**.
4. **Map Snapshot**:
   - Mode: **Full Viewport** or **Draw Polygon** (custom AOI crop/capture).
   - **Capture Snapshot** (live PNG preview + Download) + **Reset**.
5. **Exaggeration** *(3D mode only)*:
   - Numeric scale input + range slider (`1.0x – 10.0x` via `scene.verticalExaggeration`) + **Reset**.
6. **Almanac**:
   - Date/time & picked location -> Solar azimuth/elevation, Sunrise/Sunset, Civil/Nautical twilight, Moon phase + optional **Globe Lighting** toggle to view real day/night terminator shadows + **Reset**.
7. **Small Map (Inset View)**:
   - Floating regional overview map synced with main viewport bounding rectangle + click-to-pan + **Reset**.
8. **Magnifier**:
   - Quick magnification presets: `1.5x`, `2.0x`, `3.0x`, `4.0x`, `5.0x`.
   - Lens Radius slider + Lens Shape (`Circle` | `Square`).
   - **Start Lens** / Stop Lens + **Reset**.
9. **Prev View Navigation**: Step backward through the last **5 saved camera extents** one by one.
10. **Next View Navigation**: Step forward through the last **5 saved camera extents** one by one.

### Category 3: TERRAIN *(3D Mode Only)*
1. **Elevation & Slope Analysis** *(3D mode only)*:
   - Pick **Start** & **End** points on terrain.
   - **K-Factor** input (default `1.3333` for standard atmospheric refraction + Earth curvature correction).
   - **Submit** & **Reset** -> renders interactive SVG **Elevation & Slope Graph** (terrain elevation, curvature-adjusted LOS reference, min/max elevation, max/avg slope %, elevation gain/loss).
2. **Cut & Fill Analysis** *(3D mode only)*:
   - Draw **Polygon** or **Rectangle** AOI + pick **Observer / Reference Elevation Point** on map.
   - Samples DEM grid, computes **Cut Volume (m³)**, **Fill Volume (m³)**, **Net Volume**, renders color-coded Cut/Fill cells on map + **Cut & Fill Legend**.
   - **Submit** & **Reset**.
3. **Contour** *(3D mode only)*:
   - Scope: **Full DEM** (Cesium `ElevationContour` shader material across globe) or **Polygon Area** (draw polygon + Marching Squares isoline extraction from sampled DEM grid).
   - Contour interval (m) & **Line Color** picker + **Submit** & **Reset**.
4. **Ballistic Trajectory** *(3D mode only)*:
   - Pick launch & target points (or launch point + elevation angle, azimuth, velocity, drag/gravity).
   - Computes 3D trajectory curve, max apogee, time of flight, range, terrain impact check, renders 3D arc + stats + **Reset**.

### Category 4: VISIBILITY
1. **Point-to-Point LOS**:
   - Plot **Observer** (with observer height) -> plot **multiple Targets** (green visible / red occluded rays + obstruction point).
   - Click **Observer** button/mode again to plot a **new Observer** and new targets.
   - **Reset**.
2. **Viewshed Control**:
   - Pick location + set **Observer Height (m)** & analysis radius.
   - Draws **360° circle** partitioned into **Visible** vs **Non-Visible** sectors/cells with **Legend** + **Reset**.
3. **Range Ring**:
   - Pick center location on map.
   - Inputs: **Total Range (km)**, **Range Interval (km)**, **Azimuthal Interval (°)**.
   - **Submit** & **Reset** -> geodesic concentric rings + radial bearing lines + labels.
4. **Radar Coverage**:
   - Pick radar site, antenna height, max range, min/max elevation beam angles, sector azimuth -> renders 3D radar volume/fan & terrain-masked coverage + **Reset**.
5. **Radio Coverage**:
   - Pick transmitter location, antenna height, frequency (MHz), TX power -> Fresnel / path-loss terrain check -> renders signal strength coverage zones + **Reset**.

### Category 5: TACTICAL OPERATIONAL
1. **Military Symbol Selection**:
   - Affiliations: **Army / Friendly** (blue), **Enemy / Hostile** (red), **Neutral** (green), **Unknown / Other** (yellow).
   - Unit types: Infantry, Armor, Artillery, Air Defense, Command Post, Radar, Aviation, Logistics, Recon.
   - Plot multiple symbols, **Edit** (move, rename, change type/affiliation, delete), **Save** to **Saved Overlays** section (persisted in `localStorage`, reload/toggle/delete) + **Reset**.

### Category 6: NAVIGATION
1. **Shortest Path**: Pick Start & End (+ optional waypoints) -> geodesic / terrain-aware shortest path with distance & bearing + **Reset**.
2. **Routing**: Multi-waypoint road routing (OSRM API with geodesic fallback if offline), polyline + distance/duration + **Reset**.
3. **Place Search**: Search places/cities/landmarks (Nominatim API + built-in fallback index), click to fly & pin + **Reset**.
4. **Point Location**: Click map or enter coordinates -> Decimal Degrees, DMS, Elevation, Copy, Fly-to + **Reset**.

---

## 3. Recommended Phased Execution Order (How We Proceed)

| Phase | Scope | Verification Gate |
| --- | --- | --- |
| **Phase 1: Core Workspace & Shell** | `useWorkspaceStore` (Zustand), `/workspace` full-screen Cesium viewer + graticule, Top-Left 4 HUD controls (`North`, `Zoom In`, `Zoom Out`, `Clear All`), `TOOLS` right dock + `FeatureCardShell`, `"See All"` new-tab link on `/`. | Build passes; `/workspace` renders globe, dock search/collapse, 2D/3D toggle, Home (India), Prev/Next 5 extents, and global HUD buttons. |
| **Phase 2: Layers & Map Tools** | `Layers Tree` (search, drag-reorder/group, visibility, zoom, opacity, GeoJSON import), `Draw & Selection` (all 13 2D + 5 3D shapes + edit), `Ruler Measurement` (conversions), `Perspective View`, `Map Snapshot`, `Exaggeration`, `Almanac`, `Small Map`, `Magnifier`. | Every MAP TOOLS & LAYERS feature works end-to-end; closing a card keeps entities/effects active; Reset clears cleanly. |
| **Phase 3: Terrain (3D-Only) & Visibility** | `Elevation & Slope` (k=1.3333 + graph), `Cut & Fill` (polygon/rect + observer + legend), `Contour` (Full DEM + Polygon + color), `Ballistic Trajectory`, `Point-to-Point LOS` (multi-target + re-pick observer), `Viewshed 360°`, `Range Ring`, `Radar Coverage`, `Radio Coverage`. | 2D mode disables Elevation/Ballistic/3D terrain tools; all 3D terrain & visibility tools compute accurately and clean up on Reset. |
| **Phase 4: Tactical Operational & Navigation + Polish** | `Military Symbol Selection` (plot/edit/save overlays), `Shortest Path`, `Routing`, `Place Search`, `Point Location`, full lint/typecheck/build verification & edge-case testing. | `npm run build` & `npm run lint` pass with zero errors; interactive verification of card-close persistence and Clear All. |
