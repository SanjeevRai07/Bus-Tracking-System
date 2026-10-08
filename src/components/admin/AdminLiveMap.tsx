"use client";

import LiveMap, {
  type LiveMapBus,
} from "@/components/maps/LiveMap";

/* ============================================================
   TYPES
   ============================================================ */

export type AdminLiveMapBus = {
  id: string;

  bus_number?: string | null;
  busNumber?: string | null;

  latitude: number;
  longitude: number;

  driverName?: string | null;
  routeName?: string | null;

  updated_at?: string | null;
  updatedAt?: string | null;
};

interface AdminLiveMapProps {
  buses: AdminLiveMapBus[];

  height?: string;

  showStatus?: boolean;

  autoFit?: boolean;
}

/* ============================================================
   ADMIN LIVE MAP
   ============================================================ */

export default function AdminLiveMap({
  buses,
  height = "560px",
  showStatus = true,
  autoFit = true,
}: AdminLiveMapProps) {
  /* ==========================================================
     CONVERT ADMIN BUS DATA TO SHARED LIVE MAP DATA
     ========================================================== */

  const liveMapBuses: LiveMapBus[] =
    buses
      .map((bus) => {
        const latitude =
          Number(bus.latitude);

        const longitude =
          Number(bus.longitude);

        /* ------------------------------------------------------
           INVALID LATITUDE
           ------------------------------------------------------ */

        if (
          !Number.isFinite(
            latitude
          )
        ) {
          return null;
        }

        /* ------------------------------------------------------
           INVALID LONGITUDE
           ------------------------------------------------------ */

        if (
          !Number.isFinite(
            longitude
          )
        ) {
          return null;
        }

        /* ------------------------------------------------------
           INVALID GPS RANGE
           ------------------------------------------------------ */

        if (
          latitude < -90 ||
          latitude > 90
        ) {
          return null;
        }

        if (
          longitude < -180 ||
          longitude > 180
        ) {
          return null;
        }

        /* ------------------------------------------------------
           NORMALIZED BUS OBJECT
           ------------------------------------------------------ */

        const normalizedBus: LiveMapBus =
          {
            id: bus.id,

            bus_number:
              bus.bus_number ??
              bus.busNumber ??
              null,

            busNumber:
              bus.busNumber ??
              bus.bus_number ??
              null,

            latitude,

            longitude,

            driverName:
              bus.driverName ??
              null,

            routeName:
              bus.routeName ??
              null,

            updated_at:
              bus.updated_at ??
              bus.updatedAt ??
              null,

            updatedAt:
              bus.updatedAt ??
              bus.updated_at ??
              null,
          };

        return normalizedBus;
      })
      .filter(
        (
          bus
        ): bus is LiveMapBus =>
          bus !== null
      );

  /* ==========================================================
     RENDER
     ========================================================== */

  return (
    <div className="w-full">
      <LiveMap
        buses={liveMapBuses}
        height={height}
        showStatus={showStatus}
        autoFit={autoFit}
      />
    </div>
  );
}