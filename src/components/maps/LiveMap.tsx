"use client";

import { useEffect, useRef, useState } from "react";

/* ============================================================
   TYPES
   ============================================================ */

export type LiveMapBus = {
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

interface LiveMapProps {
  buses: LiveMapBus[];

  /*
   * Existing dashboards may use either:
   * height
   * or heightClassName
   *
   * Both are supported.
   */
  height?: string;

  heightClassName?: string;

  showStatus?: boolean;

  autoFit?: boolean;
}

/* ============================================================
   GOOGLE MAPS TYPES
   ============================================================

   Google Maps is loaded dynamically in the browser.
   We intentionally use `any` here so TypeScript does not
   require the Google Maps namespace definitions.
   ============================================================ */

type GoogleMaps = any;
type GoogleMap = any;
type GoogleMarker = any;
type GoogleInfoWindow = any;

/* ============================================================
   GOOGLE MAPS LOADER
   ============================================================ */

let googleMapsPromise: Promise<GoogleMaps> | null =
  null;

function loadGoogleMaps(): Promise<GoogleMaps> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error(
        "Google Maps can only be loaded in the browser."
      )
    );
  }

  const browserWindow =
    window as any;

  /* ----------------------------------------------------------
     Already loaded
     ---------------------------------------------------------- */

  if (
    browserWindow.google &&
    browserWindow.google.maps
  ) {
    return Promise.resolve(
      browserWindow.google.maps
    );
  }

  /* ----------------------------------------------------------
     Already loading
     ---------------------------------------------------------- */

  if (googleMapsPromise) {
    return googleMapsPromise;
  }

  /* ----------------------------------------------------------
     API KEY
     ---------------------------------------------------------- */

  const apiKey =
    process.env
      .NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    return Promise.reject(
      new Error(
        "Google Maps API key is missing. Please configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY."
      )
    );
  }

  /* ----------------------------------------------------------
     Start loading
     ---------------------------------------------------------- */

  googleMapsPromise =
    new Promise<GoogleMaps>(
      (resolve, reject) => {
        const existingScript =
          document.querySelector(
            'script[data-aju-google-maps="true"]'
          ) as HTMLScriptElement | null;

        /* ------------------------------------------------------
           Existing Google Maps script
           ------------------------------------------------------ */

        if (existingScript) {
          const onLoad =
            () => {
              const currentWindow =
                window as any;

              if (
                currentWindow.google &&
                currentWindow.google.maps
              ) {
                resolve(
                  currentWindow.google.maps
                );
              } else {
                reject(
                  new Error(
                    "Google Maps loaded, but the Maps API is unavailable."
                  )
                );
              }
            };

          const onError =
            () => {
              reject(
                new Error(
                  "Google Maps script failed to load."
                )
              );
            };

          existingScript.addEventListener(
            "load",
            onLoad,
            { once: true }
          );

          existingScript.addEventListener(
            "error",
            onError,
            { once: true }
          );

          return;
        }

        /* ------------------------------------------------------
           Create script
           ------------------------------------------------------ */

        const script =
          document.createElement(
            "script"
          );

        script.src =
          "https://maps.googleapis.com/maps/api/js" +
          `?key=${encodeURIComponent(
            apiKey
          )}` +
          "&v=weekly";

        script.async = true;
        script.defer = true;

        script.setAttribute(
          "data-aju-google-maps",
          "true"
        );

        /* ------------------------------------------------------
           Script loaded
           ------------------------------------------------------ */

        script.onload = () => {
          const currentWindow =
            window as any;

          if (
            currentWindow.google &&
            currentWindow.google.maps
          ) {
            resolve(
              currentWindow.google.maps
            );
          } else {
            reject(
              new Error(
                "Google Maps loaded, but the Maps API is unavailable."
              )
            );
          }
        };

        /* ------------------------------------------------------
           Script failed
           ------------------------------------------------------ */

        script.onerror = () => {
          reject(
            new Error(
              "Unable to load Google Maps. Check the API key, Maps JavaScript API, billing, and allowed domains."
            )
          );
        };

        document.head.appendChild(
          script
        );
      }
    ).catch((error) => {
      googleMapsPromise = null;
      throw error;
    });

  return googleMapsPromise;
}

/* ============================================================
   HELPERS
   ============================================================ */

function getBusNumber(
  bus: LiveMapBus
): string {
  if (
    bus.bus_number &&
    bus.bus_number.trim()
  ) {
    return bus.bus_number;
  }

  if (
    bus.busNumber &&
    bus.busNumber.trim()
  ) {
    return bus.busNumber;
  }

  return `BUS ${bus.id.slice(
    0,
    8
  )}`;
}

/* ------------------------------------------------------------
   Get timestamp
   ------------------------------------------------------------ */

function getUpdatedAt(
  bus: LiveMapBus
): string | null {
  return (
    bus.updated_at ??
    bus.updatedAt ??
    null
  );
}

/* ------------------------------------------------------------
   Validate GPS coordinates
   ------------------------------------------------------------ */

function isValidCoordinate(
  latitude: number,
  longitude: number
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/* ------------------------------------------------------------
   Live GPS check
   ------------------------------------------------------------ */

function isBusLive(
  updatedAt: string | null
): boolean {
  if (!updatedAt) {
    return false;
  }

  const timestamp =
    new Date(updatedAt).getTime();

  if (Number.isNaN(timestamp)) {
    return false;
  }

  /*
   * GPS is considered live when the last update
   * happened within 90 seconds.
   */
  return (
    Date.now() - timestamp <=
    90_000
  );
}

/* ------------------------------------------------------------
   Format update time
   ------------------------------------------------------------ */

function formatUpdatedTime(
  updatedAt: string | null
): string {
  if (!updatedAt) {
    return "Unknown";
  }

  const date =
    new Date(updatedAt);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "Unknown";
  }

  return date.toLocaleTimeString(
    [],
    {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }
  );
}

/* ============================================================
   BUS SVG MARKER
   ============================================================ */

function createBusMarkerIcon(
  bus: LiveMapBus
): string {
  const live =
    isBusLive(
      getUpdatedAt(bus)
    );

  const background =
    live
      ? "#005BAC"
      : "#64748B";

  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="78"
      viewBox="0 0 64 78"
    >

      <!-- Shadow -->
      <ellipse
        cx="32"
        cy="72"
        rx="21"
        ry="5"
        fill="rgba(15,23,42,0.25)"
      />

      <!-- Location pin -->
      <path
        d="
          M32 3
          C18.2 3 7 14.2 7 28
          C7 45 32 70 32 70
          C32 70 57 45 57 28
          C57 14.2 45.8 3 32 3
          Z
        "
        fill="${background}"
        stroke="white"
        stroke-width="3"
      />

      <!-- Bus -->
      <rect
        x="18"
        y="17"
        width="28"
        height="22"
        rx="5"
        fill="white"
      />

      <!-- Windows -->
      <rect
        x="21"
        y="20"
        width="9"
        height="7"
        rx="1.5"
        fill="#93C5FD"
      />

      <rect
        x="34"
        y="20"
        width="9"
        height="7"
        rx="1.5"
        fill="#93C5FD"
      />

      <!-- Front -->
      <rect
        x="21"
        y="30"
        width="22"
        height="5"
        rx="1.5"
        fill="#DBEAFE"
      />

      <!-- Wheels -->
      <circle
        cx="23"
        cy="40"
        r="4"
        fill="#0F172A"
      />

      <circle
        cx="41"
        cy="40"
        r="4"
        fill="#0F172A"
      />

      <!-- Lights -->
      <circle
        cx="20"
        cy="35"
        r="1.5"
        fill="#FACC15"
      />

      <circle
        cx="44"
        cy="35"
        r="1.5"
        fill="#FACC15"
      />

    </svg>
  `;

  return (
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(svg)
  );
}

/* ============================================================
   INFO WINDOW
   ============================================================ */

function createInfoWindowContent(
  bus: LiveMapBus
): string {
  const busNumber =
    getBusNumber(bus);

  const updatedAt =
    getUpdatedAt(bus);

  const live =
    isBusLive(updatedAt);

  const statusBackground =
    live
      ? "#DCFCE7"
      : "#F1F5F9";

  const statusColor =
    live
      ? "#15803D"
      : "#475569";

  const driver =
    bus.driverName ||
    "Not available";

  const route =
    bus.routeName ||
    "Not assigned";

  const latitude =
    Number(bus.latitude);

  const longitude =
    Number(bus.longitude);

  return `
    <div
      style="
        width:280px;
        max-width:280px;
        padding:17px;
        box-sizing:border-box;
        font-family:Arial,Helvetica,sans-serif;
        color:#0F172A;
      "
    >

      <!-- HEADER -->
      <div
        style="
          display:flex;
          align-items:flex-start;
          justify-content:space-between;
          gap:12px;
        "
      >

        <div>

          <div
            style="
              font-size:10px;
              font-weight:800;
              letter-spacing:1.4px;
              color:#64748B;
              text-transform:uppercase;
            "
          >
            AJU SMART BUS
          </div>

          <div
            style="
              margin-top:5px;
              font-size:21px;
              font-weight:800;
              color:#0F172A;
            "
          >
            🚌 ${busNumber}
          </div>

        </div>

        <div
          style="
            padding:5px 9px;
            border-radius:999px;
            background:${statusBackground};
            color:${statusColor};
            font-size:10px;
            font-weight:800;
            white-space:nowrap;
          "
        >
          ${live ? "● LIVE" : "STALE"}
        </div>

      </div>

      <!-- DIVIDER -->
      <div
        style="
          width:100%;
          height:1px;
          margin:15px 0;
          background:#E2E8F0;
        "
      ></div>

      <!-- DRIVER -->
      <div
        style="
          margin-bottom:12px;
        "
      >

        <div
          style="
            font-size:11px;
            color:#64748B;
            margin-bottom:3px;
          "
        >
          Driver
        </div>

        <div
          style="
            font-size:13px;
            font-weight:700;
            color:#0F172A;
          "
        >
          ${driver}
        </div>

      </div>

      <!-- ROUTE -->
      <div
        style="
          margin-bottom:12px;
        "
      >

        <div
          style="
            font-size:11px;
            color:#64748B;
            margin-bottom:3px;
          "
        >
          Route
        </div>

        <div
          style="
            font-size:13px;
            font-weight:700;
            color:#0F172A;
          "
        >
          ${route}
        </div>

      </div>

      <!-- COORDINATES -->
      <div
        style="
          display:grid;
          grid-template-columns:1fr 1fr;
          gap:10px;
          margin-bottom:12px;
        "
      >

        <div
          style="
            padding:9px;
            border-radius:10px;
            background:#F8FAFC;
          "
        >

          <div
            style="
              font-size:10px;
              color:#64748B;
              margin-bottom:3px;
            "
          >
            Latitude
          </div>

          <div
            style="
              font-size:11px;
              font-weight:800;
              color:#0F172A;
              word-break:break-all;
            "
          >
            ${latitude.toFixed(6)}
          </div>

        </div>

        <div
          style="
            padding:9px;
            border-radius:10px;
            background:#F8FAFC;
          "
        >

          <div
            style="
              font-size:10px;
              color:#64748B;
              margin-bottom:3px;
            "
          >
            Longitude
          </div>

          <div
            style="
              font-size:11px;
              font-weight:800;
              color:#0F172A;
              word-break:break-all;
            "
          >
            ${longitude.toFixed(6)}
          </div>

        </div>

      </div>

      <!-- LAST UPDATE -->
      <div
        style="
          padding-top:3px;
          font-size:11px;
          color:#64748B;
        "
      >
        Last GPS update:
        <strong
          style="
            color:#334155;
          "
        >
          ${formatUpdatedTime(
            updatedAt
          )}
        </strong>
      </div>

    </div>
  `;
}

/* ============================================================
   LIVE MAP COMPONENT
   ============================================================ */

export default function LiveMap({
  buses,
  height = "560px",
  heightClassName,
  showStatus = true,
  autoFit = true,
}: LiveMapProps) {
  /* ==========================================================
     MAP CONTAINER
     ========================================================== */

  const mapContainerRef =
    useRef<HTMLDivElement | null>(
      null
    );

  /* ==========================================================
     MAP INSTANCE
     ========================================================== */

  const mapRef =
    useRef<GoogleMap | null>(
      null
    );

  /* ==========================================================
     MARKERS
     ========================================================== */

  const markersRef =
    useRef<
      Record<
        string,
        GoogleMarker
      >
    >({});

  /* ==========================================================
     INFO WINDOWS
     ========================================================== */

  const infoWindowsRef =
    useRef<
      Record<
        string,
        GoogleInfoWindow
      >
    >({});

  /* ==========================================================
     LATEST BUS DATA
     ========================================================== */

  const busDataRef =
    useRef<
      Record<
        string,
        LiveMapBus
      >
    >({});

  /* ==========================================================
     CURRENT MARKER POSITIONS
     ========================================================== */

  const markerPositionsRef =
    useRef<
      Record<
        string,
        {
          latitude: number;
          longitude: number;
        }
      >
    >({});

  /* ==========================================================
     ANIMATION FRAMES
     ========================================================== */

  const animationFramesRef =
    useRef<
      Record<
        string,
        number
      >
    >({});

  /* ==========================================================
     MAP INITIALIZATION
     ========================================================== */

  const mapInitializedRef =
    useRef(false);

  /* ==========================================================
     AUTO FIT
     ========================================================== */

  const hasFittedMapRef =
    useRef(false);

  const previousBusCountRef =
    useRef(0);

  /* ==========================================================
     STATE
     ========================================================== */

  const [mapReady, setMapReady] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  /* ==========================================================
     INITIALIZE GOOGLE MAP
     ========================================================== */

  useEffect(() => {
    let cancelled = false;

    async function initializeMap() {
      try {
        setLoading(true);
        setError("");

        const maps =
          await loadGoogleMaps();

        if (cancelled) {
          return;
        }

        if (
          !mapContainerRef.current
        ) {
          return;
        }

        if (
          mapInitializedRef.current
        ) {
          return;
        }

        mapInitializedRef.current =
          true;

        /* ------------------------------------------------------
           CREATE MAP
           ------------------------------------------------------ */

        const map =
          new maps.Map(
            mapContainerRef.current,
            {
              /*
               * Initial viewport only.
               * No fake bus location is created.
               */
              center: {
                lat: 22.8046,
                lng: 86.2029,
              },

              zoom: 13,

              mapTypeId:
                maps.MapTypeId.ROADMAP,

              /* Map type selector */
              mapTypeControl: true,

              mapTypeControlOptions: {
                style:
                  maps
                    .MapTypeControlStyle
                    .HORIZONTAL_BAR,

                position:
                  maps.ControlPosition
                    .TOP_RIGHT,

                mapTypeIds: [
                  maps.MapTypeId
                    .ROADMAP,

                  maps.MapTypeId
                    .SATELLITE,

                  maps.MapTypeId
                    .HYBRID,

                  maps.MapTypeId
                    .TERRAIN,
                ],
              },

              /* Zoom */
              zoomControl: true,

              zoomControlOptions: {
                position:
                  maps.ControlPosition
                    .RIGHT_CENTER,
              },

              /* Fullscreen */
              fullscreenControl: true,

              fullscreenControlOptions: {
                position:
                  maps.ControlPosition
                    .RIGHT_TOP,
              },

              /* Street View */
              streetViewControl: true,

              streetViewControlOptions: {
                position:
                  maps.ControlPosition
                    .RIGHT_CENTER,
              },

              /* Map interaction */
              gestureHandling:
                "greedy",

              clickableIcons: true,

              disableDefaultUI:
                false,
            }
          );

        mapRef.current =
          map;

        if (!cancelled) {
          setMapReady(true);
          setLoading(false);
        }
      } catch (err) {
        console.error(
          "LiveMap initialization error:",
          err
        );

        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Google Maps failed to load."
          );

          setLoading(false);
        }
      }
    }

    initializeMap();

    /* ========================================================
       CLEANUP
       ======================================================== */

    return () => {
      cancelled = true;

      /* Stop animations */
      Object.values(
        animationFramesRef.current
      ).forEach(
        (frameId) => {
          cancelAnimationFrame(
            frameId
          );
        }
      );

      animationFramesRef.current =
        {};

      /* Remove markers */
      Object.values(
        markersRef.current
      ).forEach(
        (marker) => {
          marker.setMap(null);
        }
      );

      /* Close info windows */
      Object.values(
        infoWindowsRef.current
      ).forEach(
        (infoWindow) => {
          infoWindow.close();
        }
      );

      markersRef.current =
        {};

      infoWindowsRef.current =
        {};

      busDataRef.current =
        {};

      markerPositionsRef.current =
        {};

      mapRef.current =
        null;

      mapInitializedRef.current =
        false;

      setMapReady(false);
    };
  }, []);

  /* ==========================================================
     UPDATE BUS MARKERS
     ========================================================== */

  useEffect(() => {
    if (
      !mapReady ||
      !mapRef.current
    ) {
      return;
    }

    const browserWindow =
      window as any;

    if (
      !browserWindow.google ||
      !browserWindow.google.maps
    ) {
      return;
    }

    const maps =
      browserWindow.google.maps;

    const map =
      mapRef.current;

    /* ----------------------------------------------------------
       Only real/valid GPS locations
       ---------------------------------------------------------- */

    const validBuses =
      buses.filter((bus) => {
        const latitude =
          Number(bus.latitude);

        const longitude =
          Number(bus.longitude);

        return isValidCoordinate(
          latitude,
          longitude
        );
      });

    /* ----------------------------------------------------------
       Save latest data
       ---------------------------------------------------------- */

    busDataRef.current =
      {};

    validBuses.forEach(
      (bus) => {
        busDataRef.current[
          bus.id
        ] = bus;
      }
    );

    /* ----------------------------------------------------------
       Active bus IDs
       ---------------------------------------------------------- */

    const activeBusIds =
      new Set(
        validBuses.map(
          (bus) => bus.id
        )
      );

    /* ==========================================================
       REMOVE OLD MARKERS
       ========================================================== */

    Object.keys(
      markersRef.current
    ).forEach((busId) => {
      if (
        activeBusIds.has(busId)
      ) {
        return;
      }

      const marker =
        markersRef.current[
          busId
        ];

      if (marker) {
        marker.setMap(null);
      }

      const infoWindow =
        infoWindowsRef.current[
          busId
        ];

      if (infoWindow) {
        infoWindow.close();
      }

      const frame =
        animationFramesRef.current[
          busId
        ];

      if (frame) {
        cancelAnimationFrame(
          frame
        );
      }

      delete markersRef.current[
        busId
      ];

      delete infoWindowsRef.current[
        busId
      ];

      delete markerPositionsRef.current[
        busId
      ];

      delete animationFramesRef.current[
        busId
      ];
    });

    /* ==========================================================
       CREATE / UPDATE MARKERS
       ========================================================== */

    validBuses.forEach(
      (bus) => {
        const latitude =
          Number(bus.latitude);

        const longitude =
          Number(bus.longitude);

        const targetPosition = {
          lat: latitude,
          lng: longitude,
        };

        let marker =
          markersRef.current[
            bus.id
          ];

        /* ======================================================
           CREATE NEW MARKER
           ====================================================== */

        if (!marker) {
          marker =
            new maps.Marker({
              map,

              position:
                targetPosition,

              title:
                getBusNumber(bus),

              icon: {
                url:
                  createBusMarkerIcon(
                    bus
                  ),

                scaledSize:
                  new maps.Size(
                    52,
                    64
                  ),

                anchor:
                  new maps.Point(
                    26,
                    64
                  ),
              },

              optimized: true,

              zIndex: 100,
            });

          markersRef.current[
            bus.id
          ] = marker;

          markerPositionsRef.current[
            bus.id
          ] = {
            latitude,
            longitude,
          };

          /* ----------------------------------------------------
             INFO WINDOW
             ---------------------------------------------------- */

          const infoWindow =
            new maps.InfoWindow({
              content:
                createInfoWindowContent(
                  bus
                ),
            });

          infoWindowsRef.current[
            bus.id
          ] = infoWindow;

          /* ----------------------------------------------------
             CLICK
             ---------------------------------------------------- */

          marker.addListener(
            "click",
            () => {
              const currentBus =
                busDataRef.current[
                  bus.id
                ];

              if (!currentBus) {
                return;
              }

              const currentInfoWindow =
                infoWindowsRef.current[
                  bus.id
                ];

              if (
                !currentInfoWindow
              ) {
                return;
              }

              currentInfoWindow.setContent(
                createInfoWindowContent(
                  currentBus
                )
              );

              currentInfoWindow.open({
                map,

                anchor:
                  marker,
              });
            }
          );

          return;
        }

        /* ======================================================
           UPDATE ICON
           ====================================================== */

        marker.setIcon({
          url:
            createBusMarkerIcon(
              bus
            ),

          scaledSize:
            new maps.Size(
              52,
              64
            ),

          anchor:
            new maps.Point(
              26,
              64
            ),
        });

        marker.setTitle(
          getBusNumber(bus)
        );

        /* ======================================================
           UPDATE INFO WINDOW
           ====================================================== */

        const infoWindow =
          infoWindowsRef.current[
            bus.id
          ];

        if (infoWindow) {
          infoWindow.setContent(
            createInfoWindowContent(
              bus
            )
          );
        }

        /* ======================================================
           PREVIOUS POSITION
           ====================================================== */

        const previousPosition =
          markerPositionsRef.current[
            bus.id
          ];

        if (!previousPosition) {
          marker.setPosition(
            targetPosition
          );

          markerPositionsRef.current[
            bus.id
          ] = {
            latitude,
            longitude,
          };

          return;
        }

        /* ======================================================
           SAME POSITION
           ====================================================== */

        if (
          previousPosition.latitude ===
            latitude &&
          previousPosition.longitude ===
            longitude
        ) {
          return;
        }

        /* ======================================================
           CANCEL OLD ANIMATION
           ====================================================== */

        const oldFrame =
          animationFramesRef.current[
            bus.id
          ];

        if (oldFrame) {
          cancelAnimationFrame(
            oldFrame
          );
        }

        /* ======================================================
           SMOOTH MOVEMENT
           ====================================================== */

        const startLatitude =
          previousPosition.latitude;

        const startLongitude =
          previousPosition.longitude;

        const startTime =
          performance.now();

        const duration =
          1000;

        const animate =
          (
            currentTime: number
          ) => {
            const elapsed =
              currentTime -
              startTime;

            const rawProgress =
              Math.min(
                elapsed /
                  duration,
                1
              );

            /*
             * Ease-out cubic.
             */
            const progress =
              1 -
              Math.pow(
                1 -
                  rawProgress,
                3
              );

            const currentLatitude =
              startLatitude +
              (latitude -
                startLatitude) *
                progress;

            const currentLongitude =
              startLongitude +
              (longitude -
                startLongitude) *
                progress;

            marker.setPosition({
              lat:
                currentLatitude,

              lng:
                currentLongitude,
            });

            if (
              rawProgress < 1
            ) {
              animationFramesRef.current[
                bus.id
              ] =
                requestAnimationFrame(
                  animate
                );

              return;
            }

            markerPositionsRef.current[
              bus.id
            ] = {
              latitude,
              longitude,
            };

            delete animationFramesRef.current[
              bus.id
            ];
          };

        animationFramesRef.current[
          bus.id
        ] =
          requestAnimationFrame(
            animate
          );
      }
    );

    /* ==========================================================
       AUTO FIT
       ========================================================== */

    if (
      autoFit &&
      validBuses.length > 0
    ) {
      const currentBusCount =
        validBuses.length;

      const busCountChanged =
        previousBusCountRef.current !==
        currentBusCount;

      const shouldFit =
        !hasFittedMapRef.current ||
        busCountChanged;

      if (shouldFit) {
        const bounds =
          new maps.LatLngBounds();

        validBuses.forEach(
          (bus) => {
            bounds.extend({
              lat: Number(
                bus.latitude
              ),

              lng: Number(
                bus.longitude
              ),
            });
          }
        );

        map.fitBounds(
          bounds,
          80
        );

        /* ------------------------------------------------------
           Single bus zoom
           ------------------------------------------------------ */

        if (
          validBuses.length ===
          1
        ) {
          window.setTimeout(
            () => {
              if (
                mapRef.current
              ) {
                mapRef.current.setZoom(
                  16
                );
              }
            },
            300
          );
        }

        hasFittedMapRef.current =
          true;
      }

      previousBusCountRef.current =
        currentBusCount;
    }

    /* ==========================================================
       NO LIVE BUSES
       ========================================================== */

    if (
      validBuses.length === 0
    ) {
      hasFittedMapRef.current =
        false;

      previousBusCountRef.current =
        0;
    }
  }, [
    buses,
    mapReady,
    autoFit,
  ]);

  /* ==========================================================
     BUS COUNT
     ========================================================== */

  const liveBusCount =
    buses.filter((bus) =>
      isValidCoordinate(
        Number(bus.latitude),
        Number(bus.longitude)
      )
    ).length;

  /* ==========================================================
     MAP HEIGHT
     ==========================================================

     `heightClassName` is supported because your existing
     Admin and Student dashboards already pass this prop.

     If heightClassName exists, it controls height through
     Tailwind.

     Otherwise the inline `height` value is used.
     ========================================================== */

  const mapHeightStyle =
    heightClassName
      ? undefined
      : {
          height,
        };

  /* ==========================================================
     RENDER
     ========================================================== */

  return (
    <div
      className={[
        "relative w-full overflow-hidden rounded-[28px] border border-slate-200 bg-slate-100 shadow-xl",
        heightClassName ||
          "",
      ].join(" ")}
      style={
        mapHeightStyle
      }
    >

      {/* ======================================================
          GOOGLE MAP CONTAINER
          ====================================================== */}

      <div
        ref={mapContainerRef}
        className="absolute inset-0"
      />

      {/* ======================================================
          LOADING
          ====================================================== */}

      {loading && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-100">
          <div className="rounded-3xl bg-white px-8 py-7 text-center shadow-2xl">

            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[#005BAC]" />

            <h3 className="mt-5 text-lg font-black text-slate-900">
              Loading Live Map
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Connecting to Google Maps...
            </p>

          </div>
        </div>
      )}

      {/* ======================================================
          ERROR
          ====================================================== */}

      {error && (
        <div className="absolute left-4 right-4 top-4 z-40 rounded-2xl border border-red-200 bg-red-50 p-5 shadow-xl">

          <div className="flex items-start gap-3">

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
              ⚠️
            </div>

            <div>

              <p className="font-black text-red-700">
                Live Map Error
              </p>

              <p className="mt-1 text-sm leading-6 text-red-600">
                {error}
              </p>

            </div>

          </div>

        </div>
      )}

      {/* ======================================================
          STATUS
          ====================================================== */}

      {showStatus &&
        !loading &&
        !error && (
          <div className="absolute left-4 top-4 z-20">

            <div className="rounded-2xl border border-white/80 bg-white/95 px-5 py-4 shadow-xl backdrop-blur-md">

              <div className="flex items-center gap-3">

                <span
                  className={`h-3 w-3 rounded-full ${
                    liveBusCount > 0
                      ? "animate-pulse bg-green-500"
                      : "bg-slate-400"
                  }`}
                />

                <div>

                  <p className="text-sm font-black text-slate-900">
                    {liveBusCount > 0
                      ? `${liveBusCount} ${
                          liveBusCount ===
                          1
                            ? "Bus"
                            : "Buses"
                        } Live`
                      : "Waiting for GPS"}
                  </p>

                  <p className="mt-0.5 text-xs text-slate-500">
                    {liveBusCount >
                    0
                      ? "Real-time bus tracking"
                      : "Waiting for driver location"}
                  </p>

                </div>

              </div>

            </div>

          </div>
        )}

      {/* ======================================================
          BOTTOM LABEL
          ====================================================== */}

      {!loading &&
        !error && (
          <div className="absolute bottom-4 left-4 z-20">

            <div className="rounded-xl border border-white/80 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-md">

              <div className="flex items-center gap-2 text-xs font-bold text-slate-600">

                <span>
                  🚌
                </span>

                <span>
                  Live Bus Tracking
                </span>

              </div>

            </div>

          </div>
        )}

    </div>
  );
}