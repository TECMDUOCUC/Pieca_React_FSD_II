import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const SANTIAGO = { lat: -33.4489, lng: -70.6693 };

const PIN_HTML = `
<svg viewBox="0 0 34 44" width="34" height="44">
  <path d="M17 2C9 2 3 8 3 16c0 10 14 26 14 26s14-16 14-26C31 8 25 2 17 2z"
        fill="#000" stroke="#fff" stroke-width="2.5"/>
  <circle cx="17" cy="16" r="5.5" fill="#fff"/>
</svg>`;

/**
 * Mapa Leaflet + OSM con pin arrastrable (sin imágenes de marker: divIcon SVG propio).
 * onPick(lat, lng) se dispara al montar (centro inicial), al arrastrar y al hacer click.
 * Si Leaflet falla, degrada a un aviso: la dirección/city manual siguen funcionando.
 */
export default function CheckoutMap({ onPick, target = null }) {
  const divRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onPickRef = useRef(onPick);
  const [failed, setFailed] = useState(false);
  onPickRef.current = onPick;

  useEffect(() => {
    let map = null;
    try {
      map = L.map(divRef.current, {
        center: [SANTIAGO.lat, SANTIAGO.lng],
        zoom: 12,
        scrollWheelZoom: false,
      });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      const icon = L.divIcon({ className: 'pieca-pin', html: PIN_HTML, iconSize: [34, 44], iconAnchor: [17, 42] });
      const marker = L.marker([SANTIAGO.lat, SANTIAGO.lng], { draggable: true, icon }).addTo(map);

      marker.on('dragend', () => {
        const p = marker.getLatLng();
        onPickRef.current?.(p.lat, p.lng);
      });
      map.on('click', (e) => {
        marker.setLatLng(e.latlng);
        onPickRef.current?.(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;
      markerRef.current = marker;
      setTimeout(() => map.invalidateSize(), 0);
      onPickRef.current?.(SANTIAGO.lat, SANTIAGO.lng); // detección inicial
    } catch {
      setFailed(true);
    }
    return () => { map?.remove(); mapRef.current = null; markerRef.current = null; };
  }, []);

  useEffect(() => {
    if (!target || !mapRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([target.lat, target.lng]);
    mapRef.current.setView([target.lat, target.lng], Math.max(mapRef.current.getZoom(), 14));
  }, [target]);

  if (failed) {
    return (
      <div className="checkout-map-fallback" style={{ height: 320 }}>
        <p className="mb-1"><strong>El mapa no se pudo cargar.</strong></p>
        <p className="mb-0">No hay problema: escribe tu dirección y ciudad manualmente abajo.</p>
      </div>
    );
  }

  return (
    <div
      ref={divRef}
      className="checkout-map"
      style={{ height: 320 }}
      role="application"
      aria-label="Mapa de despacho: arrastra el pin o haz click para elegir tu ubicación"
    />
  );
}