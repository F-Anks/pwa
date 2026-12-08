# GeoPWA UTXJ — Práctica Guiada Semana 13: Acceso al Dispositivo en PWA

**Asignatura:** Aplicaciones Web Progresivas (IDGS 10° · Semana 13 · Unidad II · Laboratorio 1)  
**Institución:** Universidad Tecnológica de Xicotepec de Juárez (UTXJ)  
**Docente:** Cupertino Luna Trejo

---

## Estructura del Proyecto

```text
pwa-geolocalizacion/
├── index.html      # Interfaz principal, Leaflet.js y paneles de control
├── styles.css      # Estilos responsivos (paleta institucional teal/slate/naranja)
├── app.js          # Geolocation API, Permissions API, Leaflet, watchPosition y Vibration API
├── sw.js           # Service Worker (caché geopwa-v1 del App Shell y respaldo de recursos)
├── manifest.json   # Manifiesto Web App (GeoPWA UTXJ, standalone, #0d9488)
├── icon-192.png    # Ícono PWA 192x192 px
├── icon-512.png    # Ícono PWA 512x512 px
└── README.md       # Guía de ejecución y verificación
```

---

## Funcionalidades Implementadas

1. **Manifest + Service Worker (`manifest.json`, `sw.js`):**
   - Configurados en la raíz del proyecto para habilitar la instalación (`display: "standalone"`) y el almacenamiento en caché del cascarón (`geopwa-v1`).
2. **Geolocation API (`getCurrentPosition`):**
   - Valida `'geolocation' in navigator`, extrae `latitude`, `longitude`, `accuracy` y `speed`, y actualiza el mapa interactivo de **Leaflet.js** sin re-inicializar el contenedor `#mapa`.
3. **Gestión de Permisos y Errores (Paso 6):**
   - Monitorea `navigator.permissions.query({ name: 'geolocation' })`.
   - Manejo específico de códigos `PERMISSION_DENIED (1)`, `POSITION_UNAVAILABLE (2)` y `TIMEOUT (3)`.
   - Controles configurables para `enableHighAccuracy`, `timeout` y `maximumAge`.
4. **Reto de Ampliación (`watchPosition()` + `Vibration API`):**
   - Rastreo continuo con `watchPosition()` / `clearWatch()`, trazado de recorrido (`L.polyline`) y cálculo de distancia recorrida.
   - Selección de destino (clic en el mapa, presets rápidos o coordenadas manuales) con geocerca configurable en metros.
   - Detección automática de llegada al destino + **botón de vibración háptica** (`navigator.vibrate`) con respaldo visual en equipos de escritorio.

---

## Cómo Ejecutar Localmente (Contexto Seguro)

La `Geolocation API` y el `Service Worker` **requieren** ejecutarse bajo `localhost` o `HTTPS` (no abrir con doble clic `file://`).

### Opción A — Visual Studio Code (Live Server)
1. Abre la carpeta `pwa-geolocalizacion` en VS Code.
2. Haz clic derecho sobre `index.html` → **Open with Live Server**.

### Opción B — Servidor HTTP con Python
```bash
cd pwa-geolocalizacion
python -m http.server 8080
```
Abre `http://localhost:8080` en Google Chrome o Microsoft Edge.

---

## Simulación y Pruebas en Chrome DevTools (Paso 8)

1. Abre `http://localhost:8080` y concede el permiso de ubicación cuando lo solicite el navegador.
2. Presiona **F12** → menú `⋮` → **More tools** → **Sensors**.
3. En **Location**, selecciona una ciudad o elige **Other...** para ingresar coordenadas manuales (por ejemplo, `20.2817`, `-97.9597` para UTXJ Xicotepec).
4. Pulsa **Obtener Ubicación** para comprobar el marcador y el círculo de precisión.
5. Activa **Iniciar Rastreo (watchPosition)**, fija un destino en el mapa y modifica las coordenadas en **Sensors** acercándote al destino:
   - Verás trazarse el recorrido en tiempo real y disminuir la distancia.
   - Al entrar dentro del radio de llegada se activará la alerta de destino y la llamada a `navigator.vibrate()` (y el botón **Vibrar Dispositivo**).
6. En **Application > Manifest** y **Application > Service Workers**, verifica que `GeoPWA UTXJ` y `sw.js` (`geopwa-v1`) estén activos sin errores.
