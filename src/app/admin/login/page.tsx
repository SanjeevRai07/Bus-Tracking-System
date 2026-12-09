
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function DriverLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  // Clear the previously saved browser session.
  // This ensures the login form is shown every time.
  useEffect(() => {
    let mounted = true;

    async function clearPreviousSession() {
      try {
        await supabase.auth.signOut({
          scope: "local",
        });
      } catch (err) {
        console.error("Session cleanup error:", err);
      } finally {
        if (mounted) {
          setReady(true);
        }
      }
    }

    clearPreviousSession();

    return () => {
      mounted = false;
    };
  }, []);

  // DRIVER LOGIN
  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (!cleanEmail.includes("@")) {
      setError("Please enter your registered email address.");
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
        setError("Invalid Driver email or password.");
        setLoading(false);
        return;
      }

      // Verify Driver role.
      if (data.user.app_metadata?.role !== "driver") {
        await supabase.auth.signOut({ scope: "local" });

        setPassword("");
        setError("This account is not registered as a Driver.");
        setLoading(false);
        return;
      }

      setEmail("");
      setPassword("");

      router.replace("/driver/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Driver login error:", err);
      setError("Unable to login. Please try again.");
      setLoading(false);
    }
  }

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="font-semibold text-[#075EB3]">
          Preparing Driver Login...
        </p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-sky-50 px-5 py-10">
      <div className="w-full max-w-md">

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

        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl sm:p-9">

          <div className="mb-7">
            <span className="mb-3 inline-flex rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-[#075EB3]">
              DRIVER PORTAL
            </span>

            <h2 className="text-2xl font-black text-slate-800">
              Driver Login
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Enter your registered Driver email and password.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">

            <div>
              <label
                htmlFor="driver-email"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                Driver Email
              </label>

              <input
                id="driver-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter registered email"
                autoComplete="username"
                required
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-sm outline-none focus:border-[#075EB3] focus:ring-4 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="driver-password"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                Password
              </label>

              <input
                id="driver-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-sm outline-none focus:border-[#075EB3] focus:ring-4 focus:ring-blue-100"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  router.push("/forgot-password?role=driver")
                }
                className="text-sm font-semibold text-[#075EB3]"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-xl bg-[#075EB3] px-6 py-4 text-base font-black text-white shadow-lg transition hover:bg-[#064f99] disabled:opacity-60"
            >
              {loading ? "Verifying Login..." : "Login as Driver"}
            </button>

          </form>

          <div className="mt-6 rounded-xl border border-sky-100 bg-sky-50 p-4">
            <p className="text-sm font-bold text-[#075EB3]">
              Secure Driver Access
            </p>

            <p className="mt-1 text-xs leading-5 text-slate-600">
              Only authorized driver accounts created by
              the Administrator can access this portal.
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-7 w-full text-center text-sm font-bold text-slate-500 hover:text-[#075EB3]"
          >
            ← Back to Home
          </button>
        </div>

        <p className="mt-7 text-center text-xs text-slate-400">
          AJU Smart Bus • Driver Portal
        </p>

      </div>
    </main>
  );
}
