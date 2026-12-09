"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ADMIN LOGIN
  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (!cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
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

      // Verify Admin role
      if (data.user.app_metadata?.role !== "admin") {
        await supabase.auth.signOut({
          scope: "local",
        });

        setPassword("");
        setError("This account is not registered as an Admin.");
        setLoading(false);
        return;
      }

      setEmail("");
      setPassword("");

      // Redirect to Admin Dashboard
      router.replace("/admin/dashboard");
      router.refresh();

    } catch (err) {
      console.error("Admin login error:", err);

      setError("Unable to login. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-blue-50 px-5 py-10">

      <div className="w-full max-w-md">

        {/* HEADER */}

        <div className="mb-8 text-center">

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#075EB3] text-4xl text-white shadow-xl">
            🚌
          </div>

          <h1 className="mt-6 text-3xl font-black text-[#075EB3]">
            AJU Smart Bus
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Smart Campus Transportation
          </p>

        </div>

        {/* LOGIN CARD */}

        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl sm:p-9">

          <div className="mb-7">

            <span className="mb-3 inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#075EB3]">
              ADMIN PORTAL
            </span>

            <h2 className="text-2xl font-black text-slate-800">
              Admin Login
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Enter your registered Administrator email and password.
            </p>

          </div>

          {/* ERROR */}

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
              ⚠️ {error}
            </div>
          )}

          {/* FORM */}

          <form onSubmit={handleLogin} className="space-y-5">

            {/* EMAIL */}

            <div>

              <label
                htmlFor="admin-email"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                Admin Email
              </label>

              <input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter registered admin email"
                autoComplete="username"
                required
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-sm outline-none transition focus:border-[#075EB3] focus:ring-4 focus:ring-blue-100"
              />

            </div>

            {/* PASSWORD */}

            <div>

              <label
                htmlFor="admin-password"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                Password
              </label>

              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-sm outline-none transition focus:border-[#075EB3] focus:ring-4 focus:ring-blue-100"
              />

            </div>

            {/* FORGOT PASSWORD */}

            <div className="flex justify-end">

              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  router.push("/forgot-password?role=admin")
                }
                className="text-sm font-semibold text-[#075EB3] hover:underline"
              >
                Forgot Password?
              </button>

            </div>

            {/* LOGIN BUTTON */}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-xl bg-[#075EB3] px-6 py-4 text-base font-black text-white shadow-lg transition hover:bg-[#064f99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Verifying Login..."
                : "Login as Administrator"}
            </button>

          </form>

          {/* SECURITY */}

          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-4">

            <p className="text-sm font-bold text-[#075EB3]">
              Secure Administrator Access
            </p>

            <p className="mt-1 text-xs leading-5 text-slate-600">
              Only authorized administrator accounts can access
              the administration dashboard.
            </p>

          </div>

          {/* HOME */}

          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-7 w-full text-center text-sm font-bold text-slate-500 transition hover:text-[#075EB3]"
          >
            ← Back to Home
          </button>

        </div>

        <p className="mt-7 text-center text-xs text-slate-400">
          AJU Smart Bus • Admin Portal
        </p>

      </div>

    </main>
  );
}