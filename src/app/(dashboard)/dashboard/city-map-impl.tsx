"use client";

import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import L from "leaflet";
import { MapPin, Phone, Mail } from "lucide-react";

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const number = new Intl.NumberFormat("es-MX");

// Escala de volumen: cian → índigo → tinta, la misma rampa que el resto del panel.
const CLUSTER_COLORS: Record<string, string> = {
  small: "#0DAAC9",
  medium: "#394DD0",
  large: "#1E2B7A",
};

function CityMarker({ city, total, withPhone, withEmail, country }: {
  city: string;
  country: string;
  total: number;
  withPhone: number;
  withEmail: number;
}) {
  const phonePct = total > 0 ? Math.round((withPhone / total) * 100) : 0;
  const emailPct = total > 0 ? Math.round((withEmail / total) * 100) : 0;
  const countryName = country === "US" ? "EE. UU." : country === "CA" ? "Canadá" : country === "GB" ? "Reino Unido" : country === "ES" ? "España" : country;

  return (
    <Popup maxWidth={280} minWidth={220}>
      <div className="p-1 font-sans">
        <div className="mb-2 flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          <div>
            <p className="text-sm font-semibold">{city}</p>
            <p className="text-2xs text-muted-foreground">{countryName}</p>
          </div>
        </div>
        <div className="grid gap-1.5 border-t border-border pt-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Leads totales</span>
            <span className="font-mono font-semibold">{number.format(total)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Phone className="h-3 w-3 text-success" />
            <span className="text-muted-foreground">Con teléfono</span>
            <span className="ml-auto font-mono font-semibold">{number.format(withPhone)} <span className="font-normal text-muted-foreground">({phonePct}%)</span></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Mail className="h-3 w-3 text-warning" />
            <span className="text-muted-foreground">Con email</span>
            <span className="ml-auto font-mono font-semibold">{number.format(withEmail)} <span className="font-normal text-muted-foreground">({emailPct}%)</span></span>
          </div>
        </div>
      </div>
    </Popup>
  );
}

export function CityMapImpl({ cities }: { cities: Array<{
  city: string;
  country: string;
  lat: number;
  lon: number;
  total: number;
  withPhone: number;
  withEmail: number;
}> }) {
  return (
    <MapContainer
      center={[35, -80]}
      zoom={3}
      scrollWheelZoom={false}
      className="h-[420px] w-full rounded-xl"
      style={{ minHeight: "420px" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <MarkerClusterGroup
        chunkedLoading
        maxClusterRadius={60}
        spiderfyOnMaxZoom={true}
        showCoverageOnHover={false}
        zoomToBoundsOnClick={true}
        iconCreateFunction={(cluster: any) => {
          const count = cluster.getChildCount();
          let size = "small";
          if (count >= 100) size = "large";
          else if (count >= 20) size = "medium";
          const color = CLUSTER_COLORS[size];
          return L.divIcon({
            html: `<div style="background:${color};border:2px solid rgba(255,255,255,0.3);border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.3)">${count}</div>`,
            className: "leaflet-cluster-custom",
            iconSize: L.point(36, 36),
          });
        }}
      >
        {cities.map((c) => (
          <Marker key={`${c.city}-${c.country}`} position={[c.lat, c.lon]}>
            <CityMarker city={c.city} country={c.country} total={c.total} withPhone={c.withPhone} withEmail={c.withEmail} />
          </Marker>
        ))}
      </MarkerClusterGroup>
    </MapContainer>
  );
}