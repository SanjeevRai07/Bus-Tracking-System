"use client";

import LiveMap, {
  type LiveMapBus,
} from "@/components/maps/LiveMap";

/* ============================================================
   STUDENT BUS TYPE
   ============================================================ */

export type StudentLiveBus = {
  id: string;

  bus_number?: string | null;
  busNumber?: string | null;

  latitude: number;
  longitude: number;

  driverName?: string | null;
  driverPhone?: string | null;

  routeName?: string | null;

  startPoint?: string | null;
  endPoint?: string | null;

  capacity?: number | null;

  status?: string | null;

  updated_at?: string | null;
  updatedAt?: string | null;
};

/* ============================================================
   PROPS
   ============================================================ */

interface StudentLiveMapProps {
  buses: StudentLiveBus[];

  height?: string;

  heightClassName?: string;

  showStatus?: boolean;

  autoFit?: boolean;
}

/* ============================================================
   STUDENT LIVE MAP
   ============================================================ */

export default function StudentLiveMap({
  buses,
  height = "560px",
  heightClassName,
  showStatus = true,
  autoFit = true,
}: StudentLiveMapProps) {
  /* ==========================================================
     NORMALIZE DATA
     ========================================================== */

  const liveMapBuses: LiveMapBus[] =
    buses
      .map((bus) => {
        /* ------------------------------------------------------
           Convert GPS values to numbers
           ------------------------------------------------------ */

        const latitude =
          Number(bus.latitude);

        const longitude =
          Number(bus.longitude);

        /* ------------------------------------------------------
           Validate latitude
           ------------------------------------------------------ */

        if (
          !Number.isFinite(
            latitude
          )
        ) {
          return null;
        }

        /* ------------------------------------------------------
           Validate longitude
           ------------------------------------------------------ */

        if (
          !Number.isFinite(
            longitude
          )
        ) {
          return null;
        }

        /* ------------------------------------------------------
           Validate latitude range
           ------------------------------------------------------ */

        if (
          latitude < -90 ||
          latitude > 90
        ) {
          return null;
        }

        /* ------------------------------------------------------
           Validate longitude range
           ------------------------------------------------------ */

        if (
          longitude < -180 ||
          longitude > 180
        ) {
          return null;
        }

        /* ------------------------------------------------------
           Normalize bus object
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
     HEIGHT CLASS
     ========================================================== */

  const wrapperClasses = [
    "w-full",
    heightClassName ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  /* ==========================================================
     RENDER
     ========================================================== */

  return (
    <div
      className={
        wrapperClasses
      }
    >
      <LiveMap
        buses={
          liveMapBuses
        }
        height={
          height
        }
        heightClassName={
          heightClassName
        }
        showStatus={
          showStatus
        }
        autoFit={
          autoFit
        }
      />
    </div>
  );
}