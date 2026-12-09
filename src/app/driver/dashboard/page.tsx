
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
  phone: string | null;
  email: string;
};

type RouteItem = {
  id: string;
  route_name: string;
  start_point: string;
  end_point: string;
};

type GpsData = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  updated_at: string;
};

export default function DriverDashboard() {
  const router = useRouter();

  const [driver, setDriver] = useState<Driver | null>(null);
  const [bus, setBus] = useState<Bus | null>(null);
  const [route, setRoute] = useState<RouteItem | null>(null);
  const [gps, setGps] = useState<GpsData | null>(null);

  const [gpsActive, setGpsActive] = useState(false);
  const [gpsStarting, setGpsStarting] = useState(false);
  const [permission, setPermission] = useState("checking");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState("");

  const watchIdRef = useRef<number | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const savingRef = useRef(false);
  const savingDoneRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);
  const busIdRef = useRef<string | null>(null);
  const gpsActiveRef = useRef(false);
  const gpsStartingRef = useRef(false);
  const trackingSessionRef = useRef(0);

  // ============================================================
  // GPS CLEANUP
  // ============================================================

  const cleanupGps = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (heartbeatRef.current !== null) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  // ============================================================
  // LOAD DRIVER, BUS AND ROUTE
  // ============================================================

  useEffect(() => {
    let cancelled = false;

    async function loadDriverData() {
      try {
        setError("");
        setAccessDenied("");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        // No login: show access message, no automatic redirect.
        if (!user) {
          setAccessDenied(
            "Please login using your Driver account to access this dashboard."
          );
          return;
        }

        if (!user.email) {
          throw new Error(
            "Your login account does not have an email address."
          );
        }

        // Only verify driver role. Do not redirect to other panels.
        const role = String(
          user.app_metadata?.role ?? ""
        ).toLowerCase();

        if (role !== "driver") {
          setAccessDenied(
            "This account is not authorized to access the Driver Dashboard. Please use your registered Driver account."
          );
          return;
        }

        // DRIVER DETAILS

        const {
          data: driverData,
          error: driverError,
        } = await supabase
          .from("drivers")
          .select("id,full_name,phone,email")
          .eq("email", user.email)
          .maybeSingle();

        if (driverError) {
          throw new Error(
            `Driver profile error: ${driverError.message}`
          );
        }

        if (!driverData) {
          throw new Error(
            "No driver profile found for this login email."
          );
        }

        // ASSIGNED BUS

        const {
          data: busData,
          error: busError,
        } = await supabase
          .from("buses")
          .select(
            "id,bus_number,driver_id,route_id,capacity,status"
          )
          .eq("driver_id", driverData.id)
          .limit(1)
          .maybeSingle();

        if (busError) {
          throw new Error(
            `Bus error: ${busError.message}`
          );
        }

        if (!busData) {
          throw new Error(
            "No bus has been assigned to your driver account."
          );
        }

        // ROUTE DETAILS

        let routeData: RouteItem | null = null;

        if (busData.route_id) {
          const {
            data,
            error: routeError,
          } = await supabase
            .from("routes")
            .select(
              "id,route_name,start_point,end_point"
            )
            .eq("id", busData.route_id)
            .maybeSingle();

          if (routeError) {
            throw new Error(
              `Route error: ${routeError.message}`
            );
          }

          routeData = data as RouteItem | null;
        }

        if (cancelled) return;

        busIdRef.current = busData.id;

        setDriver(driverData as Driver);
        setBus(busData as Bus);
        setRoute(routeData);

        await checkPermission();
      } catch (err) {
        console.error("Driver dashboard error:", err);

        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load driver information."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDriverData();

    return () => {
      cancelled = true;
    };
  }, []);

  // ============================================================
  // COMPONENT CLEANUP
  // ============================================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      gpsActiveRef.current = false;
      gpsStartingRef.current = false;
      trackingSessionRef.current += 1;
      cleanupGps();
    };
  }, [cleanupGps]);

  // ============================================================
  // PERMISSION
  // ============================================================

  const checkPermission = async () => {
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.permissions
      ) {
        setPermission("unknown");
        return;
      }

      const result = await navigator.permissions.query({
        name: "geolocation" as PermissionName,
      });

      if (mountedRef.current) {
        setPermission(result.state);
      }

      result.onchange = () => {
        if (mountedRef.current) {
          setPermission(result.state);
        }
      };
    } catch {
      setPermission("unknown");
    }
  };

  // ============================================================
  // GPS ERROR
  // ============================================================

  function getGpsError(
    geoError: GeolocationPositionError
  ) {
    if (
      geoError.code === geoError.PERMISSION_DENIED
    ) {
      return "Location permission denied. Allow Location permission in browser.";
    }

    if (
      geoError.code === geoError.POSITION_UNAVAILABLE
    ) {
      return "Device location unavailable. Please turn ON GPS.";
    }

    if (
      geoError.code === geoError.TIMEOUT
    ) {
      return "GPS took too long to respond. Please try again.";
    }

    return "Unable to access device GPS.";
  }

  // ============================================================
  // SAVE GPS LOCATION
  // ============================================================

  const saveLocation = async (
    position: GeolocationPosition,
    sessionId: number
  ): Promise<boolean> => {
    if (!bus) {
      setError("No bus is assigned to this driver.");
      return false;
    }

    if (
      sessionId !== trackingSessionRef.current ||
      (!gpsActiveRef.current && !gpsStartingRef.current)
    ) {
      return false;
    }

    if (savingRef.current) {
      return false;
    }

    const latitude = Number(position.coords.latitude);
    const longitude = Number(position.coords.longitude);
    const accuracy = Number(position.coords.accuracy);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      setError("Invalid GPS coordinates received.");
      return false;
    }

    savingRef.current = true;

    let finishSaving!: () => void;

    const saveCompletion = new Promise<void>((resolve) => {
      finishSaving = resolve;
    });

    savingDoneRef.current = saveCompletion;

    try {
      const updatedAt = new Date().toISOString();

      const locationData = {
        latitude,
        longitude,
        updated_at: updatedAt,
        is_tracking: true,
      };

      if (sessionId !== trackingSessionRef.current) {
        return false;
      }

      // First check whether this bus already has a GPS row.
      const {
        data: existingLocation,
        error: lookupError,
      } = await supabase
        .from("live_locations")
        .select("bus_id")
        .eq("bus_id", bus.id)
        .maybeSingle();

      if (lookupError) {
        throw new Error(
          `GPS lookup failed: ${lookupError.message}`
        );
      }

      if (sessionId !== trackingSessionRef.current) {
        return false;
      }

      if (existingLocation) {
        // UPDATE EXISTING LOCATION
        const {
          data: updatedRow,
          error: updateError,
        } = await supabase
          .from("live_locations")
          .update(locationData)
          .eq("bus_id", bus.id)
          .select("bus_id")
          .maybeSingle();

        if (updateError) {
          throw new Error(
            `GPS update failed: ${updateError.message}`
          );
        }

        if (!updatedRow) {
          throw new Error(
            "GPS update was not confirmed. Check Supabase UPDATE permissions."
          );
        }
      } else {
        // INSERT NEW LOCATION
        const {
          error: insertError,
        } = await supabase
          .from("live_locations")
          .insert({
            bus_id: bus.id,
            ...locationData,
          });

        if (insertError) {
          throw new Error(
            `GPS insert failed: ${insertError.message}`
          );
        }
      }

      if (sessionId !== trackingSessionRef.current) {
        return false;
      }

      if (mountedRef.current) {
        setGps({
          latitude,
          longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : null,
          updated_at: updatedAt,
        });

        setGpsActive(true);
        setGpsStarting(false);

        setMessage(
          "GPS LIVE. Location is being shared with Admin and Students."
        );

        setError("");
      }

      console.log("GPS SAVED SUCCESSFULLY:", {
        bus_id: bus.id,
        latitude,
        longitude,
        updated_at: updatedAt,
        is_tracking: true,
      });

      return true;
    } catch (err) {
      console.error("GPS SAVE ERROR:", err);

      if (
        mountedRef.current &&
        sessionId === trackingSessionRef.current
      ) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to save GPS location."
        );

        setGpsStarting(false);
      }

      return false;
    } finally {
      savingRef.current = false;
      finishSaving();

      if (savingDoneRef.current === saveCompletion) {
        savingDoneRef.current = null;
      }
    }
  };

  // ============================================================
  // GET CURRENT LOCATION
  // ============================================================

  const requestCurrentLocation = (
    sessionId: number
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.geolocation
      ) {
        setError(
          "This browser does not support GPS location."
        );

        resolve(false);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const result = await saveLocation(
            position,
            sessionId
          );

          resolve(result);
        },

        (geoError) => {
          console.error("GPS ERROR:", geoError);

          if (
            mountedRef.current &&
            sessionId === trackingSessionRef.current
          ) {
            setGpsStarting(false);
            setError(getGpsError(geoError));
          }

          resolve(false);
        },

        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 30000,
        }
      );
    });
  };

  // ============================================================
  // DELETE LOCATION WHEN GPS STOPS
  // ============================================================

  const removeBusLocation = async (busId: string) => {
    const { error: deleteError } = await supabase
      .from("live_locations")
      .delete()
      .eq("bus_id", busId);

    if (deleteError) {
      throw new Error(
        `Unable to remove bus location: ${deleteError.message}`
      );
    }
  };

  // ============================================================
  // START GPS
  // ============================================================

  const startGPS = async () => {
    setError("");
    setMessage("");

    if (!bus) {
      setError("Bus information is not loaded yet.");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      setError("GPS is not supported by this browser.");
      return;
    }

    if (watchIdRef.current !== null) {
      setMessage("GPS tracking is already running.");
      return;
    }

    trackingSessionRef.current += 1;
    const sessionId = trackingSessionRef.current;

    gpsStartingRef.current = true;
    setGpsStarting(true);

    // STEP 1: Get the first position.
    const firstLocation =
      await requestCurrentLocation(sessionId);

    if (
      !firstLocation ||
      sessionId !== trackingSessionRef.current
    ) {
      gpsStartingRef.current = false;
      setGpsStarting(false);
      return;
    }

    // STEP 2: Start continuous GPS tracking.

    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        await saveLocation(position, sessionId);
      },

      async (geoError) => {
        console.error("GPS WATCH ERROR:", geoError);

        if (sessionId !== trackingSessionRef.current) {
          return;
        }

        cleanupGps();

        gpsActiveRef.current = false;
        gpsStartingRef.current = false;

        try {
          if (busIdRef.current) {
            await removeBusLocation(busIdRef.current);
          }
        } catch (err) {
          console.error(err);
        }

        if (mountedRef.current) {
          setGpsActive(false);
          setGpsStarting(false);
          setGps(null);
          setError(getGpsError(geoError));
        }
      },

      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 30000,
      }
    );

    watchIdRef.current = watchId;

    // STEP 3: Save fresh coordinates every 10 seconds.

    heartbeatRef.current = setInterval(() => {
      if (
        mountedRef.current &&
        sessionId === trackingSessionRef.current &&
        document.visibilityState === "visible"
      ) {
        void requestCurrentLocation(sessionId);
      }
    }, 10000);

    gpsActiveRef.current = true;
    gpsStartingRef.current = false;

    if (mountedRef.current) {
      setGpsActive(true);
      setGpsStarting(false);

      setMessage(
        "Live GPS tracking started successfully."
      );
    }
  };

  // ============================================================
  // STOP GPS
  // ============================================================

  const stopGPS = async () => {
    // Invalidate pending GPS requests.
    trackingSessionRef.current += 1;

    gpsActiveRef.current = false;
    gpsStartingRef.current = false;

    cleanupGps();

    // Wait for any pending database save before deleting.
    if (savingDoneRef.current) {
      await savingDoneRef.current;
    }

    const currentBusId = busIdRef.current;

    try {
      if (currentBusId) {
        await removeBusLocation(currentBusId);
      }

      if (mountedRef.current) {
        setGpsActive(false);
        setGpsStarting(false);
        setGps(null);
        setError("");

        setMessage(
          "GPS stopped. Bus location removed from Admin and Student maps."
        );
      }
    } catch (err) {
      console.error("GPS STOP ERROR:", err);

      if (mountedRef.current) {
        setGpsActive(false);
        setGpsStarting(false);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to stop GPS sharing."
        );
      }
    }
  };

  // ============================================================
  // LOGOUT
  // ============================================================

  async function handleLogout() {
    if (gpsActiveRef.current || gpsStartingRef.current) {
      await stopGPS();
    }

    await supabase.auth.signOut();

    router.replace("/driver/login");
  }

  // ============================================================
  // ACCESS DENIED
  // No cross-panel redirects.
  // ============================================================

  if (accessDenied) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">

          <div className="text-5xl">🔒</div>

          <h1 className="mt-5 text-2xl font-black text-[#005BAC]">
            Driver Access Required
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {accessDenied}
          </p>

          <button
            type="button"
            onClick={() => router.push("/driver/login")}
            className="mt-6 w-full rounded-xl bg-[#005BAC] px-5 py-3 font-bold text-white"
          >
            Open Driver Login
          </button>

        </div>
      </main>
    );
  }

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5">
        <div className="w-full max-w-md rounded-3xl bg-white p-10 text-center shadow-lg">

          <div className="text-5xl">🚌</div>

          <h1 className="mt-4 text-2xl font-black text-[#005BAC]">
            AJU Smart Bus
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Loading driver dashboard...
          </p>

        </div>
      </main>
    );
  }

  // ============================================================
  // MAIN DASHBOARD
  // ============================================================

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">

      {/* HEADER */}

      <header className="sticky top-0 z-50 bg-[#005BAC] px-5 py-5 text-white shadow-lg">

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">

          <div>
            <p className="text-xs font-black tracking-[0.2em] text-blue-100">
              AJU SMART BUS
            </p>

            <h1 className="mt-1 text-2xl font-black">
              Driver Dashboard
            </h1>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl bg-white px-5 py-2.5 font-bold text-[#005BAC] shadow transition hover:bg-blue-50"
          >
            Logout
          </button>

        </div>

      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">

        {/* DRIVER INFORMATION */}

        <section className="rounded-3xl bg-white p-7 shadow-sm">

          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">

            <div>
              <p className="text-xs font-black uppercase tracking-widest text-[#005BAC]">
                Driver Account
              </p>

              <h2 className="mt-2 text-3xl font-black text-slate-800">
                Welcome, {driver?.full_name || "Driver"} 👋
              </h2>

              <p className="mt-2 text-slate-500">
                {driver?.email}
              </p>
            </div>

            <div
              className={`w-fit rounded-full px-5 py-2.5 text-sm font-black ${
                gpsActive
                  ? "bg-green-100 text-green-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >

              <span
                className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${
                  gpsActive
                    ? "animate-pulse bg-green-500"
                    : "bg-slate-400"
                }`}
              />

              {gpsActive ? "GPS LIVE" : "GPS OFFLINE"}

            </div>

          </div>

        </section>

        {/* ERROR */}

        {error && (
          <section className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-5">

            <p className="font-black text-red-700">
              ⚠️ GPS Error
            </p>

            <p className="mt-1 text-sm leading-6 text-red-600">
              {error}
            </p>

          </section>
        )}

        {/* MESSAGE */}

        {message && !error && (
          <section className="mt-5 rounded-2xl border border-green-200 bg-green-50 p-5">

            <div className="flex items-start gap-3">

              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-500 font-black text-white">
                ✓
              </span>

              <div>
                <p className="font-black text-green-700">
                  {message}
                </p>

                {gpsActive && (
                  <p className="mt-1 text-xs font-semibold text-green-600">
                    Your location is being sent to the live tracking system.
                  </p>
                )}
              </div>

            </div>

          </section>
        )}

        {/* BUS AND ROUTE */}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">

          {/* ASSIGNED BUS */}

          <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">

            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-3xl">
              🚌
            </div>

            <p className="mt-5 text-xs font-black uppercase tracking-widest text-slate-400">
              Assigned Bus
            </p>

            <h3 className="mt-2 text-4xl font-black text-[#005BAC]">
              {bus?.bus_number || "No Bus"}
            </h3>

            <div className="mt-5 grid grid-cols-2 gap-4">

              <div className="rounded-2xl bg-slate-50 p-4">

                <p className="text-xs font-bold text-slate-400">
                  Capacity
                </p>

                <p className="mt-1 text-lg font-black text-slate-800">
                  {bus?.capacity ?? "—"}
                </p>

              </div>

              <div className="rounded-2xl bg-slate-50 p-4">

                <p className="text-xs font-bold text-slate-400">
                  Status
                </p>

                <p className="mt-1 text-lg font-black capitalize text-slate-800">
                  {bus?.status || "Active"}
                </p>

              </div>

            </div>

          </section>

          {/* ASSIGNED ROUTE */}

          <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">

            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-100 text-3xl">
              🗺️
            </div>

            <p className="mt-5 text-xs font-black uppercase tracking-widest text-slate-400">
              Assigned Route
            </p>

            <h3 className="mt-2 text-2xl font-black text-[#005BAC]">
              {route?.route_name || "Route not assigned"}
            </h3>

            {route && (
              <div className="mt-5 grid grid-cols-2 gap-4">

                <div className="rounded-2xl bg-slate-50 p-4">

                  <p className="text-xs font-bold text-slate-400">
                    FROM
                  </p>

                  <p className="mt-1 text-sm font-black text-slate-700">
                    {route.start_point}
                  </p>

                </div>

                <div className="rounded-2xl bg-slate-50 p-4">

                  <p className="text-xs font-bold text-slate-400">
                    TO
                  </p>

                  <p className="mt-1 text-sm font-black text-slate-700">
                    {route.end_point}
                  </p>

                </div>

              </div>
            )}

          </section>

        </div>

        {/* GPS CONTROL */}

        <section className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">

          <div className="bg-gradient-to-r from-[#005BAC] to-[#0074D9] p-7 text-white">

            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">

              <div>

                <p className="text-xs font-black tracking-[0.2em] text-blue-100">
                  LIVE LOCATION
                </p>

                <h2 className="mt-2 text-3xl font-black">
                  Driver GPS Tracking
                </h2>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">
                  Start GPS to share your bus location with Admin and Students.
                </p>

              </div>

              <div
                className={`w-fit rounded-full px-5 py-3 text-sm font-black ${
                  gpsActive
                    ? "bg-green-400 text-green-950"
                    : "bg-white/15 text-white"
                }`}
              >

                <span
                  className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${
                    gpsActive
                      ? "animate-pulse bg-green-800"
                      : "bg-white"
                  }`}
                />

                {gpsActive
                  ? "LOCATION SHARING"
                  : "LOCATION OFF"}

              </div>

            </div>

          </div>

          <div className="p-7">

            {/* PERMISSION */}

            <div className="flex flex-col gap-4 rounded-2xl bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between">

              <div>

                <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Browser Location Permission
                </p>

                <p className="mt-1 text-lg font-black capitalize text-slate-800">
                  {permission}
                </p>

              </div>

              <div
                className={`h-4 w-4 rounded-full ${
                  permission === "granted"
                    ? "bg-green-500"
                    : permission === "denied"
                    ? "bg-red-500"
                    : "bg-yellow-500"
                }`}
              />

            </div>

            {/* GPS BUTTON */}

            {!gpsActive ? (
              <button
                type="button"
                onClick={startGPS}
                disabled={gpsStarting || !bus}
                className="mt-6 w-full rounded-2xl bg-[#005BAC] px-6 py-5 text-lg font-black text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {gpsStarting
                  ? "📡 Connecting to GPS..."
                  : "📍 Start Live GPS"}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopGPS}
                className="mt-6 w-full rounded-2xl bg-red-500 px-6 py-5 text-lg font-black text-white shadow-lg transition hover:bg-red-600"
              >
                ⛔ Stop Live GPS
              </button>
            )}

            {/* HOW IT WORKS */}

            <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-5">

              <p className="font-black text-[#005BAC]">
                How it works
              </p>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                Your device GPS → Driver Dashboard → Supabase →
                Admin Dashboard + Student Dashboard.
              </p>

            </div>

          </div>

        </section>

        {/* CURRENT LOCATION */}

        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">

          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">

            <div>

              <h2 className="text-2xl font-black text-slate-800">
                Current GPS Location
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Latest coordinates received from your device.
              </p>

            </div>

            {gpsActive && (
              <span className="w-fit rounded-full bg-green-100 px-4 py-2 text-xs font-black text-green-700">
                ● LIVE
              </span>
            )}

          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

            {/* LATITUDE */}

            <div className="rounded-2xl bg-slate-50 p-5">

              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                Latitude
              </p>

              <p className="mt-2 break-all text-xl font-black text-slate-800">
                {gps ? gps.latitude.toFixed(6) : "--"}
              </p>

            </div>

            {/* LONGITUDE */}

            <div className="rounded-2xl bg-slate-50 p-5">

              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                Longitude
              </p>

              <p className="mt-2 break-all text-xl font-black text-slate-800">
                {gps ? gps.longitude.toFixed(6) : "--"}
              </p>

            </div>

            {/* ACCURACY */}

            <div className="rounded-2xl bg-slate-50 p-5">

              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                Accuracy
              </p>

              <p className="mt-2 text-xl font-black text-slate-800">
                {gps?.accuracy !== null &&
                gps?.accuracy !== undefined
                  ? `${Math.round(gps.accuracy)} m`
                  : "--"}
              </p>

            </div>

            {/* LAST UPDATE */}

            <div className="rounded-2xl bg-slate-50 p-5">

              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                Last Update
              </p>

              <p className="mt-2 text-lg font-black text-slate-800">
                {gps
                  ? new Date(
                      gps.updated_at
                    ).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })
                  : "--"}
              </p>

            </div>

          </div>

          {/* COORDINATES */}

          {gps && (
            <div className="mt-5 rounded-2xl bg-slate-900 p-5 text-white">

              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                Coordinates Being Sent
              </p>

              <p className="mt-2 break-all text-lg font-black">
                {gps.latitude.toFixed(6)}
                {" , "}
                {gps.longitude.toFixed(6)}
              </p>

            </div>
          )}

        </section>

        {/* SYSTEM STATUS */}

        <section className="mt-6 grid gap-4 md:grid-cols-3">

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

            <p className="text-xs font-black uppercase tracking-wider text-slate-400">
              Driver
            </p>

            <p className="mt-2 font-black text-slate-800">
              {driver?.full_name || "--"}
            </p>

          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

            <p className="text-xs font-black uppercase tracking-wider text-slate-400">
              Assigned Bus
            </p>

            <p className="mt-2 font-black text-[#005BAC]">
              {bus?.bus_number || "--"}
            </p>

          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

            <p className="text-xs font-black uppercase tracking-wider text-slate-400">
              GPS System
            </p>

            <p
              className={`mt-2 font-black ${
                gpsActive
                  ? "text-green-600"
                  : "text-slate-600"
              }`}
            >
              {gpsActive
                ? "● Connected"
                : "○ Not Connected"}
            </p>

          </div>

        </section>

        {/* FOOTER */}

        <footer className="py-8 text-center">
          <p className="text-xs font-semibold text-slate-400">
            AJU Smart Bus Tracking System • Driver GPS
          </p>
        </footer>

      </div>

    </main>
  );
}
