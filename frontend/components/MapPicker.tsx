"use client";

import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const DEFAULT_CENTER: [number, number] = [20.5937, 78.9629];
const DEFAULT_ZOOM = 5;

function createDefaultIcon() {
  return L.icon({
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41],
  });
}

function ClickHandler({ onClick, setLatLon }: { onClick?: (lat: number, lng: number) => void; setLatLon: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;
      onClick?.(lat, lng);
      setLatLon(lat, lng);
    },
  });
  return null;
}

export function MapPicker({
  lat,
  lon,
  onSelect,
  height = 300,
  readonly = false,
}: {
  lat?: number;
  lon?: number;
  onSelect: (lat: number, lon: number) => void;
  height?: number;
  readonly?: boolean;
}) {
  const [selectedLat, setSelectedLat] = useState<number | null>(lat ?? null);
  const [selectedLon, setSelectedLon] = useState<number | null>(lon ?? null);
  const [mapReady, setMapReady] = useState(false);
  const iconRef = useRef<L.Icon | null>(null);

  useEffect(() => {
    if (!iconRef.current) {
      iconRef.current = createDefaultIcon();
    }
  }, []);

  const handleClick = (clickedLat: number, clickedLon: number) => {
    setSelectedLat(clickedLat);
    setSelectedLon(clickedLon);
    onSelect(clickedLat, clickedLon);
  };

  useEffect(() => {
    if (lat !== undefined && lon !== undefined) {
      setSelectedLat(lat);
      setSelectedLon(lon);
    }
  }, [lat, lon]);

  const setLatLon = (lat: number, lng: number) => {
    setSelectedLat(lat);
    setSelectedLon(lng);
    onSelect(lat, lng);
  };

  if (!mapReady) {
    return (
      <div
        style={{ height, width: "100%", borderRadius: "8px", overflow: "hidden", border: "1px solid #ccc" }}
        onClick={() => setMapReady(true)}
        role="button"
        tabIndex={0}
        aria-label="Click to load interactive map"
      >
        <div
          style={{
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#e8f0f8",
            color: "#334",
            fontSize: "0.9rem",
          }}
        >
          Tap to load map and select location
        </div>
      </div>
    );
  }

  return (
    <MapContainer
      center={selectedLat && selectedLon ? [selectedLat, selectedLon] : DEFAULT_CENTER}
      zoom={selectedLat && selectedLon ? 13 : DEFAULT_ZOOM}
      scrollWheelZoom={!readonly}
      style={{ height, width: "100%", borderRadius: "8px" }}
      aria-label={readonly ? "Map showing bundle location" : "Tap map to set location"}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {selectedLat !== null && selectedLon !== null && (
        <Marker position={[selectedLat, selectedLon]} icon={iconRef.current!}>
          <Popup>
            Lat: {selectedLat.toFixed(6)}, Lon: {selectedLon.toFixed(6)}
          </Popup>
        </Marker>
      )}
      {!readonly && <ClickHandler onClick={handleClick} setLatLon={setLatLon} />}
    </MapContainer>
  );
}