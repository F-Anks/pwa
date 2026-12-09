'use strict';

/**
 * GeoPWA UTXJ — Práctica Guiada Semana 13: Acceso al Dispositivo en PWA
 * Implementa:
 *  - Geolocation API (getCurrentPosition + watchPosition + opciones de precisión)
 *  - Manejo completo de permisos (Permissions API) y errores (códigos 1, 2, 3)
 *  - Mapa interactivo con Leaflet.js + OpenStreetMap (sin re-inicialización duplicada)
 *  - Reto de ampliación: rastreo continuo con rastro en mapa + destino + Vibration API
 *  - Registro de Service Worker (sw.js) e instalación PWA (beforeinstallprompt)
 */

const PRESETS = {
  utxj: { name: 'UTXJ Campus Xicotepec', lat: 20.2817, lng: -97.9597 },
  cdmx: { name: 'Zócalo CDMX', lat: 19.432608, lng: -99.133209 }
};

const DEFAULT_VIEW = { lat: 20.2817, lng: -97.9597, zoom: 13 };

const state = {
  map: null,
  userMarker: null,
  accuracyCircle: null,
  trailPolyline: null,
  trailCoords: [],
  totalTraveledMeters: 0,
  updateCount: 0,
  watchId: null,
  lastCoords: null,
  destination: null,
  destMarker: null,
  destCircle: null,
  routeLine: null,
  hasArrived: false,
  deferredInstallPrompt: null
};

const el = {
  btnUbicar: document.getElementById('btn-ubicar'),
  btnRastrear: document.getElementById('btn-rastrear'),
  btnRastrearLabel: document.getElementById('btn-rastrear-label'),
  btnCentrar: document.getElementById('btn-centrar'),
  btnLimpiarRuta: document.getElementById('btn-limpiar-ruta'),
  btnInstalar: document.getElementById('btn-instalar'),
  btnVibrar: document.getElementById('btn-vibrar'),
  btnVibrarText: document.getElementById('btn-vibrar-text'),
  btnQuitarDestino: document.getElementById('btn-quitar-destino'),
  coordenadas: document.getElementById('coordenadas'),
  estadoGeo: document.getElementById('estado-geo'),
  watchIndicator: document.getElementById('watch-indicator'),
  metricAccuracy: document.getElementById('metric-accuracy'),
  metricSpeed: document.getElementById('metric-speed'),
  metricUpdates: document.getElementById('metric-updates'),
  metricTraveled: document.getElementById('metric-traveled'),
  lastUpdated: document.getElementById('last-updated'),
  optHighAccuracy: document.getElementById('opt-high-accuracy'),
  optTimeout: document.getElementById('opt-timeout'),
  optMaxAge: document.getElementById('opt-max-age'),
  formDestino: document.getElementById('form-destino'),
  destLat: document.getElementById('dest-lat'),
  destLng: document.getElementById('dest-lng'),
  destRadio: document.getElementById('dest-radio'),
  distanciaDestino: document.getElementById('distancia-destino'),
  estadoLlegada: document.getElementById('estado-llegada'),
  alertaLlegada: document.getElementById('alerta-llegada'),
  estadoVibracion: document.getElementById('estado-vibracion'),
  cardDestino: document.getElementById('card-destino'),
  badgeContext: document.getElementById('badge-context'),
  badgeContextText: document.getElementById('badge-context-text'),
  badgePerm: document.getElementById('badge-perm'),
  badgePermText: document.getElementById('badge-perm-text'),
  badgeSw: document.getElementById('badge-sw'),
  badgeSwText: document.getElementById('badge-sw-text'),
  badgeNet: document.getElementById('badge-net'),
  badgeNetText: document.getElementById('badge-net-text'),
  badgeVibrate: document.getElementById('badge-vibrate')
};

/* ==========================================================================
   Utilidades geográficas y formato
   ========================================================================== */

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatearDistancia(metros) {
  if (!Number.isFinite(metros)) return '--';
  if (metros < 1000) return `${Math.round(metros)} m`;
  return `${(metros / 1000).toFixed(2)} km`;
}

function setPill(pillEl, textEl, variant, label) {
  pillEl.classList.remove('pill-ok', 'pill-warn', 'pill-err', 'pill-neutral');
  pillEl.classList.add(variant);
  textEl.textContent = label;
}

function mostrarEstadoGeo(tipo, mensaje) {
  el.estadoGeo.classList.remove('feedback-info', 'feedback-ok', 'feedback-warn', 'feedback-err');
  el.estadoGeo.classList.add(`feedback-${tipo}`);
  el.estadoGeo.textContent = mensaje;
}

function obtenerOpcionesGeolocalizacion() {
  const timeoutVal = Number.parseInt(el.optTimeout.value, 10);
  const maxAgeVal = Number.parseInt(el.optMaxAge.value, 10);
  return {
    enableHighAccuracy: el.optHighAccuracy.checked,
    timeout: Number.isFinite(timeoutVal) && timeoutVal >= 1000 ? timeoutVal : 15000,
    maximumAge: Number.isFinite(maxAgeVal) && maxAgeVal >= 0 ? maxAgeVal : 0
  };
}

/* ==========================================================================
   Paso 5: Inicialización del Mapa (Leaflet.js + OpenStreetMap)
   ========================================================================== */

function inicializarMapa() {
  if (typeof L === 'undefined') {
    mostrarEstadoGeo(
      'err',
      'No se pudo cargar Leaflet.js. Verifica tu conexión a internet para descargar la librería del mapa.'
    );
    return;
  }

  if (state.map) return;

  state.map = L.map('mapa', {
    zoomControl: true
  }).setView([DEFAULT_VIEW.lat, DEFAULT_VIEW.lng], DEFAULT_VIEW.zoom);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(state.map);

  state.trailPolyline = L.polyline([], {
    color: '#0f766e',
    weight: 4,
    opacity: 0.85
  }).addTo(state.map);

  // Permitir fijar un destino haciendo clic directamente en el mapa
  state.map.on('click', (event) => {
    const { lat, lng } = event.latlng;
    fijarDestino(lat, lng, obtenerRadioDestino(), 'Punto seleccionado en mapa');
  });
}

function crearIconoActual() {
  return L.divIcon({
    className: 'custom-pin',
    html: '<div class="pin-current"></div>',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -12]
  });
}

function crearIconoDestino() {
  return L.divIcon({
    className: 'custom-pin',
    html: '<div class="pin-dest"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 22],
    popupAnchor: [0, -22]
  });
}

/* ==========================================================================
   Pasos 4, 5 y 6: Geolocation API (getCurrentPosition, errores y watchPosition)
   ========================================================================== */

function validarSoporteGeolocalizacion() {
  if (!('geolocation' in navigator)) {
    mostrarEstadoGeo(
      'err',
      'Tu navegador no soporta la Geolocation API (navigator.geolocation no está disponible).'
    );
    return false;
  }
  return true;
}

function procesarPosicion(pos, desdeRastreo = false) {
  const { latitude, longitude, accuracy, speed } = pos.coords;

  // Actualizar distancia recorrida si ya existía una lectura previa
  if (state.lastCoords) {
    const salto = calcularDistanciaMetros(
      state.lastCoords.latitude,
      state.lastCoords.longitude,
      latitude,
      longitude
    );
    if (salto >= 1) {
      state.totalTraveledMeters += salto;
    }
  }

  state.lastCoords = { latitude, longitude, accuracy };
  state.updateCount += 1;

  // Mostrar coordenadas en la interfaz (ID requerido: #coordenadas)
  el.coordenadas.textContent = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  el.metricAccuracy.textContent = Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : '--';
  el.metricSpeed.textContent =
    speed !== null && Number.isFinite(speed) ? `${(speed * 3.6).toFixed(1)} km/h` : '0.0 km/h';
  el.metricUpdates.textContent = String(state.updateCount);
  el.metricTraveled.textContent = formatearDistancia(state.totalTraveledMeters);

  const hora = new Date(pos.timestamp || Date.now()).toLocaleTimeString('es-MX');
  el.lastUpdated.textContent = `Última lectura: ${hora}`;

  el.btnCentrar.disabled = false;

  // Actualizar mapa sin re-inicializar L.map('mapa')
  if (state.map) {
    const latLng = [latitude, longitude];
    const zoomObjetivo = Math.max(state.map.getZoom(), 16);

    if (!state.userMarker) {
      state.map.setView(latLng, 16);
      state.userMarker = L.marker(latLng, { icon: crearIconoActual() })
        .addTo(state.map)
        .bindPopup('Ubicación actual')
        .openPopup();
    } else {
      state.userMarker
        .setLatLng(latLng)
        .setPopupContent(
          `Ubicación actual<br>${latitude.toFixed(6)}, ${longitude.toFixed(6)} (±${Math.round(
            accuracy || 0
          )} m)`
        );
      state.map.setView(latLng, zoomObjetivo, { animate: true });
    }

    if (Number.isFinite(accuracy) && accuracy > 0) {
      if (!state.accuracyCircle) {
        state.accuracyCircle = L.circle(latLng, {
          radius: accuracy,
          color: '#0d9488',
          fillColor: '#14b8a6',
          fillOpacity: 0.14,
          weight: 1.5
        }).addTo(state.map);
      } else {
        state.accuracyCircle.setLatLng(latLng).setRadius(accuracy);
      }
    }

    // Registrar punto en la polilínea cuando hay rastreo continuo o movimiento
    if (desdeRastreo || state.trailCoords.length > 0) {
      state.trailCoords.push(latLng);
      state.trailPolyline.setLatLngs(state.trailCoords);
      el.btnLimpiarRuta.disabled = false;
    }
  }

  mostrarEstadoGeo(
    'ok',
    desdeRastreo
      ? `Rastreo continuo activo (lectura #${state.updateCount}). Precisión aproximada: ±${Math.round(
          accuracy || 0
        )} m.`
      : `Ubicación obtenida correctamente (±${Math.round(accuracy || 0)} m).`
  );

  actualizarEvaluacionDestino();
}

// Paso 6: Gestión de permisos y códigos de error comunes (1, 2, 3)
function manejarErrorGeolocalizacion(err) {
  let mensaje = `Error de geolocalización: ${err.message || 'desconocido'}.`;

  switch (err.code) {
    case 1: // PERMISSION_DENIED
      mensaje =
        'PERMISSION_DENIED (1): Permiso de ubicación rechazado. Habilita el acceso al GPS en el navegador y en la configuración del sistema operativo.';
      setPill(el.badgePerm, el.badgePermText, 'pill-err', 'GPS: Denegado');
      break;
    case 2: // POSITION_UNAVAILABLE
      mensaje =
        'POSITION_UNAVAILABLE (2): No fue posible determinar la ubicación. Verifica la señal GPS, Wi-Fi o prueba emular coordenadas en DevTools > Sensors.';
      break;
    case 3: // TIMEOUT
      mensaje =
        'TIMEOUT (3): Se agotó el tiempo máximo de espera (timeout). Aumenta el límite en "Opciones de precisión" o reintenta.';
      break;
    default:
      break;
  }

  mostrarEstadoGeo('err', mensaje);
  detenerRastreoSiActivo();
}

// Paso 5: Lógica principal al pulsar #btn-ubicar (getCurrentPosition -> #coordenadas + mapa Leaflet)
function solicitarUbicacionUnica() {
  if (!validarSoporteGeolocalizacion()) return;

  const opciones = obtenerOpcionesGeolocalizacion();
  mostrarEstadoGeo('info', 'Solicitando coordenadas actuales al dispositivo...');

  navigator.geolocation.getCurrentPosition(
    (pos) => procesarPosicion(pos, false),
    manejarErrorGeolocalizacion,
    opciones
  );
}

function detenerRastreoSiActivo() {
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  el.btnRastrear.classList.remove('is-tracking');
  el.btnRastrear.setAttribute('aria-pressed', 'false');
  el.btnRastrearLabel.textContent = 'Iniciar Rastreo (watchPosition)';
  el.watchIndicator.classList.add('hidden');
}

function alternarRastreoContinuo() {
  if (!validarSoporteGeolocalizacion()) return;

  if (state.watchId !== null) {
    detenerRastreoSiActivo();
    mostrarEstadoGeo('warn', 'Rastreo continuo detenido mediante clearWatch().');
    return;
  }

  const opciones = obtenerOpcionesGeolocalizacion();
  mostrarEstadoGeo(
    'info',
    'Iniciando rastreo continuo con watchPosition()... Cambia tus coordenadas en movimiento o en DevTools > Sensors.'
  );

  // Si ya hay una última posición, iniciamos el trazo desde ahí
  if (state.lastCoords && state.trailCoords.length === 0) {
    state.trailCoords.push([state.lastCoords.latitude, state.lastCoords.longitude]);
    state.trailPolyline.setLatLngs(state.trailCoords);
    el.btnLimpiarRuta.disabled = false;
  }

  state.watchId = navigator.geolocation.watchPosition(
    (pos) => procesarPosicion(pos, true),
    manejarErrorGeolocalizacion,
    opciones
  );

  el.btnRastrear.classList.add('is-tracking');
  el.btnRastrear.setAttribute('aria-pressed', 'true');
  el.btnRastrearLabel.textContent = 'Detener Rastreo (clearWatch)';
  el.watchIndicator.classList.remove('hidden');
}

/* ==========================================================================
   Reto de Ampliación: Destino + Geocerca + Vibration API
   ========================================================================== */

function obtenerRadioDestino() {
  const val = Number.parseFloat(el.destRadio.value);
  return Number.isFinite(val) && val >= 5 ? val : 50;
}

function fijarDestino(lat, lng, radio, etiqueta = 'Destino configurado') {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    el.estadoVibracion.textContent = 'Ingresa coordenadas válidas (latitud entre -90 y 90, longitud entre -180 y 180).';
    return;
  }

  state.destination = { lat, lng, radio, etiqueta };
  state.hasArrived = false;

  el.destLat.value = lat.toFixed(6);
  el.destLng.value = lng.toFixed(6);
  el.destRadio.value = String(Math.round(radio));
  el.btnQuitarDestino.disabled = false;

  if (state.map) {
    const destLatLng = [lat, lng];

    if (!state.destMarker) {
      state.destMarker = L.marker(destLatLng, { icon: crearIconoDestino() })
        .addTo(state.map)
        .bindPopup(`${etiqueta} (radio ${Math.round(radio)} m)`);
    } else {
      state.destMarker
        .setLatLng(destLatLng)
        .setPopupContent(`${etiqueta} (radio ${Math.round(radio)} m)`);
    }

    if (!state.destCircle) {
      state.destCircle = L.circle(destLatLng, {
        radius: radio,
        color: '#ea580c',
        fillColor: '#fb923c',
        fillOpacity: 0.18,
        weight: 2,
        dashArray: '6 4'
      }).addTo(state.map);
    } else {
      state.destCircle.setLatLng(destLatLng).setRadius(radio);
    }

    if (!state.lastCoords) {
      state.map.setView(destLatLng, 15, { animate: true });
    }
  }

  actualizarEvaluacionDestino();
}

function quitarDestino() {
  state.destination = null;
  state.hasArrived = false;

  if (state.map) {
    if (state.destMarker) {
      state.map.removeLayer(state.destMarker);
      state.destMarker = null;
    }
    if (state.destCircle) {
      state.map.removeLayer(state.destCircle);
      state.destCircle = null;
    }
    if (state.routeLine) {
      state.map.removeLayer(state.routeLine);
      state.routeLine = null;
    }
  }

  el.destLat.value = '';
  el.destLng.value = '';
  el.btnQuitarDestino.disabled = true;
  el.distanciaDestino.textContent = 'Sin destino asignado';
  el.estadoLlegada.className = 'arrival-pill arrival-idle';
  el.estadoLlegada.textContent = 'En espera';
  el.alertaLlegada.classList.add('hidden');
  el.btnVibrar.classList.remove('arrived-highlight');
  el.btnVibrarText.textContent = 'Vibrar Dispositivo (Probar / Alerta de Llegada)';
  el.estadoVibracion.textContent = '';
}

function actualizarEvaluacionDestino() {
  if (!state.destination) return;

  if (!state.lastCoords) {
    el.distanciaDestino.textContent = 'Obtén tu ubicación para calcular';
    el.estadoLlegada.className = 'arrival-pill arrival-idle';
    el.estadoLlegada.textContent = 'Sin GPS aún';
    return;
  }

  const dist = calcularDistanciaMetros(
    state.lastCoords.latitude,
    state.lastCoords.longitude,
    state.destination.lat,
    state.destination.lng
  );

  el.distanciaDestino.textContent = formatearDistancia(dist);

  // Línea directa entre posición actual y destino
  if (state.map) {
    const puntos = [
      [state.lastCoords.latitude, state.lastCoords.longitude],
      [state.destination.lat, state.destination.lng]
    ];
    if (!state.routeLine) {
      state.routeLine = L.polyline(puntos, {
        color: '#ea580c',
        weight: 2.5,
        dashArray: '6 8',
        opacity: 0.85
      }).addTo(state.map);
    } else {
      state.routeLine.setLatLngs(puntos);
    }
  }

  const llegoAhora = dist <= state.destination.radio;

  if (llegoAhora) {
    el.estadoLlegada.className = 'arrival-pill arrival-ok';
    el.estadoLlegada.textContent = '¡En destino!';
    el.alertaLlegada.classList.remove('hidden');
    el.btnVibrar.classList.add('arrived-highlight');
    el.btnVibrarText.textContent = '¡Destino Alcanzado! Activar Vibración';

    if (!state.hasArrived) {
      state.hasArrived = true;
      activarVibracion('llegada');
    }
  } else {
    state.hasArrived = false;
    el.estadoLlegada.className = 'arrival-pill arrival-far';
    el.estadoLlegada.textContent = `A ${formatearDistancia(dist)}`;
    el.alertaLlegada.classList.add('hidden');
    el.btnVibrar.classList.remove('arrived-highlight');
    el.btnVibrarText.textContent = 'Vibrar Dispositivo (Probar / Alerta de Llegada)';
  }
}

function activarVibracion(motivo = 'manual') {
  const patron = motivo === 'llegada' ? [250, 100, 250, 100, 450] : [180, 80, 180];

  // Retroalimentación visual equivalente para equipos de escritorio sin motor háptico
  el.cardDestino.classList.remove('haptic-shake');
  void el.cardDestino.offsetWidth;
  el.cardDestino.classList.add('haptic-shake');

  const soportaApi = 'vibrate' in navigator && typeof navigator.vibrate === 'function';
  if (!soportaApi) {
    el.estadoVibracion.textContent =
      'Vibration API no soportada en este navegador (común en iOS/escritorio). Se ejecutó alerta háptica visual.';
    return;
  }

  let ejecutado = false;
  try {
    ejecutado = navigator.vibrate(patron);
  } catch (_err) {
    ejecutado = false;
  }

  const prefijo = motivo === 'llegada' ? 'Llegada detectada: ' : 'Prueba manual: ';
  if (ejecutado) {
    el.estadoVibracion.textContent = `${prefijo}navigator.vibrate([${patron.join(
      ', '
    )}]) enviado correctamente (la vibración física se siente en dispositivos móviles compatibles).`;
  } else {
    el.estadoVibracion.textContent = `${prefijo}el navegador requirió interacción directa del usuario para vibrar; pulsa el botón de vibración.`;
  }
}

/* ==========================================================================
   Diagnóstico de Entorno, Permisos y Service Worker
   ========================================================================== */

function verificarEntorno() {
  // 1. Contexto seguro (HTTPS o localhost)
  if (window.isSecureContext) {
    setPill(el.badgeContext, el.badgeContextText, 'pill-ok', 'Contexto Seguro');
  } else {
    setPill(el.badgeContext, el.badgeContextText, 'pill-err', 'Requiere HTTPS/localhost');
    mostrarEstadoGeo(
      'warn',
      'Ejecución fuera de contexto seguro. Abre la PWA desde localhost (Live Server o servidor HTTP local) o HTTPS para habilitar GPS y Service Worker.'
    );
  }

  // 2. Conectividad inicial y eventos online/offline
  const actualizarRed = () => {
    if (navigator.onLine) {
      setPill(el.badgeNet, el.badgeNetText, 'pill-ok', 'Online');
    } else {
      setPill(el.badgeNet, el.badgeNetText, 'pill-warn', 'Offline (App Shell)');
    }
  };
  actualizarRed();
  window.addEventListener('online', actualizarRed);
  window.addEventListener('offline', actualizarRed);

  // 3. Soporte Vibration API
  if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
    el.badgeVibrate.textContent = 'Vibration API lista';
  } else {
    el.badgeVibrate.textContent = 'Solo alerta visual';
  }

  // 4. Permissions API para geolocalización
  if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((permStatus) => {
        const reflejarEstado = () => {
          if (permStatus.state === 'granted') {
            setPill(el.badgePerm, el.badgePermText, 'pill-ok', 'GPS: Concedido');
          } else if (permStatus.state === 'denied') {
            setPill(el.badgePerm, el.badgePermText, 'pill-err', 'GPS: Denegado');
          } else {
            setPill(el.badgePerm, el.badgePermText, 'pill-warn', 'GPS: Preguntar');
          }
        };
        reflejarEstado();
        permStatus.addEventListener('change', reflejarEstado);
      })
      .catch(() => {
        setPill(el.badgePerm, el.badgePermText, 'pill-neutral', 'GPS: Bajo demanda');
      });
  } else {
    setPill(el.badgePerm, el.badgePermText, 'pill-neutral', 'GPS: Bajo demanda');
  }
}

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    setPill(el.badgeSw, el.badgeSwText, 'pill-warn', 'SW: No soportado');
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        const activo = Boolean(reg.active || navigator.serviceWorker.controller);
        setPill(
          el.badgeSw,
          el.badgeSwText,
          'pill-ok',
          activo ? 'SW: geopwa-v1 activo' : 'SW: geopwa-v1 registrado'
        );
      })
      .catch(() => {
        setPill(el.badgeSw, el.badgeSwText, 'pill-err', 'SW: Error de registro');
      });
  });
}

function configurarInstalacionPWA() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    el.btnInstalar.classList.remove('hidden');
  });

  el.btnInstalar.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    el.btnInstalar.classList.add('hidden');
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    el.btnInstalar.classList.add('hidden');
  });
}

/* ==========================================================================
   Eventos de Interfaz
   ========================================================================== */

function enlazarEventos() {
  el.btnUbicar.addEventListener('click', solicitarUbicacionUnica);
  el.btnRastrear.addEventListener('click', alternarRastreoContinuo);

  el.btnCentrar.addEventListener('click', () => {
    if (state.map && state.lastCoords) {
      state.map.setView([state.lastCoords.latitude, state.lastCoords.longitude], 16, {
        animate: true
      });
      if (state.userMarker) state.userMarker.openPopup();
    }
  });

  el.btnLimpiarRuta.addEventListener('click', () => {
    state.trailCoords = state.lastCoords
      ? [[state.lastCoords.latitude, state.lastCoords.longitude]]
      : [];
    state.totalTraveledMeters = 0;
    if (state.trailPolyline) state.trailPolyline.setLatLngs(state.trailCoords);
    el.metricTraveled.textContent = '0 m';
    el.btnLimpiarRuta.disabled = true;
  });

  el.formDestino.addEventListener('submit', (event) => {
    event.preventDefault();
    const lat = Number.parseFloat(el.destLat.value);
    const lng = Number.parseFloat(el.destLng.value);
    const radio = obtenerRadioDestino();
    fijarDestino(lat, lng, radio, 'Destino personalizado');
  });

  el.btnQuitarDestino.addEventListener('click', quitarDestino);

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tipo = btn.getAttribute('data-preset');
      const radio = obtenerRadioDestino();

      if (tipo === 'actual') {
        if (!state.lastCoords) {
          el.estadoVibracion.textContent =
            'Primero pulsa "Obtener Ubicación" para usar tu posición actual como destino.';
          return;
        }
        fijarDestino(
          state.lastCoords.latitude,
          state.lastCoords.longitude,
          radio,
          'Destino en ubicación actual'
        );
        return;
      }

      const preset = PRESETS[tipo];
      if (preset) {
        fijarDestino(preset.lat, preset.lng, radio, preset.name);
      }
    });
  });

  el.btnVibrar.addEventListener('click', () => {
    activarVibracion(state.hasArrived ? 'llegada' : 'manual');
  });
}

/* ==========================================================================
   Arranque
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  verificarEntorno();
  inicializarMapa();
  enlazarEventos();
  configurarInstalacionPWA();
  registrarServiceWorker();
});
