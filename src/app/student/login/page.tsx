
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function StudentLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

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
        setError("Invalid Student email or password.");
        setLoading(false);
        return;
      }

      const role = String(
        data.user.app_metadata?.role ??
        data.user.user_metadata?.role ??
        ""
      ).toLowerCase();

      // Never send Admin or Driver accounts into Student Panel.
      if (role && role !== "student") {
        await supabase.auth.signOut({ scope: "local" });
        setPassword("");
        setError("This account is not registered as a Student.");
        setLoading(false);
        return;
      }

      setEmail("");
      setPassword("");

      router.replace("/student/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Student login error:", err);
      setError("Unable to login. Please try again.");
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    setError("");
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError("Enter your email address first.");
      return;
    }

    setLoading(true);

    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(cleanEmail);

      if (resetError) {
        setError(resetError.message);
      } else {
        setMessage("Password reset email sent. Check your inbox.");
      }
    } catch (err) {
      console.error("Password reset error:", err);
      setError("Unable to send password reset email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-sky-50 px-5 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">

        <div className="mb-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#075EB3] text-4xl text-white">
            🎓
          </div>
          <h1 className="mt-5 text-3xl font-black text-[#075EB3]">
            Student Login
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Login to track your university bus
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {message}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label htmlFor="student-email" className="mb-2 block text-sm font-bold text-slate-700">
              University Email
            </label>
            <input
              id="student-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your university email"
              autoComplete="username"
              required
              disabled={loading}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-[#075EB3]"
            />
          </div>

          <div>
            <label htmlFor="student-password" className="mb-2 block text-sm font-bold text-slate-700">
              Password
            </label>
            <input
              id="student-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              disabled={loading}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-[#075EB3]"
            />
          </div>

          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={loading}
            className="w-full text-right text-sm font-bold text-[#075EB3]"
          >
            Forgot Password?
          </button>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#075EB3] px-6 py-4 font-black text-white shadow-lg hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? "Please wait..." : "Login"}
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
