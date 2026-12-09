
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import LiveMap from "@/components/maps/LiveMap";

// ============================================================
// TYPES
// ============================================================

type Bus = {
  id: string;
  bus_number: string;
  driver_id: string | null;
  route_id: string | null;
  capacity: number | null;
  status: string | null;
};

type Driver = {
  id: string;
  full_name: string;
};

type RouteItem = {
  id: string;
  route_name: string;
};

type LiveLocation = {
  bus_id: string;
  latitude: number;
  longitude: number;
  updated_at: string;
  is_tracking: boolean;
};

type LiveBus = {
  id: string;
  busNumber: string;
  latitude: number;
  longitude: number;
  driverName: string | null;
  routeName: string | null;
  updatedAt: string;
};

// ============================================================
// CONFIG
// ============================================================

const LIVE_TIMEOUT_MS = 3 * 60 * 1000;

// ============================================================
// HELPERS
// ============================================================

function isLocationLive(
  location: LiveLocation | undefined,
  now: number
): boolean {
  if (!location || location.is_tracking !== true) {
    return false;
  }

  const timestamp = new Date(location.updated_at).getTime();

  if (!Number.isFinite(timestamp)) {
    return false;
  }

  const age = now - timestamp;

  return age >= -5000 && age <= LIVE_TIMEOUT_MS;
}

function formatTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getStatusClass(
  status: string | null
): string {
  const value = (status ?? "").toLowerCase();

  if (
    value === "active" ||
    value === "running" ||
    value === "available"
  ) {
    return "bg-green-100 text-green-700";
  }

  if (
    value === "inactive" ||
    value === "offline" ||
    value === "maintenance"
  ) {
    return "bg-red-100 text-red-700";
  }

  return "bg-slate-100 text-slate-600";
}

// ============================================================
// COMPONENT
// ============================================================

export default function AdminDashboard() {
  const router = useRouter();

  // ----------------------------------------------------------
  // STATE
  // ----------------------------------------------------------

  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [locations, setLocations] = useState<LiveLocation[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const requestInFlightRef = useRef(false);

  // ==========================================================
  // LOAD DASHBOARD DATA
  // ==========================================================

  const loadDashboardData = useCallback(
    async (showLoading = false) => {
      if (requestInFlightRef.current) {
        return;
      }

      requestInFlightRef.current = true;

      if (showLoading) {
        setLoading(true);
      }

      try {
        setError("");

        // Check authentication
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
          throw new Error(
            `Authentication check failed: ${sessionError.message}`
          );
        }

        if (!session?.user) {
          router.replace("/admin/login");
          return;
        }

        // Load dashboard information
        const [
          busesResult,
          driversResult,
          routesResult,
          locationsResult,
        ] = await Promise.all([
          // BUSES
          supabase
            .from("buses")
            .select(
              "id,bus_number,driver_id,route_id,capacity,status"
            )
            .order("bus_number", {
              ascending: true,
            }),

          // DRIVERS
          supabase
            .from("drivers")
            .select("id,full_name")
            .order("full_name", {
              ascending: true,
            }),

          // ROUTES
          supabase
            .from("routes")
            .select("id,route_name")
            .order("route_name", {
              ascending: true,
            }),

          // LIVE LOCATIONS + GPS STATUS
          supabase
            .from("live_locations")
            .select(
              "bus_id,latitude,longitude,updated_at,is_tracking"
            ),
        ]);

        if (busesResult.error) {
          throw busesResult.error;
        }

        if (driversResult.error) {
          throw driversResult.error;
        }

        if (routesResult.error) {
          throw routesResult.error;
        }

        if (locationsResult.error) {
          throw locationsResult.error;
        }

        setBuses((busesResult.data ?? []) as Bus[]);
        setDrivers((driversResult.data ?? []) as Driver[]);
        setRoutes((routesResult.data ?? []) as RouteItem[]);

        setLocations(
          (locationsResult.data ?? []).map((location) => ({
            bus_id: location.bus_id,
            latitude: Number(location.latitude),
            longitude: Number(location.longitude),
            updated_at: location.updated_at,
            is_tracking: Boolean(location.is_tracking),
          }))
        );
      } catch (err) {
        console.error("ADMIN DASHBOARD ERROR:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load dashboard data."
        );
      } finally {
        requestInFlightRef.current = false;
        setLoading(false);
      }
    },
    [router]
  );

  // ==========================================================
  // INITIAL LOAD
  // ==========================================================

  useEffect(() => {
    loadDashboardData(true);
  }, [loadDashboardData]);

  // ==========================================================
  // CLOCK + FALLBACK SYNC
  // ==========================================================

  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setNow(Date.now());
    }, 5000);

    const pollTimer = window.setInterval(() => {
      loadDashboardData(false);
    }, 10000);

    return () => {
      window.clearInterval(clockTimer);
      window.clearInterval(pollTimer);
    };
  }, [loadDashboardData]);

  // ==========================================================
  // REALTIME - LIVE GPS LOCATIONS
  // ==========================================================

  useEffect(() => {
    const channel = supabase
      .channel("admin-live-gps")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "live_locations",
        },
        (payload) => {
          console.log("ADMIN REALTIME GPS:", payload);

          const newRow =
            payload.new as Partial<LiveLocation>;

          const oldRow =
            payload.old as Partial<LiveLocation>;

          const busId =
            newRow.bus_id ?? oldRow.bus_id;

          if (!busId) {
            return;
          }

          // DELETE EVENT
          if (payload.eventType === "DELETE") {
            setLocations((current) =>
              current.filter(
                (location) => location.bus_id !== busId
              )
            );

            return;
          }

          // INSERT / UPDATE EVENT
          if (
            newRow.latitude === undefined ||
            newRow.longitude === undefined ||
            !newRow.updated_at
          ) {
            return;
          }

          const nextLocation: LiveLocation = {
            bus_id: busId,
            latitude: Number(newRow.latitude),
            longitude: Number(newRow.longitude),
            updated_at: newRow.updated_at,
            is_tracking: Boolean(newRow.is_tracking),
          };

          setLocations((current) => {
            const existingIndex = current.findIndex(
              (location) => location.bus_id === busId
            );

            if (existingIndex === -1) {
              return [...current, nextLocation];
            }

            return current.map((location, index) =>
              index === existingIndex
                ? nextLocation
                : location
            );
          });
        }
      )
      .subscribe((status) => {
        console.log("ADMIN GPS REALTIME STATUS:", status);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // ==========================================================
  // REALTIME - BUSES
  // ==========================================================

  useEffect(() => {
    const channel = supabase
      .channel("admin-buses")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "buses",
        },
        () => {
          loadDashboardData(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadDashboardData]);

  // ==========================================================
  // LOOKUP MAPS
  // ==========================================================

  const driversMap = useMemo(() => {
    return new Map<string, Driver>(
      drivers.map((driver) => [
        driver.id,
        driver,
      ])
    );
  }, [drivers]);

  const routesMap = useMemo(() => {
    return new Map<string, RouteItem>(
      routes.map((route) => [
        route.id,
        route,
      ])
    );
  }, [routes]);

  const locationsMap = useMemo(() => {
    return new Map<string, LiveLocation>(
      locations.map((location) => [
        location.bus_id,
        location,
      ])
    );
  }, [locations]);

  // ==========================================================
  // LIVE BUS LIST
  // Only GPS ON and fresh locations appear on map.
  // ==========================================================

  const liveBuses = useMemo<LiveBus[]>(() => {
    return buses
      .map((bus) => {
        const location = locationsMap.get(bus.id);

        if (!isLocationLive(location, now)) {
          return null;
        }

        const latitude = Number(location!.latitude);
        const longitude = Number(location!.longitude);

        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          return null;
        }

        const driver = bus.driver_id
          ? driversMap.get(bus.driver_id)
          : undefined;

        const route = bus.route_id
          ? routesMap.get(bus.route_id)
          : undefined;

        return {
          id: bus.id,
          busNumber: bus.bus_number,
          latitude,
          longitude,
          driverName: driver?.full_name ?? null,
          routeName: route?.route_name ?? null,
          updatedAt: location!.updated_at,
        };
      })
      .filter(
        (bus): bus is LiveBus => bus !== null
      );
  }, [
    buses,
    locationsMap,
    driversMap,
    routesMap,
    now,
  ]);

  // ==========================================================
  // STATISTICS
  // ==========================================================

  const totalBuses = buses.length;

  const activeBuses = buses.filter((bus) => {
    const status = (bus.status ?? "").toLowerCase();

    return (
      status === "active" ||
      status === "running" ||
      status === "available"
    );
  }).length;

  const totalDrivers = drivers.length;
  const totalRoutes = routes.length;

  // Same count as fresh GPS map markers
  const liveBusCount = liveBuses.length;

  // ==========================================================
  // REFRESH
  // ==========================================================

  async function handleRefresh() {
    setRefreshing(true);

    try {
      await loadDashboardData(false);
    } finally {
      setRefreshing(false);
    }
  }

  // ==========================================================
  // LOGOUT
  // ==========================================================

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  // ==========================================================
  // LOADING SCREEN
  // ==========================================================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="rounded-3xl bg-white px-10 py-8 text-center shadow-xl">
          <div className="text-6xl">🚌</div>

          <h1 className="mt-5 text-2xl font-black text-[#005BAC]">
            AJU Smart Bus
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Loading admin dashboard...
          </p>
        </div>
      </main>
    );
  }

  // ==========================================================
  // MAIN PAGE
  // ==========================================================

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-7 lg:px-8">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}

        <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-black tracking-widest text-[#005BAC]">
              AJU SMART BUS
            </p>

            <h1 className="mt-1 text-3xl font-black text-slate-900 md:text-4xl">
              Admin Dashboard
            </h1>

            <p className="mt-2 text-sm text-slate-500 md:text-base">
              Manage and monitor the complete university bus system.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">

            <div className="flex items-center gap-2 rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-700">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-500" />
              System Online
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-100"
            >
              Logout
            </button>

          </div>
        </header>

        {/* ERROR */}

        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-5">
            <div className="flex items-start gap-3">
              <div className="text-xl">⚠️</div>

              <div>
                <p className="font-black text-red-700">
                  Dashboard Error
                </p>

                <p className="mt-1 break-words text-sm text-red-600">
                  {error}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STATISTICS */}

        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">

          <StatCard
            icon="🚌"
            label="Total Buses"
            value={totalBuses}
            badge="Fleet"
            badgeClass="bg-blue-50 text-[#005BAC]"
            iconClass="bg-blue-50"
          />

          <StatCard
            icon="✅"
            label="Active Buses"
            value={activeBuses}
            badge="Active"
            badgeClass="bg-green-50 text-green-700"
            iconClass="bg-green-50"
            valueClass="text-green-600"
          />

          <StatCard
            icon="👨‍✈️"
            label="Total Drivers"
            value={totalDrivers}
            badge="Drivers"
            badgeClass="bg-purple-50 text-purple-700"
            iconClass="bg-purple-50"
          />

          <StatCard
            icon="🛣️"
            label="Total Routes"
            value={totalRoutes}
            badge="Routes"
            badgeClass="bg-orange-50 text-orange-700"
            iconClass="bg-orange-50"
          />

          <StatCard
            icon="📍"
            label="Live Buses"
            value={liveBusCount}
            badge="GPS ON"
            badgeClass="bg-emerald-50 text-emerald-700"
            iconClass="bg-emerald-50"
            valueClass="text-emerald-600"
          />

        </section>

        {/* LIVE MAP */}

        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

            <div>
              <div className="flex flex-wrap items-center gap-3">

                <h2 className="text-xl font-black text-slate-900">
                  Live Bus Tracking
                </h2>

                <span className="flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs font-black text-green-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
                  REAL-TIME
                </span>

              </div>

              <p className="mt-1 text-sm text-slate-500">
                Driver GPS positions are displayed here automatically.
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 px-5 py-3 text-right">
              <p className="text-2xl font-black text-[#005BAC]">
                {liveBusCount}
              </p>

              <p className="text-xs font-bold text-slate-500">
                buses GPS ON
              </p>
            </div>

          </div>

          <div className="overflow-hidden rounded-2xl">
            <LiveMap
              buses={liveBuses}
              heightClassName="h-[620px]"
            />
          </div>

        </section>

        {/* BUS OVERVIEW */}

        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="mb-6">
            <h2 className="text-xl font-black text-slate-900">
              Bus Overview
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Bus, driver and route assignments.
            </p>
          </div>

          {buses.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 px-6 py-12 text-center">

              <div className="text-5xl">🚌</div>

              <h3 className="mt-4 font-black text-slate-800">
                No buses found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Add a bus from Admin → Buses.
              </p>

            </div>
          ) : (
            <div className="overflow-x-auto">

              <table className="w-full min-w-[900px]">

                <thead>
                  <tr className="border-b border-slate-200 text-left">

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      Bus
                    </th>

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      Driver
                    </th>

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      Route
                    </th>

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      Capacity
                    </th>

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      Status
                    </th>

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      GPS
                    </th>

                    <th className="px-3 pb-4 text-xs font-black uppercase tracking-wide text-slate-400">
                      Last Update
                    </th>

                  </tr>
                </thead>

                <tbody>
                  {buses.map((bus) => {
                    const driver = bus.driver_id
                      ? driversMap.get(bus.driver_id)
                      : undefined;

                    const route = bus.route_id
                      ? routesMap.get(bus.route_id)
                      : undefined;

                    const location = locationsMap.get(bus.id);

                    const live = isLocationLive(location, now);

                    return (
                      <tr
                        key={bus.id}
                        className="border-b border-slate-100 last:border-0"
                      >

                        {/* BUS */}

                        <td className="px-3 py-5">
                          <span className="font-black text-[#005BAC]">
                            {bus.bus_number}
                          </span>
                        </td>

                        {/* DRIVER */}

                        <td className="px-3 py-5 text-sm font-semibold text-slate-700">
                          {driver?.full_name ?? "Not assigned"}
                        </td>

                        {/* ROUTE */}

                        <td className="px-3 py-5 text-sm font-semibold text-slate-700">
                          {route?.route_name ?? "Not assigned"}
                        </td>

                        {/* CAPACITY */}

                        <td className="px-3 py-5 text-sm font-semibold text-slate-600">
                          {bus.capacity ?? "—"}
                        </td>

                        {/* STATUS */}

                        <td className="px-3 py-5">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusClass(
                              bus.status
                            )}`}
                          >
                            {bus.status ?? "Unknown"}
                          </span>
                        </td>

                        {/* GPS */}

                        <td className="px-3 py-5">
                          <span
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${
                              live
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-600"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                live
                                  ? "animate-pulse bg-green-500"
                                  : "bg-red-500"
                              }`}
                            />

                            {live ? "GPS ON" : "GPS OFF"}
                          </span>
                        </td>

                        {/* LAST UPDATE */}

                        <td className="px-3 py-5 text-xs font-medium text-slate-500">
                          {location
                            ? formatTime(location.updated_at)
                            : "—"}
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>

            </div>
          )}

        </section>

      </div>
    </main>
  );
}

// ============================================================
// STAT CARD
// ============================================================

function StatCard({
  icon,
  label,
  value,
  badge,
  badgeClass,
  iconClass,
  valueClass = "text-slate-900",
}: {
  icon: string;
  label: string;
  value: number;
  badge: string;
  badgeClass: string;
  iconClass: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

      <div className="flex items-center justify-between">

        <div
          className={`flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${iconClass}`}
        >
          {icon}
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${badgeClass}`}
        >
          {badge}
        </span>

      </div>

      <p className="mt-5 text-sm font-semibold text-slate-400">
        {label}
      </p>

      <p
        className={`mt-1 text-4xl font-black ${valueClass}`}
      >
        {value}
      </p>

    </div>
  );
}
