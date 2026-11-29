import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, Crosshair, Layers, Eye, EyeOff } from 'lucide-react';

// Custom SVG Pin Creator for crisp, modern markers without broken icon assets
function createSvgIcon(color, glyph = '●', size = 30) {
  return L.divIcon({
    className: 'custom-map-marker',
    html: `
      <div style="
        position: relative;
        width: ${size}px;
        height: ${size}px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: ${color};
        color: #ffffff;
        font-weight: 700;
        font-size: 13px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        box-shadow: 0 3px 8px rgba(16,29,53,0.30);
        border: 2px solid #ffffff;
      ">
        <span style="transform: rotate(45deg); display: inline-block;">${glyph}</span>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  });
}

// Special Pulsating Red Marker for Active SOS Emergencies
function createPulsingEmergencyIcon(size = 32) {
  return L.divIcon({
    className: 'custom-pulsing-sos-marker',
    html: `
      <div style="position: relative; width: ${size}px; height: ${size}px; display: flex; align-items: center; justify-content: center;">
        <div style="
          position: absolute;
          width: ${size + 18}px;
          height: ${size + 18}px;
          border-radius: 50%;
          background: rgba(220, 38, 38, 0.4);
          animation: sos-pulse-ring 1.8s infinite ease-out;
        "></div>
        <div style="
          position: relative;
          width: ${size}px;
          height: ${size}px;
          background: #DC2626;
          color: #ffffff;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 11px;
          letter-spacing: 0.05em;
          border: 2px solid #ffffff;
          box-shadow: 0 4px 12px rgba(220, 38, 38, 0.5);
        ">
          SOS
        </div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

const icons = {
  blackspot: createSvgIcon('#DC2626', '!', 30),
  hazard: createSvgIcon('#D97706', '⚠', 28),
  emergency: createPulsingEmergencyIcon(32),
  resolved: createSvgIcon('#059669', '✓', 28),
  origin: createSvgIcon('#2563EB', 'A', 28),
  destination: createSvgIcon('#059669', 'B', 28),
  hospital: createSvgIcon('#2563EB', 'H', 28),
  user: createSvgIcon('#2563EB', '●', 26),
  default: createSvgIcon('#64748B', '📍', 26),
};

export default function SafeRoutesMap({
  height = '420px',
  center = [30.7333, 76.7794], // Chandigarh center
  zoom = 12,
  markers = [], // [{ lat, lng, title, type: 'blackspot'|'hazard'|'emergency'|'hospital', description, popupHtml }]
  routes = [], // [{ coordinates: [[lat, lng], ...], color: '#10b981', weight: 5, dashArray, label: 'Safest Route' }]
  onMapClick = null,
  interactive = true,
  selectedLocation = null,
  showLayerControls = true
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const userLocationLayerRef = useRef(null);

  const [activeLayers, setActiveLayers] = useState({
    blackspots: true,
    hazards: true,
    emergencies: true,
    hospitals: true,
    resolved: true
  });
  const [locatingUser, setLocatingUser] = useState(false);
  const [userCoords, setUserCoords] = useState(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: center,
        zoom: zoom,
        zoomControl: true,
        scrollWheelZoom: interactive,
      });

      // Official OpenStreetMap Tile Provider - Clean, verified, 100% Free, NO API Key watermark
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
        subdomains: ['a', 'b', 'c'],
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      userLocationLayerRef.current = L.layerGroup().addTo(map);

      if (onMapClick) {
        map.on('click', (e) => {
          onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
        });
      }

      mapInstanceRef.current = map;
    }
  }, [center, zoom, interactive, onMapClick]);

  // Update Markers & Routes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = layerGroupRef.current;
    if (!map || !layers) return;

    layers.clearLayers();
    const bounds = [];

    // Render Routes (Polylines)
    if (routes && routes.length > 0) {
      routes.forEach((route) => {
        if (!route.coordinates || route.coordinates.length < 2) return;
        const polyline = L.polyline(route.coordinates, {
          color: route.color || '#2563eb',
          weight: route.weight || 5,
          opacity: route.opacity || 0.85,
          dashArray: route.dashArray || null,
        }).addTo(layers);

        if (route.label) {
          polyline.bindTooltip(route.label, { sticky: true });
        }

        route.coordinates.forEach((pt) => bounds.push(pt));
      });
    }

    // Render Markers with Layer Filtering
    if (markers && markers.length > 0) {
      markers.forEach((m) => {
        if (!m.lat || !m.lng) return;

        // Apply layer filter
        if (m.type === 'blackspot' && !activeLayers.blackspots) return;
        if (m.type === 'hazard' && !activeLayers.hazards) return;
        if (m.type === 'emergency' && !activeLayers.emergencies) return;
        if (m.type === 'hospital' && !activeLayers.hospitals) return;
        if (m.type === 'resolved' && !activeLayers.resolved) return;

        const icon = icons[m.type] || icons.default;
        const marker = L.marker([m.lat, m.lng], { icon }).addTo(layers);

        const content = m.popupHtml || `
          <div style="font-family: system-ui, sans-serif; font-size: 12px; min-width: 170px; line-height: 1.45; color: #0f172a;">
            <strong style="font-size: 13px; color: #0f172a; display: block; margin-bottom: 4px;">${m.title || 'Location'}</strong>
            <div style="color: #475569; margin-bottom: 6px;">${m.description || ''}</div>
            ${m.badge ? `<span style="display:inline-block; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700; background: #eff6ff; color: #1d4ed8;">${m.badge}</span>` : ''}
          </div>
        `;
        marker.bindPopup(content);
        bounds.push([m.lat, m.lng]);
      });
    }

    // Render selected location pin if set
    if (selectedLocation && selectedLocation.lat && selectedLocation.lng) {
      const selIcon = createSvgIcon('#7c3aed', '★', 32);
      const selMarker = L.marker([selectedLocation.lat, selectedLocation.lng], { icon: selIcon }).addTo(layers);
      selMarker.bindPopup(`<b>Selected Coordinate</b><br/>Lat: ${selectedLocation.lat.toFixed(4)}, Lng: ${selectedLocation.lng.toFixed(4)}`).openPopup();
      bounds.push([selectedLocation.lat, selectedLocation.lng]);
    }

    // Auto-fit bounds if routes or multiple markers exist
    if (bounds.length > 1) {
      try {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      } catch {
        // Fallback
      }
    }
  }, [markers, routes, selectedLocation, activeLayers]);

  // Handle Geolocation
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        const { latitude, longitude, accuracy } = pos.coords;
        setUserCoords({ lat: latitude, lng: longitude });

        const map = mapInstanceRef.current;
        const uLayer = userLocationLayerRef.current;
        if (!map || !uLayer) return;

        uLayer.clearLayers();
        // Accuracy circle
        L.circle([latitude, longitude], {
          radius: Math.min(accuracy || 100, 300),
          color: '#3b82f6',
          fillColor: '#93c5fd',
          fillOpacity: 0.25,
          weight: 1
        }).addTo(uLayer);

        // User Marker
        const uMarker = L.marker([latitude, longitude], { icon: icons.user }).addTo(uLayer);
        uMarker.bindPopup('<b>Your Current Location</b><br/>GPS Accuracy: ±' + Math.round(accuracy) + 'm').openPopup();

        map.flyTo([latitude, longitude], 14, { duration: 1.2 });
      },
      (err) => {
        setLocatingUser(false);
        alert('Could not determine your GPS location. Please ensure location permissions are granted.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height, borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

      {/* GPS Locate Me Button */}
      <button
        onClick={handleLocateMe}
        disabled={locatingUser}
        title="Locate my position via GPS"
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          zIndex: 500,
          background: '#ffffff',
          color: '#0f172a',
          border: '1px solid #cbd5e1',
          borderRadius: '6px',
          padding: '8px 12px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '12px',
          fontWeight: 600
        }}
      >
        <Crosshair size={14} color="#2563eb" />
        <span>{locatingUser ? 'Locating...' : 'Locate Me'}</span>
      </button>

      {/* Bottom Filter & Legend Bar */}
      {showLayerControls && (
        <div style={{
          position: 'absolute',
          bottom: '12px',
          left: '12px',
          right: '12px',
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(8px)',
          padding: '8px 14px',
          borderRadius: '8px',
          boxShadow: '0 4px 14px rgba(16, 29, 53, 0.10)',
          fontSize: '11px',
          fontWeight: 600,
          color: '#17243A',
          zIndex: 500,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          border: '1px solid #E2E8F0'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <span style={{ color: '#64748B', fontWeight: 700, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Map Layers:
            </span>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={activeLayers.blackspots}
                onChange={(e) => setActiveLayers({ ...activeLayers, blackspots: e.target.checked })}
              />
              <span style={{ color: '#DC2626', fontSize: '13px' }}>●</span> Blackspots
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={activeLayers.hazards}
                onChange={(e) => setActiveLayers({ ...activeLayers, hazards: e.target.checked })}
              />
              <span style={{ color: '#D97706', fontSize: '13px' }}>●</span> Road Hazards
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={activeLayers.emergencies}
                onChange={(e) => setActiveLayers({ ...activeLayers, emergencies: e.target.checked })}
              />
              <span style={{ color: '#DC2626', fontSize: '13px' }}>●</span> Active SOS
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={activeLayers.hospitals}
                onChange={(e) => setActiveLayers({ ...activeLayers, hospitals: e.target.checked })}
              />
              <span style={{ color: '#2563EB', fontSize: '13px' }}>●</span> Hospitals
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={activeLayers.resolved}
                onChange={(e) => setActiveLayers({ ...activeLayers, resolved: e.target.checked })}
              />
              <span style={{ color: '#059669', fontSize: '13px' }}>●</span> Resolved
            </label>
          </div>

          <div style={{ color: '#64748B', fontSize: '10px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Chandigarh Command GIS</span>
            <span>•</span>
            <span>OpenStreetMap</span>
          </div>
        </div>
      )}
    </div>
  );
}
