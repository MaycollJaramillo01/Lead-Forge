"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

export interface City {
  city: string;
  country: string;
  lat: number;
  lon: number;
  total: number;
  withPhone: number;
  withEmail: number;
}

const LeafletMap = dynamic(
  () => import("./city-map-impl").then((m) => m.CityMapImpl),
  { ssr: false, loading: () => <MapSkeleton /> }
);

function MapSkeleton() {
  return (
    <div className="h-[420px] w-full animate-pulse rounded-xl bg-white/[0.04]" />
  );
}

export function CityMap({ cities }: { cities: City[] }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(timer);
  }, []);

  if (!ready) return <MapSkeleton />;

  return <LeafletMap cities={cities} />;
}