"use client";

import { useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L, { DivIcon } from "leaflet";
import type { Bundle } from "@/services/api";

const DEFAULT_CENTER: [number, number] = [20.5937, 78.9629];
const DEFAULT_ZOOM = 5;

function createTempIcon(color: string): DivIcon {
  return L.divIcon({
    className: "custom-marker",
    html: `<div style="
      background: ${color};
      width: 28px;
      height: 28px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      border: 3px solid white;
      box-shadow: 0 2px 6px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 12px;
      font-weight: bold;
    ">🧣</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -28],
  });
}

function AutoBounds({ bundles }: { bundles: Bundle[] }) {
  const map = useMap();
  useEffect(() => {
    const coords = bundles
      .filter((b) => b.lat !== undefined && b.lon !== undefined)
      .map((b) => [b.lat!, b.lon!] as [number, number]);
    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    }
  }, [bundles, map]);
  return null;
}

interface MapViewProps {
  bundles: Bundle[];
  onClaim: (bundle: Bundle) => void;
  volunteerName: string;
  busyId: string | null;
}

export function MapView({ bundles, onClaim, volunteerName, busyId }: MapViewProps) {
  const iconCache = useRef<Map<string, DivIcon>>(new Map());

  const openBundles = bundles.filter((b) => b.status === "OPEN" && b.lat !== undefined && b.lon !== undefined);

  const getTempColor = (temp?: number): string => {
    if (temp === undefined) return "#6b7280";
    if (temp <= 0) return "#dc2626";
    if (temp <= 5) return "#ef4444";
    if (temp <= 10) return "#f97316";
    if (temp <= 15) return "#eab308";
    return "#22c55e";
  };

  const handleClaim = (bundle: Bundle) => {
    if (!volunteerName.trim()) return;
    onClaim(bundle);
  };

  return (
    <div style={{ position: "relative", height: 400, borderRadius: "8px", overflow: "hidden", border: "1px solid #ccc" }}>
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom={true}
        style={{ height: "100%", width: "100%" }}
        aria-label="Map showing open blanket needs"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <AutoBounds bundles={openBundles} />
        {openBundles.map((bundle) => {
          const color = getTempColor(bundle.minTempC);
          let icon = iconCache.current.get(color);
          if (!icon) {
            icon = createTempIcon(color);
            iconCache.current.set(color, icon);
          }
          return (
            <Marker key={bundle.id} position={[bundle.lat!, bundle.lon!]} icon={icon}>
              <Popup>
                <div style={{ minWidth: 200, padding: "8px" }}>
                  <h4 style={{ margin: "0 0 8px 0", fontSize: "1rem" }}>{bundle.shelterName}</h4>
                  <p style={{ margin: "4px 0", fontSize: "0.85rem" }}>{bundle.area}</p>
                  <p style={{ margin: "4px 0", fontSize: "0.85rem" }}>{bundle.description}</p>
                  {bundle.minTempC !== undefined && (
                    <p style={{ margin: "4px 0", fontSize: "0.85rem", fontWeight: 600 }}>
                      Tonight's low: {bundle.minTempC.toFixed(1)}°C
                    </p>
                  )}
                  <div style={{ marginTop: "8px", display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      style={{
                        padding: "6px 12px",
                        background: "#2563eb",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: busyId === bundle.id ? "not-allowed" : "pointer",
                        opacity: busyId === bundle.id ? 0.7 : 1,
                      }}
                      disabled={busyId === bundle.id}
                      onClick={() => handleClaim(bundle)}
                    >
                      {busyId === bundle.id ? "Claiming…" : "Claim bundle"}
                    </button>
                    {!volunteerName.trim() && (
                      <span style={{ fontSize: "0.75rem", color: "#666" }}>Set your name above first</span>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}