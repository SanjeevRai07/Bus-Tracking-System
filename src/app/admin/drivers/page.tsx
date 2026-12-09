
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

// ============================================================
// TYPES
// ============================================================

type Driver = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string;
  license_no: string | null;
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
  license_no: string;
  password: string;
  bus_id: string;
};

const emptyForm: DriverForm = {
  full_name: "",
  email: "",
  phone: "",
  license_no: "",
  password: "",
  bus_id: "",
};

// ============================================================
// PASSWORD VALIDATION
// ============================================================

function validPassword(password: string) {
  return (
    password.length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function AdminDriversPage() {
  const router = useRouter();

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState<DriverForm>(emptyForm);

  // ==========================================================
  // LOAD DRIVERS, BUSES AND ROUTES
  // ==========================================================

  const loadData = useCallback(async () => {
    try {
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/admin/login");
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
            "id,full_name,phone,email,license_no"
          )
          .order("full_name", {
            ascending: true,
          }),

        supabase
          .from("buses")
          .select(
            "id,bus_number,driver_id,route_id,capacity,status"
          )
          .order("bus_number", {
            ascending: true,
          }),

        supabase
          .from("routes")
          .select(
            "id,route_name,start_point,end_point"
          )
          .order("route_name", {
            ascending: true,
          }),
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

      setDrivers((driversResult.data ?? []) as Driver[]);
      setBuses((busesResult.data ?? []) as Bus[]);
      setRoutes((routesResult.data ?? []) as RouteItem[]);

    } catch (err) {
      console.error("Admin drivers error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load drivers."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  // ==========================================================
  // INITIAL LOAD
  // ==========================================================

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ==========================================================
  // REALTIME UPDATES
  // ==========================================================

  useEffect(() => {
    const channel = supabase
      .channel("admin-drivers-page")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "drivers",
        },
        () => {
          void loadData();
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
          void loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  // ==========================================================
  // BUS HELPERS
  // ==========================================================

  function getDriverBus(driverId: string) {
    return buses.find(
      (bus) => bus.driver_id === driverId
    );
  }

  function getRoute(routeId: string | null) {
    if (!routeId) return undefined;

    return routes.find(
      (route) => route.id === routeId
    );
  }

  const availableBuses = useMemo(
    () =>
      buses.filter(
        (bus) =>
          !bus.driver_id ||
          bus.driver_id === editingId
      ),
    [buses, editingId]
  );

  // ==========================================================
  // SEARCH
  // ==========================================================

  const filteredDrivers = useMemo(() => {
    const query = search.toLowerCase().trim();

    if (!query) return drivers;

    return drivers.filter((driver) => {
      const bus = getDriverBus(driver.id);

      return (
        driver.full_name.toLowerCase().includes(query) ||
        driver.email.toLowerCase().includes(query) ||
        (driver.phone ?? "").toLowerCase().includes(query) ||
        (driver.license_no ?? "").toLowerCase().includes(query) ||
        (bus?.bus_number ?? "").toLowerCase().includes(query)
      );
    });
  }, [drivers, buses, search]);

  // ==========================================================
  // STATISTICS
  // ==========================================================

  const assignedDrivers = drivers.filter(
    (driver) => !!getDriverBus(driver.id)
  ).length;

  const unassignedDrivers =
    drivers.length - assignedDrivers;

  // ==========================================================
  // OPEN ADD
  // ==========================================================

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ==========================================================
  // OPEN EDIT
  // ==========================================================

  function openEdit(driver: Driver) {
    const bus = getDriverBus(driver.id);

    setEditingId(driver.id);

    setForm({
      full_name: driver.full_name,
      email: driver.email,
      phone: driver.phone ?? "",
      license_no: driver.license_no ?? "",
      password: "",
      bus_id: bus?.id ?? "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ==========================================================
  // CLOSE MODAL
  // ==========================================================

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  }

  // ==========================================================
  // SECURE ADMIN API REQUEST
  // ==========================================================

  async function sendDriverRequest(
    method: "POST" | "PATCH" | "DELETE",
    body: Record<string, unknown>
  ) {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session?.access_token) {
      throw new Error(
        "Admin session expired. Please log in again."
      );
    }

    const response = await fetch("/api/admin/drivers", {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error || "Driver operation failed."
      );
    }

    return result;
  }

  // ==========================================================
  // CREATE / EDIT DRIVER
  // ==========================================================

  async function saveDriver(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const name = form.full_name.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim() || null;
    const licenseNo = form.license_no.trim() || null;
    const password = form.password;

    if (!name || !email) {
      setError("Driver name and email are required.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid driver email address.");
      return;
    }

    if (!editingId && !password) {
      setError("Driver login password is required.");
      return;
    }

    if (password && !validPassword(password)) {
      setError(
        "Password must contain at least 8 characters, including uppercase, lowercase, number and special character."
      );
      return;
    }

    setSaving(true);

    try {
      const body: Record<string, unknown> = {
        full_name: name,
        email,
        phone,
        license_no: licenseNo,
        bus_id: form.bus_id || null,
      };

      if (editingId) {
        body.id = editingId;
      }

      if (password) {
        body.password = password;
      }

      const result = await sendDriverRequest(
        editingId ? "PATCH" : "POST",
        body
      );

      const wasEditing = Boolean(editingId);

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      setSuccess(
        result.message ||
          (wasEditing
            ? "Driver updated successfully."
            : "Driver login account created successfully.")
      );

      await loadData();

    } catch (err) {
      console.error("Save driver error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save driver."
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // DELETE DRIVER + LOGIN
  // ==========================================================

  async function deleteDriver(driver: Driver) {
    const yes = window.confirm(
      `Delete ${driver.full_name} and their login account?\n\nTheir assigned bus will be unassigned. This action cannot be undone.`
    );

    if (!yes) return;

    setError("");
    setSuccess("");
    setDeletingId(driver.id);

    try {
      const result = await sendDriverRequest(
        "DELETE",
        { id: driver.id }
      );

      setSuccess(
        result.message || "Driver deleted successfully."
      );

      await loadData();

    } catch (err) {
      console.error("Delete driver error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete driver."
      );
    } finally {
      setDeletingId("");
    }
  }

  // ==========================================================
  // REFRESH
  // ==========================================================

  async function handleRefresh() {
    setRefreshing(true);

    try {
      await loadData();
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
  // LOADING
  // ==========================================================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="rounded-3xl bg-white p-10 text-center shadow-xl">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[#005BAC]" />

          <h1 className="mt-5 text-xl font-black text-[#005BAC]">
            Loading Drivers
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Fetching drivers, buses and routes...
          </p>
        </div>
      </main>
    );
  }

  // ==========================================================
  // MAIN UI
  // ==========================================================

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
              Driver Management
            </h1>

            <p className="mt-2 text-sm text-blue-100">
              Create driver accounts, manage details and assign buses.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={openAdd}
              className="rounded-xl bg-white px-5 py-3 text-sm font-black text-[#005BAC] shadow-lg hover:bg-blue-50"
            >
              + Add Driver
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-red-500 px-5 py-3 text-sm font-black text-white hover:bg-red-600"
            >
              Logout
            </button>
          </div>

        </div>
      </header>

      {/* PAGE CONTENT */}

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

        <section className="grid grid-cols-1 gap-5 md:grid-cols-3">

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-2xl">
                👨‍✈️
              </div>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#005BAC]">
                REGISTERED
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-slate-400">
              Total Drivers
            </p>

            <p className="mt-1 text-3xl font-black text-slate-900">
              {drivers.length}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-2xl">
                🚌
              </div>

              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                ASSIGNED
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-slate-400">
              Assigned Drivers
            </p>

            <p className="mt-1 text-3xl font-black text-emerald-600">
              {assignedDrivers}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-2xl">
                ⚠️
              </div>

              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                AVAILABLE
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-slate-400">
              Unassigned Drivers
            </p>

            <p className="mt-1 text-3xl font-black text-orange-500">
              {unassignedDrivers}
            </p>
          </div>

        </section>

        {/* BUS AND ROUTE SUMMARY */}

        <section className="mt-7 grid gap-5 md:grid-cols-2">

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-bold text-slate-400">
              Total Registered Buses
            </p>

            <p className="mt-2 text-3xl font-black text-slate-900">
              {buses.length}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-bold text-slate-400">
              University Routes
            </p>

            <p className="mt-2 text-3xl font-black text-[#005BAC]">
              {routes.length}
            </p>
          </div>

        </section>

        {/* SEARCH */}

        <section className="mt-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

            <div>
              <h2 className="text-xl font-black text-slate-900">
                All Drivers
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Search by name, email, phone, licence or bus number.
              </p>
            </div>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="🔎 Search drivers..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100 md:max-w-md"
            />

          </div>
        </section>

        {/* DRIVER TABLE */}

        <section className="mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px]">

              <thead className="bg-slate-50">
                <tr className="text-left text-xs font-black uppercase tracking-wider text-slate-400">

                  <th className="px-6 py-5">
                    Driver
                  </th>

                  <th className="px-6 py-5">
                    Contact Details
                  </th>

                  <th className="px-6 py-5">
                    Assigned Bus
                  </th>

                  <th className="px-6 py-5">
                    Route
                  </th>

                  <th className="px-6 py-5">
                    Bus Status
                  </th>

                  <th className="px-6 py-5 text-right">
                    Actions
                  </th>

                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">

                {filteredDrivers.map((driver) => {
                  const bus = getDriverBus(driver.id);

                  const route = getRoute(bus?.route_id ?? null);

                  return (
                    <tr
                      key={driver.id}
                      className="transition hover:bg-blue-50/40"
                    >

                      {/* DRIVER */}

                      <td className="px-6 py-5">
                        <div className="flex items-center gap-4">

                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-lg font-black text-[#005BAC]">
                            {driver.full_name.charAt(0).toUpperCase()}
                          </div>

                          <div>
                            <p className="font-black text-slate-800">
                              {driver.full_name}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              ID: {driver.id.slice(0, 8)}...
                            </p>
                          </div>

                        </div>
                      </td>

                      {/* CONTACT */}

                      <td className="px-6 py-5">

                        <p className="text-sm font-bold text-slate-700">
                          {driver.email}
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          {driver.phone || "No phone"}
                        </p>

                        <p className="mt-1 text-xs font-semibold text-slate-400">
                          License: {driver.license_no || "Not added"}
                        </p>

                      </td>

                      {/* BUS */}

                      <td className="px-6 py-5">

                        {bus ? (
                          <div>
                            <span className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-black text-[#005BAC]">
                              🚌 {bus.bus_number}
                            </span>

                            {bus.capacity !== null && (
                              <p className="mt-2 text-xs text-slate-400">
                                Capacity: {bus.capacity}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-500">
                            Not assigned
                          </span>
                        )}

                      </td>

                      {/* ROUTE */}

                      <td className="px-6 py-5">

                        {route ? (
                          <div>
                            <p className="text-sm font-black text-slate-700">
                              {route.route_name}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              {route.start_point ?? "--"}
                              {" → "}
                              {route.end_point ?? "--"}
                            </p>
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400">
                            No route
                          </span>
                        )}

                      </td>

                      {/* BUS STATUS */}

                      <td className="px-6 py-5">

                        {bus?.status ? (
                          <span
                            className={`rounded-full px-3 py-2 text-xs font-bold ${
                              ["active", "running", "available"].includes(
                                bus.status.toLowerCase()
                              )
                                ? "bg-green-100 text-green-700"
                                : "bg-orange-100 text-orange-700"
                            }`}
                          >
                            ● {bus.status}
                          </span>
                        ) : (
                          <span className="text-sm text-slate-400">
                            —
                          </span>
                        )}

                      </td>

                      {/* ACTIONS */}

                      <td className="px-6 py-5">
                        <div className="flex justify-end gap-2">

                          <button
                            type="button"
                            onClick={() => openEdit(driver)}
                            className="rounded-xl bg-blue-50 px-4 py-2.5 text-xs font-black text-[#005BAC] transition hover:bg-blue-100"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteDriver(driver)}
                            disabled={deletingId === driver.id}
                            className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-black text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === driver.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>

                        </div>
                      </td>

                    </tr>
                  );
                })}

              </tbody>

            </table>
          </div>

          {/* EMPTY STATE */}

          {filteredDrivers.length === 0 && (
            <div className="px-6 py-14 text-center">

              <div className="text-5xl">
                👨‍✈️
              </div>

              <h2 className="mt-4 text-xl font-black text-slate-800">
                {search ? "No drivers found" : "No drivers registered yet"}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                Add a driver to manage their login and bus assignment.
              </p>

              {!search && (
                <button
                  type="button"
                  onClick={openAdd}
                  className="mt-5 rounded-xl bg-[#005BAC] px-6 py-3 font-black text-white hover:bg-blue-700"
                >
                  + Add First Driver
                </button>
              )}

            </div>
          )}

        </section>

      </div>

      {/* ======================================================
          ADD / EDIT DRIVER MODAL
      ====================================================== */}

      {showModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">

          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">

            {/* MODAL HEADER */}

            <div className="flex items-center justify-between rounded-t-3xl bg-gradient-to-r from-[#005BAC] to-[#0878d1] px-7 py-6 text-white">

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                  DRIVER MANAGEMENT
                </p>

                <h2 className="mt-1 text-2xl font-black">
                  {editingId ? "Edit Driver" : "Create Driver Login"}
                </h2>

                <p className="mt-1 text-sm text-blue-100">
                  {editingId
                    ? "Update driver profile, credentials and assigned bus."
                    : "Create driver login credentials and assign a bus."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-2xl text-white hover:bg-white/20 disabled:opacity-50"
              >
                ×
              </button>

            </div>

            {/* MODAL FORM */}

            <form
              onSubmit={saveDriver}
              className="space-y-6 p-7"
            >

              {/* PERSONAL INFORMATION */}

              <section>

                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-black uppercase tracking-wider text-[#005BAC]">
                  Personal Information
                </h3>

                <div className="grid gap-5 sm:grid-cols-2">

                  {/* FULL NAME */}

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Driver Full Name *
                    </label>

                    <input
                      type="text"
                      required
                      value={form.full_name}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          full_name: event.target.value,
                        }))
                      }
                      placeholder="Enter full name"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  {/* EMAIL */}

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Driver Email *
                    </label>

                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                      placeholder="driver@example.com"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  {/* PHONE */}

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Phone Number
                    </label>

                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          phone: event.target.value,
                        }))
                      }
                      placeholder="+91 XXXXX XXXXX"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  {/* LICENSE */}

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Driving License Number
                    </label>

                    <input
                      type="text"
                      value={form.license_no}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          license_no: event.target.value,
                        }))
                      }
                      placeholder="Enter driving license number"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                </div>

              </section>

              {/* LOGIN INFORMATION */}

              <section>

                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-black uppercase tracking-wider text-[#005BAC]">
                  Driver Login Credentials
                </h3>

                <div>

                  <label className="mb-2 block text-sm font-black text-slate-700">
                    {editingId
                      ? "New Password (Optional)"
                      : "Login Password *"}
                  </label>

                  <input
                    type="password"
                    required={!editingId}
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        password: event.target.value,
                      }))
                    }
                    placeholder={
                      editingId
                        ? "Leave blank to keep current password"
                        : "Create driver login password"
                    }
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                  />

                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Minimum 8 characters, including uppercase,
                    lowercase, number and special character.
                    Password is stored securely by Supabase Authentication.
                  </p>

                </div>

              </section>

              {/* BUS ASSIGNMENT */}

              <section>

                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-black uppercase tracking-wider text-[#005BAC]">
                  Bus Assignment
                </h3>

                <div>

                  <label className="mb-2 block text-sm font-black text-slate-700">
                    Assign Bus
                  </label>

                  <select
                    value={form.bus_id}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        bus_id: event.target.value,
                      }))
                    }
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                  >

                    <option value="">
                      -- No Bus Assigned --
                    </option>

                    {availableBuses.map((bus) => (
                      <option
                        key={bus.id}
                        value={bus.id}
                      >
                        🚌 {bus.bus_number}
                        {bus.status ? ` - ${bus.status}` : ""}
                      </option>
                    ))}

                  </select>

                  <p className="mt-2 text-xs text-slate-500">
                    Only buses that are currently unassigned,
                    or already assigned to this driver, are available.
                  </p>

                </div>

              </section>

              {/* FORM ERROR */}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  ⚠️ {error}
                </div>
              )}

              {/* BUTTONS */}

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-2xl border border-slate-200 px-6 py-3 font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-2xl bg-[#005BAC] px-7 py-3 font-black text-white shadow-md transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Driver Changes"
                      : "Create Driver Account"}
                </button>

              </div>

            </form>

          </div>

        </div>
      )}

    </main>
  );
}
