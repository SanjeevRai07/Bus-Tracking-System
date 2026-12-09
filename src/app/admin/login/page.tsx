
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

      if (loginError || !data.user) {
        setError("Invalid Admin email or password.");
        setLoading(false);
        return;
      }

      // Only Admin accounts can enter Admin Panel.
      const role = String(
        data.user.app_metadata?.role ?? ""
      ).toLowerCase();

      if (role !== "admin") {
        await supabase.auth.signOut({ scope: "local" });

        setPassword("");
        setError(
          "This account is not registered as Admin."
        );
        setLoading(false);
        return;
      }

      setEmail("");
      setPassword("");

      // Successful Admin login goes only to Admin Dashboard.
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Admin login error:", err);
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md">

        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#005BAC] text-3xl text-white shadow-lg">
            🚌
          </div>

          <h1 className="text-3xl font-bold text-[#005BAC]">
            AJU Smart Bus
          </h1>

          <p className="mt-2 text-slate-500">
            Administrator Login
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">

          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-800">
              Admin Login
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Sign in to manage the AJU Smart Bus system.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">

            <div>
              <label
                htmlFor="admin-email"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Admin Email
              </label>

              <input
                id="admin-email"
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                placeholder="Enter admin email"
                autoComplete="email"
                required
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-[#005BAC] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Password
              </label>

              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
                placeholder="Enter admin password"
                autoComplete="current-password"
                required
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-[#005BAC] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#005BAC] px-5 py-3 font-semibold text-white shadow-md transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Login as Admin"}
            </button>

          </form>

          <div className="mt-6 rounded-xl bg-blue-50 p-4">
            <p className="text-sm font-semibold text-[#005BAC]">
              Administrator Access
            </p>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              Authorized administrators can manage buses,
              drivers, routes, students and live GPS tracking.
            </p>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-slate-400">
          AJU Smart Bus Tracking System
        </p>

      </div>
    </main>
  );
}
