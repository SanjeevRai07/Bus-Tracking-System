"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase";

type Driver = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string;
};

type Bus = {
  id: string;
  bus_number: string;
  driver_id: string | null;
  route_id: string | null;
  capacity: number | null;
  status: string | null;
};

type RouteItem = {
  id: string;
  route_name: string;
  start_point: string | null;
  end_point: string | null;
};

type DriverForm = {
  full_name: string;
  email: string;
  phone: string;
  bus_id: string;
};

const emptyForm: DriverForm = {
  full_name: "",
  email: "",
  phone: "",
  bus_id: "",
};

export default function AdminDriversPage() {
  const router = useRouter();

  const [drivers, setDrivers] = useState<Driver[]>(
    []
  );

  const [buses, setBuses] = useState<Bus[]>(
    []
  );

  const [routes, setRoutes] = useState<RouteItem[]>(
    []
  );

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [search, setSearch] =
    useState("");

  const [showModal, setShowModal] =
    useState(false);

  const [editingId, setEditingId] =
    useState<string | null>(null);

  const [form, setForm] =
    useState<DriverForm>(
      emptyForm
    );

  /* ==========================================================
     LOAD DATA
     ========================================================== */

  async function loadData() {
    try {
      setError("");

      const {
        data: {
          user,
        },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace(
          "/admin/login"
        );

        return;
      }

      const [
        driversResult,
        busesResult,
        routesResult,
      ] = await Promise.all([
        supabase
          .from("drivers")
          .select(
            "id,full_name,phone,email"
          )
          .order(
            "full_name",
            {
              ascending: true,
            }
          ),

        supabase
          .from("buses")
          .select(
            "id,bus_number,driver_id,route_id,capacity,status"
          )
          .order(
            "bus_number",
            {
              ascending: true,
            }
          ),

        supabase
          .from("routes")
          .select(
            "id,route_name,start_point,end_point"
          )
          .order(
            "route_name",
            {
              ascending: true,
            }
          ),
      ]);

      if (driversResult.error) {
        throw driversResult.error;
      }

      if (busesResult.error) {
        throw busesResult.error;
      }

      if (routesResult.error) {
        throw routesResult.error;
      }

      setDrivers(
        (driversResult.data ??
          []) as Driver[]
      );

      setBuses(
        (busesResult.data ??
          []) as Bus[]
      );

      setRoutes(
        (routesResult.data ??
          []) as RouteItem[]
      );
    } catch (err) {
      console.error(
        "Admin drivers error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load drivers."
      );
    } finally {
      setLoading(false);
    }
  }

  /* ==========================================================
     INITIAL LOAD
     ========================================================== */

  useEffect(() => {
    loadData();
  }, []);

  /* ==========================================================
     REALTIME
     ========================================================== */

  useEffect(() => {
    const channel =
      supabase
        .channel(
          "admin-drivers-page"
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "drivers",
          },
          () => {
            loadData();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "buses",
          },
          () => {
            loadData();
          }
        )
        .subscribe();

    return () => {
      supabase.removeChannel(
        channel
      );
    };
  }, []);

  /* ==========================================================
     BUS HELPERS
     ========================================================== */

  function getDriverBus(
    driverId: string
  ) {
    return buses.find(
      (bus) =>
        bus.driver_id ===
        driverId
    );
  }

  function getRoute(
    routeId: string | null
  ) {
    if (!routeId) {
      return undefined;
    }

    return routes.find(
      (route) =>
        route.id ===
        routeId
    );
  }

  const availableBuses =
    buses.filter(
      (bus) =>
        !bus.driver_id ||
        bus.driver_id ===
          editingId
    );

  /* ==========================================================
     SEARCH
     ========================================================== */

  const filteredDrivers =
    drivers.filter(
      (driver) => {
        const bus =
          getDriverBus(
            driver.id
          );

        const query =
          search
            .toLowerCase()
            .trim();

        if (!query) {
          return true;
        }

        return (
          driver.full_name
            .toLowerCase()
            .includes(query) ||
          driver.email
            .toLowerCase()
            .includes(query) ||
          (
            driver.phone ??
            ""
          )
            .toLowerCase()
            .includes(query) ||
          (
            bus?.bus_number ??
            ""
          )
            .toLowerCase()
            .includes(query)
        );
      }
    );

  /* ==========================================================
     OPEN ADD
     ========================================================== */

  function openAdd() {
    setEditingId(
      null
    );

    setForm(
      emptyForm
    );

    setError("");

    setSuccess("");

    setShowModal(
      true
    );
  }

  /* ==========================================================
     OPEN EDIT
     ========================================================== */

  function openEdit(
    driver: Driver
  ) {
    const bus =
      getDriverBus(
        driver.id
      );

    setEditingId(
      driver.id
    );

    setForm({
      full_name:
        driver.full_name,

      email:
        driver.email,

      phone:
        driver.phone ??
        "",

      bus_id:
        bus?.id ??
        "",
    });

    setError("");

    setSuccess("");

    setShowModal(
      true
    );
  }

  /* ==========================================================
     CLOSE MODAL
     ========================================================== */

  function closeModal() {
    if (saving) {
      return;
    }

    setShowModal(
      false
    );

    setEditingId(
      null
    );

    setForm(
      emptyForm
    );
  }

  /* ==========================================================
     SAVE
     ========================================================== */

  async function saveDriver(
    event: React.FormEvent
  ) {
    event.preventDefault();

    setError("");

    setSuccess("");

    const name =
      form.full_name.trim();

    const email =
      form.email.trim()
        .toLowerCase();

    const phone =
      form.phone.trim()
        ? form.phone.trim()
        : null;

    if (!name) {
      setError(
        "Full name is required."
      );

      return;
    }

    if (!email) {
      setError(
        "Email is required."
      );

      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email
      )
    ) {
      setError(
        "Enter a valid email address."
      );

      return;
    }

    setSaving(
      true
    );

    try {
      /* ======================================================
         ADD DRIVER
         ====================================================== */

      if (!editingId) {
        const {
          data:
            existing,
          error:
            existingError,
        } =
          await supabase
            .from("drivers")
            .select("id")
            .eq(
              "email",
              email
            )
            .maybeSingle();

        if (existingError) {
          throw existingError;
        }

        if (existing) {
          throw new Error(
            "A driver with this email already exists."
          );
        }

        const {
          data:
            newDriver,
          error:
            insertError,
        } =
          await supabase
            .from("drivers")
            .insert({
              full_name:
                name,

              email:
                email,

              phone:
                phone,
            })
            .select(
              "id,full_name,phone,email"
            )
            .single();

        if (insertError) {
          throw insertError;
        }

        if (!newDriver) {
          throw new Error(
            "Driver was not created."
          );
        }

        /* -----------------------------------------------
           ASSIGN BUS
           ----------------------------------------------- */

        if (
          form.bus_id
        ) {
          const {
            error:
              assignError,
          } =
            await supabase
              .from("buses")
              .update({
                driver_id:
                  newDriver.id,
              })
              .eq(
                "id",
                form.bus_id
              );

          if (assignError) {
            throw assignError;
          }
        }

        setSuccess(
          "Driver added successfully."
        );
      }

      /* ======================================================
         EDIT DRIVER
         ====================================================== */

      else {
        const {
          error:
            updateError,
        } =
          await supabase
            .from("drivers")
            .update({
              full_name:
                name,

              email:
                email,

              phone:
                phone,
            })
            .eq(
              "id",
              editingId
            );

        if (updateError) {
          throw updateError;
        }

        /* -----------------------------------------------
           Clear previous assignment
           ----------------------------------------------- */

        const {
          error:
            clearError,
        } =
          await supabase
            .from("buses")
            .update({
              driver_id:
                null,
            })
            .eq(
              "driver_id",
              editingId
            );

        if (clearError) {
          throw clearError;
        }

        /* -----------------------------------------------
           Assign selected bus
           ----------------------------------------------- */

        if (
          form.bus_id
        ) {
          const {
            error:
              assignError,
          } =
            await supabase
              .from("buses")
              .update({
                driver_id:
                  editingId,
              })
              .eq(
                "id",
                form.bus_id
              );

          if (assignError) {
            throw assignError;
          }
        }

        setSuccess(
          "Driver updated successfully."
        );
      }

      await loadData();

      setShowModal(
        false
      );

      setEditingId(
        null
      );

      setForm(
        emptyForm
      );
    } catch (err) {
      console.error(
        "Save driver error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save driver."
      );
    } finally {
      setSaving(
        false
      );
    }
  }

  /* ==========================================================
     DELETE
     ========================================================== */

  async function deleteDriver(
    driver: Driver
  ) {
    const yes =
      window.confirm(
        `Delete ${driver.full_name}?`
      );

    if (!yes) {
      return;
    }

    setError("");

    setSuccess("");

    try {
      /* -----------------------------------------------
         Unassign bus first
         ----------------------------------------------- */

      const {
        error:
          busError,
      } =
        await supabase
          .from("buses")
          .update({
            driver_id:
              null,
          })
          .eq(
            "driver_id",
            driver.id
          );

      if (busError) {
        throw busError;
      }

      /* -----------------------------------------------
         Delete driver
         ----------------------------------------------- */

      const {
        error:
          deleteError,
      } =
        await supabase
          .from("drivers")
          .delete()
          .eq(
            "id",
            driver.id
          );

      if (deleteError) {
        throw deleteError;
      }

      setSuccess(
        "Driver deleted successfully."
      );

      await loadData();
    } catch (err) {
      console.error(
        "Delete driver error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete driver."
      );
    }
  }

  /* ==========================================================
     LOADING
     ========================================================== */

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">

        <div className="rounded-3xl bg-white p-10 text-center shadow-xl">

          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[#005BAC]" />

          <h1 className="mt-5 text-xl font-black text-[#005BAC]">
            Loading Drivers
          </h1>

        </div>

      </main>
    );
  }

  /* ==========================================================
     MAIN UI
     ========================================================== */

  return (
    <main className="min-h-screen bg-slate-100">

      {/* HEADER */}

      <header className="bg-[#005BAC] px-6 py-6 text-white shadow-lg">

        <div className="mx-auto flex max-w-7xl flex-col gap-5 md:flex-row md:items-center md:justify-between">

          <div>

            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-100">
              AJU SMART BUS
            </p>

            <h1 className="mt-1 text-3xl font-black">
              Drivers
            </h1>

            <p className="mt-2 text-sm text-blue-100">
              Manage drivers and bus assignments.
            </p>

          </div>

          <button
            type="button"
            onClick={
              openAdd
            }
            className="rounded-xl bg-white px-6 py-3 font-black text-[#005BAC] shadow-lg hover:bg-blue-50"
          >
            + Add Driver
          </button>

        </div>

      </header>

      {/* CONTENT */}

      <div className="mx-auto max-w-7xl px-6 py-8">

        {/* ALERTS */}

        {error && (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 font-semibold text-red-700">
            ⚠️ {error}
          </div>
        )}

        {success && !error && (
          <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 p-4 font-semibold text-green-700">
            ✓ {success}
          </div>
        )}

        {/* STATS */}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

          <div className="rounded-3xl bg-white p-6 shadow-sm">

            <p className="text-sm font-bold text-slate-400">
              Total Drivers
            </p>

            <p className="mt-2 text-4xl font-black text-slate-900">
              {drivers.length}
            </p>

          </div>

          <div className="rounded-3xl bg-white p-6 shadow-sm">

            <p className="text-sm font-bold text-slate-400">
              Assigned Drivers
            </p>

            <p className="mt-2 text-4xl font-black text-green-600">
              {
                drivers.filter(
                  (driver) =>
                    !!getDriverBus(
                      driver.id
                    )
                ).length
              }
            </p>

          </div>

          <div className="rounded-3xl bg-white p-6 shadow-sm">

            <p className="text-sm font-bold text-slate-400">
              Unassigned Drivers
            </p>

            <p className="mt-2 text-4xl font-black text-orange-500">
              {
                drivers.filter(
                  (driver) =>
                    !getDriverBus(
                      driver.id
                    )
                ).length
              }
            </p>

          </div>

        </div>

        {/* SEARCH */}

        <div className="mt-7 rounded-3xl bg-white p-5 shadow-sm">

          <input
            type="text"
            value={
              search
            }
            onChange={(
              event
            ) =>
              setSearch(
                event.target.value
              )
            }
            placeholder="Search driver, email, phone or bus..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
          />

        </div>

        {/* TABLE */}

        <div className="mt-5 overflow-hidden rounded-3xl bg-white shadow-sm">

          <div className="overflow-x-auto">

            <table className="w-full min-w-[900px]">

              <thead className="bg-slate-50">

                <tr>

                  <th className="px-6 py-5 text-left text-xs font-black uppercase text-slate-400">
                    Driver
                  </th>

                  <th className="px-6 py-5 text-left text-xs font-black uppercase text-slate-400">
                    Contact
                  </th>

                  <th className="px-6 py-5 text-left text-xs font-black uppercase text-slate-400">
                    Bus
                  </th>

                  <th className="px-6 py-5 text-left text-xs font-black uppercase text-slate-400">
                    Route
                  </th>

                  <th className="px-6 py-5 text-right text-xs font-black uppercase text-slate-400">
                    Actions
                  </th>

                </tr>

              </thead>

              <tbody className="divide-y divide-slate-100">

                {filteredDrivers.map(
                  (driver) => {
                    const bus =
                      getDriverBus(
                        driver.id
                      );

                    const route =
                      getRoute(
                        bus?.route_id ??
                          null
                      );

                    return (
                      <tr
                        key={
                          driver.id
                        }
                        className="hover:bg-slate-50"
                      >

                        <td className="px-6 py-5">

                          <div className="flex items-center gap-3">

                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 font-black text-[#005BAC]">
                              {
                                driver.full_name
                                  .charAt(
                                    0
                                  )
                                  .toUpperCase()
                              }
                            </div>

                            <div>

                              <p className="font-black text-slate-900">
                                {
                                  driver.full_name
                                }
                              </p>

                              <p className="text-xs text-slate-400">
                                {
                                  driver.id.slice(
                                    0,
                                    8
                                  )
                                }
                              </p>

                            </div>

                          </div>

                        </td>

                        <td className="px-6 py-5">

                          <p className="text-sm font-bold text-slate-700">
                            {
                              driver.email
                            }
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            {
                              driver.phone ??
                              "No phone"
                            }
                          </p>

                        </td>

                        <td className="px-6 py-5">

                          {bus ? (
                            <span className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-black text-[#005BAC]">
                              🚌{" "}
                              {
                                bus.bus_number
                              }
                            </span>
                          ) : (
                            <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-500">
                              Not assigned
                            </span>
                          )}

                        </td>

                        <td className="px-6 py-5">

                          {route ? (
                            <div>

                              <p className="text-sm font-black text-slate-700">
                                {
                                  route.route_name
                                }
                              </p>

                              <p className="mt-1 text-xs text-slate-400">
                                {
                                  route.start_point ??
                                  "--"
                                }
                                {" → "}
                                {
                                  route.end_point ??
                                  "--"
                                }
                              </p>

                            </div>
                          ) : (
                            <span className="text-sm text-slate-400">
                              No route
                            </span>
                          )}

                        </td>

                        <td className="px-6 py-5">

                          <div className="flex justify-end gap-2">

                            <button
                              type="button"
                              onClick={() =>
                                openEdit(
                                  driver
                                )
                              }
                              className="rounded-xl bg-blue-50 px-4 py-2 text-xs font-black text-[#005BAC] hover:bg-blue-100"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                deleteDriver(
                                  driver
                                )
                              }
                              className="rounded-xl bg-red-50 px-4 py-2 text-xs font-black text-red-600 hover:bg-red-100"
                            >
                              Delete
                            </button>

                          </div>

                        </td>

                      </tr>
                    );
                  }
                )}

              </tbody>

            </table>

          </div>

          {filteredDrivers.length ===
            0 && (
            <div className="p-14 text-center">

              <div className="text-5xl">
                👨‍✈️
              </div>

              <h2 className="mt-4 text-xl font-black text-slate-800">
                No drivers found
              </h2>

              <button
                type="button"
                onClick={
                  openAdd
                }
                className="mt-5 rounded-xl bg-[#005BAC] px-6 py-3 font-black text-white"
              >
                + Add Driver
              </button>

            </div>
          )}

        </div>

      </div>

      {/* ======================================================
          MODAL
      ====================================================== */}

      {showModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4">

          <div className="w-full max-w-xl rounded-3xl bg-white shadow-2xl">

            <div className="flex items-center justify-between rounded-t-3xl bg-[#005BAC] px-7 py-6 text-white">

              <div>

                <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                  DRIVER MANAGEMENT
                </p>

                <h2 className="mt-1 text-2xl font-black">
                  {editingId
                    ? "Edit Driver"
                    : "Add Driver"}
                </h2>

              </div>

              <button
                type="button"
                onClick={
                  closeModal
                }
                disabled={
                  saving
                }
                className="text-3xl text-white/80 hover:text-white"
              >
                ×
              </button>

            </div>

            <form
              onSubmit={
                saveDriver
              }
              className="space-y-5 p-7"
            >

              <div>

                <label className="mb-2 block text-sm font-black text-slate-700">
                  Full Name *
                </label>

                <input
                  type="text"
                  value={
                    form.full_name
                  }
                  onChange={(
                    event
                  ) =>
                    setForm(
                      (
                        current
                      ) => ({
                        ...current,
                        full_name:
                          event
                            .target
                            .value,
                      })
                    )
                  }
                  placeholder="Enter full name"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                />

              </div>

              <div>

                <label className="mb-2 block text-sm font-black text-slate-700">
                  Email *
                </label>

                <input
                  type="email"
                  value={
                    form.email
                  }
                  onChange={(
                    event
                  ) =>
                    setForm(
                      (
                        current
                      ) => ({
                        ...current,
                        email:
                          event
                            .target
                            .value,
                      })
                    )
                  }
                  placeholder="driver@example.com"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                />

              </div>

              <div>

                <label className="mb-2 block text-sm font-black text-slate-700">
                  Phone
                </label>

                <input
                  type="tel"
                  value={
                    form.phone
                  }
                  onChange={(
                    event
                  ) =>
                    setForm(
                      (
                        current
                      ) => ({
                        ...current,
                        phone:
                          event
                            .target
                            .value,
                      })
                    )
                  }
                  placeholder="+91 XXXXX XXXXX"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                />

              </div>

              <div>

                <label className="mb-2 block text-sm font-black text-slate-700">
                  Assign Bus
                </label>

                <select
                  value={
                    form.bus_id
                  }
                  onChange={(
                    event
                  ) =>
                    setForm(
                      (
                        current
                      ) => ({
                        ...current,
                        bus_id:
                          event
                            .target
                            .value,
                      })
                    )
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                >

                  <option value="">
                    -- No Bus Assigned --
                  </option>

                  {availableBuses.map(
                    (bus) => (
                      <option
                        key={
                          bus.id
                        }
                        value={
                          bus.id
                        }
                      >
                        🚌{" "}
                        {
                          bus.bus_number
                        }
                      </option>
                    )
                  )}

                </select>

              </div>

              <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={
                    closeModal
                  }
                  disabled={
                    saving
                  }
                  className="rounded-2xl border border-slate-200 px-6 py-3 font-black text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    saving
                  }
                  className="rounded-2xl bg-[#005BAC] px-7 py-3 font-black text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Create Driver"}
                </button>

              </div>

            </form>

          </div>

        </div>
      )}

    </main>
  );
}