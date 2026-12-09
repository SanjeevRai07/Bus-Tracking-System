"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  busId: string;
};

export default function DriverGPSControl({ busId }: Props) {
  const [tracking, setTracking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("GPS is OFF");
  const [coordinates, setCoordinates] = useState("");

  const watchId = useRef<number | null>(null);
  const heartbeatId = useRef<number | null>(null);
  const lastPosition = useRef<GeolocationPosition | null>(null);
  const savingRef = useRef(false);

  // --------------------------------------------------
  // SAVE GPS LOCATION AND STATUS
  // --------------------------------------------------

  const saveLocation = async (
    position: GeolocationPosition
  ) => {
    if (!busId || savingRef.current) return;

    savingRef.current = true;
    setSaving(true);

    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;

    try {
      const { error } = await supabase
        .from("live_locations")
        .upsert(
          {
            bus_id: busId,
            latitude,
            longitude,
            updated_at: new Date().toISOString(),
            is_tracking: true,
          },
          {
            onConflict: "bus_id",
          }
        );

      if (error) throw error;

      lastPosition.current = position;

      setCoordinates(
        `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
      );

      setMessage("GPS ON - Location sharing active");
    } catch (error) {
      console.error("GPS SAVE ERROR:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to save GPS location"
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // STOP GPS
  // --------------------------------------------------

  const stopGPS = async () => {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(
        watchId.current
      );
      watchId.current = null;
    }

    if (heartbeatId.current !== null) {
      window.clearInterval(heartbeatId.current);
      heartbeatId.current = null;
    }

    lastPosition.current = null;

    setTracking(false);
    setMessage("GPS is OFF");

    try {
      const { error } = await supabase
        .from("live_locations")
        .update({
          is_tracking: false,
          updated_at: new Date().toISOString(),
        })
        .eq("bus_id", busId);

      if (error) throw error;

      setMessage("GPS OFF - Location sharing stopped");
    } catch (error) {
      console.error("GPS STOP ERROR:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to stop GPS in database"
      );
    }
  };

  // --------------------------------------------------
  // START GPS
  // --------------------------------------------------

  const startGPS = () => {
    if (!busId) {
      setMessage("Bus ID is missing");
      return;
    }

    if (!navigator.geolocation) {
      setMessage("Geolocation is not supported");
      return;
    }

    if (watchId.current !== null) return;

    setMessage("Getting current GPS location...");

    watchId.current =
      navigator.geolocation.watchPosition(
        (position) => {
          saveLocation(position);
        },
        (error) => {
          console.error("GPS ERROR:", error);

          setMessage(`GPS Error: ${error.message}`);

          if (
            error.code ===
            error.PERMISSION_DENIED
          ) {
            void stopGPS();
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 20000,
        }
      );

    setTracking(true);

    // Refresh timestamp periodically while tracking.
    // This helps keep a stationary bus marked as active.
    heartbeatId.current = window.setInterval(() => {
      if (lastPosition.current) {
        saveLocation(lastPosition.current);
      }
    }, 15000);
  };

  // --------------------------------------------------
  // CLEANUP
  // --------------------------------------------------

  useEffect(() => {
    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(
          watchId.current
        );
      }

      if (heartbeatId.current !== null) {
        window.clearInterval(heartbeatId.current);
      }

      // Mark this bus OFF when leaving the driver page.
      void supabase
        .from("live_locations")
        .update({
          is_tracking: false,
          updated_at: new Date().toISOString(),
        })
        .eq("bus_id", busId);
    };
  }, [busId]);

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Driver GPS Tracking
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Bus ID: {busId}
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-2 text-xs font-bold ${
            tracking
              ? "bg-green-100 text-green-700"
              : "bg-red-100 text-red-600"
          }`}
        >
          {tracking ? "GPS ON" : "GPS OFF"}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">

        <button
          type="button"
          onClick={startGPS}
          disabled={tracking}
          className="rounded-xl bg-green-600 px-5 py-3 font-bold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Start GPS
        </button>

        <button
          type="button"
          onClick={stopGPS}
          disabled={!tracking}
          className="rounded-xl bg-red-600 px-5 py-3 font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Stop GPS
        </button>

      </div>

      <div className="mt-4 rounded-xl bg-slate-50 p-4">
        <p className="text-sm font-semibold text-slate-700">
          {message}
        </p>

        <p className="mt-2 text-xs text-slate-500">
          Coordinates: {coordinates || "Not available"}
        </p>

        {saving && (
          <p className="mt-2 text-xs text-blue-600">
            Saving GPS location...
          </p>
        )}
      </div>

    </div>
  );
}