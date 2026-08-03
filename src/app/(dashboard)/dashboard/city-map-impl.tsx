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

const CLUSTER_COLORS: Record<string, string> = {
  small: "#8fcb6a",
  medium: "#58a06c",
  large: "#2d5a42",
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
  const countryName = country === "US" ? "EE. UU." : country === "CA" ? "Canadá" : country === "GB" ? "Reino Unido" : country;

  return (
    <Popup maxWidth={280} minWidth={220}>
      <div className="p-1">
        <div className="flex items-center gap-2 mb-2">
          <MapPin className="h-4 w-4 text-[#8fcb6a]" />
          <div>
            <p className="font-semibold text-sm">{city}</p>
            <p className="text-[11px] text-foreground/50">{countryName}</p>
          </div>
        </div>
        <div className="grid gap-1.5 text-xs border-t border-border pt-2">
          <div className="flex items-center justify-between">
            <span className="text-foreground/60">Leads totales</span>
            <span className="font-mono font-semibold">{number.format(total)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Phone className="h-3 w-3 text-emerald-600" />
            <span className="text-foreground/60">Con teléfono</span>
            <span className="font-mono font-semibold ml-auto">{number.format(withPhone)} <span className="font-normal text-foreground/40">({phonePct}%)</span></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Mail className="h-3 w-3 text-amber-600" />
            <span className="text-foreground/60">Con email</span>
            <span className="font-mono font-semibold ml-auto">{number.format(withEmail)} <span className="font-normal text-foreground/40">({emailPct}%)</span></span>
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
      className="h-[420px] w-full rounded-[14px]"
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