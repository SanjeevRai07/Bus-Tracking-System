
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function DriverLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setError("Please enter your Driver email and password.");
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

      const role = String(
        data.user.app_metadata?.role ?? ""
      ).toLowerCase();

      if (role !== "driver") {
        await supabase.auth.signOut({ scope: "local" });
        setPassword("");
        setError("This account is not registered as a Driver.");
        setLoading(false);
        return;
      }

      const { data: driverProfile, error: profileError } =
        await supabase
          .from("drivers")
          .select("id")
          .eq("id", data.user.id)
          .maybeSingle();

      if (profileError || !driverProfile) {
        await supabase.auth.signOut({ scope: "local" });
        setPassword("");
        setError("No Driver profile is linked to this account.");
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-sky-50 px-5 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">

        <div className="mb-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#075EB3] text-4xl text-white">
            🚌
          </div>

          <h1 className="mt-5 text-3xl font-black text-[#075EB3]">
            AJU Smart Bus
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Driver Portal
          </p>
        </div>

        <h2 className="mb-6 text-2xl font-black text-slate-800">
          Driver Login
        </h2>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label htmlFor="driver-email" className="mb-2 block text-sm font-bold text-slate-700">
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
              className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-[#075EB3]"
            />
          </div>

          <div>
            <label htmlFor="driver-password" className="mb-2 block text-sm font-bold text-slate-700">
              Password
            </label>
            <input
              id="driver-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
              disabled={loading}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-[#075EB3]"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => router.push("/forgot-password?role=driver")}
            className="w-full text-right text-sm font-semibold text-[#075EB3]"
          >
            Forgot Password?
          </button>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#075EB3] px-6 py-4 font-black text-white shadow-lg hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? "Verifying Login..." : "Login as Driver"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-7 w-full text-center text-sm font-semibold text-slate-500"
        >
          ← Back to Home
        </button>
      </div>
    </main>
  );
}
