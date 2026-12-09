
"use client";

import { useEffect, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

interface LiveBus {
  id: string;
  bus_number: string;
  latitude: number;
  longitude: number;
  driverName: string | null;
  driverPhone: string | null;
  routeName: string | null;
  startPoint: string | null;
  endPoint: string | null;
  capacity: number | null;
  status: string | null;
  updated_at: string;
}

interface StudentLiveMapProps {
  buses: LiveBus[];
}

/* =========================================
   CUSTOM BUS ICON
========================================= */

const busIcon = new L.DivIcon({
  className: "custom-bus-marker",
  html: `
    <div style="
      width:48px;
      height:48px;
      border-radius:50%;
      background:linear-gradient(135deg,#0066cc,#004a99);
      border:4px solid white;
      box-shadow:0 5px 18px rgba(0,70,150,.35);
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:25px;
    ">
      🚌
    </div>
  `,
  iconSize: [48, 48],
  iconAnchor: [24, 24],
  popupAnchor: [0, -25],
});

/* =========================================
   MAP RESIZE
========================================= */

function MapResizeFix() {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 400);

    return () => clearTimeout(timer);
  }, [map]);

  return null;
}

/* =========================================
   MAP CENTER
========================================= */

function MapCenter({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return;
    }

    map.setView([latitude, longitude], 12, {
      animate: true,
    });
  }, [latitude, longitude, map]);

  return null;
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function StudentLiveMap({
  buses,
}: StudentLiveMapProps) {
  const validBuses = buses.filter((bus) => {
    const latitude = Number(bus.latitude);
    const longitude = Number(bus.longitude);

    return (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    );
  });

  const firstBus = validBuses[0];

  const [center, setCenter] = useState<[number, number]>([
    firstBus?.latitude ?? 22.8046,
    firstBus?.longitude ?? 86.2029,
  ]);

  useEffect(() => {
    if (firstBus) {
      setCenter([
        Number(firstBus.latitude),
        Number(firstBus.longitude),
      ]);
    }
  }, [firstBus?.latitude, firstBus?.longitude]);

  return (
    <div className="relative overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.10)]">

      {/* =================================
          TOP MAP HEADER
      ================================= */}

      <div className="absolute left-5 right-5 top-5 z-[1000] flex items-center justify-between">

        {/* LIVE STATUS */}

        <div className="flex items-center gap-3 rounded-2xl border border-white/60 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">

          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-xl">
            🚌
          </div>

          <div>
            <p className="text-sm font-bold text-slate-800">
              Live Bus Tracking
            </p>

            <div className="mt-0.5 flex items-center gap-1.5">

              <span
                className={`h-2 w-2 rounded-full ${
                  validBuses.length > 0
                    ? "animate-pulse bg-green-500"
                    : "bg-amber-500"
                }`}
              />

              <span className="text-xs font-semibold text-slate-600">
                {validBuses.length > 0
                  ? "Location Available"
                  : "Waiting for Location"}
              </span>

            </div>
          </div>

        </div>

        {/* BUS COUNT */}

        <div className="rounded-2xl border border-white/60 bg-white/95 px-5 py-3 text-center shadow-lg backdrop-blur">

          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Live Buses
          </p>

          <p className="text-2xl font-black text-[#005BAC]">
            {validBuses.length}
          </p>

        </div>

      </div>

      {/* =================================
          MAP
      ================================= */}

      <div className="h-[560px] w-full">

        <MapContainer
          center={center}
          zoom={12}
          scrollWheelZoom={true}
          zoomControl={true}
          className="h-full w-full"
          style={{ height: "100%", width: "100%" }}
        >

          <MapResizeFix />

          {firstBus && (
            <MapCenter
              latitude={Number(firstBus.latitude)}
              longitude={Number(firstBus.longitude)}
            />
          )}

          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* =================================
              BUS MARKERS
          ================================= */}

          {validBuses.map((bus) => (

            <Marker
              key={bus.id}
              position={[
                Number(bus.latitude),
                Number(bus.longitude),
              ]}
              icon={busIcon}
            >

              <Popup>

                <div className="min-w-[245px] overflow-hidden rounded-xl">

                  {/* POPUP HEADER */}

                  <div className="mb-3 flex items-center gap-3 border-b pb-3">

                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-xl">
                      🚌
                    </div>

                    <div>

                      <h3 className="font-bold text-[#005BAC]">
                        {bus.bus_number}
                      </h3>

                      <p className="text-xs text-slate-500">
                        {bus.routeName ?? "AJU Route"}
                      </p>

                    </div>

                  </div>

                  {/* STATUS */}

                  <div className="mb-3 flex items-center justify-between rounded-xl bg-green-50 px-3 py-2">

                    <span className="text-sm text-slate-600">
                      Status
                    </span>

                    <span className="flex items-center gap-1.5 text-sm font-bold text-green-600">

                      <span className="h-2 w-2 rounded-full bg-green-500" />

                      LIVE

                    </span>

                  </div>

                  {/* DETAILS */}

                  <div className="space-y-2 text-sm">

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Driver
                      </span>

                      <span className="text-right font-semibold text-slate-700">
                        {bus.driverName ?? "Driver"}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Phone
                      </span>

                      <span className="text-right font-semibold text-slate-700">
                        {bus.driverPhone ?? "Not Available"}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Route
                      </span>

                      <span className="text-right font-semibold text-slate-700">
                        {bus.routeName ?? "AJU Route"}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        From
                      </span>

                      <span className="text-right font-semibold text-slate-700">
                        {bus.startPoint ?? "—"}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        To
                      </span>

                      <span className="text-right font-semibold text-slate-700">
                        {bus.endPoint ?? "—"}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Capacity
                      </span>

                      <span className="font-semibold text-slate-700">
                        {bus.capacity ?? "—"}
                      </span>
                    </div>

                  </div>

                  {/* GPS COORDINATES */}

                  <div className="mt-3 rounded-xl bg-blue-50 p-3">

                    <p className="text-xs font-bold text-slate-500">
                      CURRENT GPS LOCATION
                    </p>

                    <p className="mt-2 font-mono text-xs font-semibold text-slate-700">
                      {Number(bus.latitude).toFixed(6)}
                    </p>

                    <p className="mt-1 font-mono text-xs font-semibold text-slate-700">
                      {Number(bus.longitude).toFixed(6)}
                    </p>

                  </div>

                  {/* UPDATED */}

                  <div className="mt-3 border-t pt-3 text-center text-[11px] text-slate-400">

                    Updated{" "}
                    {new Date(
                      bus.updated_at
                    ).toLocaleTimeString()}

                  </div>

                </div>

              </Popup>

            </Marker>

          ))}

        </MapContainer>

      </div>

      {/* =================================
          BOTTOM LEFT INFO
      ================================= */}

      <div className="absolute bottom-5 left-5 z-[1000]">

        <div className="rounded-2xl border border-white/70 bg-white/95 px-5 py-4 shadow-xl backdrop-blur">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-100 text-xl">
              📍
            </div>

            <div>

              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Tracking Status
              </p>

              <p className="font-bold text-green-600">
                {validBuses.length > 0
                  ? "Location Available"
                  : "Waiting for GPS"}
              </p>

            </div>

          </div>

        </div>

      </div>

      {/* =================================
          BOTTOM RIGHT
      ================================= */}

      <div className="absolute bottom-5 right-5 z-[1000]">

        <div className="flex items-center gap-2 rounded-full border border-white/70 bg-white/95 px-4 py-2.5 text-sm font-bold shadow-xl backdrop-blur">

          <span
            className={`h-2.5 w-2.5 rounded-full ${
              validBuses.length > 0
                ? "animate-pulse bg-green-500"
                : "bg-amber-500"
            }`}
          />

          <span className="text-slate-700">
            {validBuses.length > 0
              ? "GPS Location Available"
              : "GPS Waiting"}
          </span>

        </div>

      </div>

      {/* =================================
          NO BUSES
      ================================= */}

      {validBuses.length === 0 && (

        <div className="absolute inset-0 z-[900] flex items-center justify-center bg-slate-100/80 backdrop-blur-sm">

          <div className="mx-4 rounded-3xl bg-white px-10 py-8 text-center shadow-2xl">

            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-100 text-4xl">
              🚌
            </div>

            <h3 className="mt-5 text-xl font-bold text-slate-800">
              No Live Buses
            </h3>

            <p className="mt-2 max-w-xs text-sm text-slate-500">
              Waiting for a driver to start GPS tracking.
            </p>

            <div className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-slate-400">

              <span className="h-2 w-2 rounded-full bg-slate-300" />

              Waiting for connection...

            </div>

          </div>

        </div>

      )}

    </div>
  );
}
