"use client";

import {
  FormEvent,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function StudentLoginPage() {
  const router = useRouter();

  // ==========================================================
  // FORM STATE
  // ==========================================================

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [emailUnlocked, setEmailUnlocked] =
    useState(false);

  const [passwordUnlocked, setPasswordUnlocked] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [loginError, setLoginError] =
    useState("");

  const [resetMessage, setResetMessage] =
    useState("");

  // ==========================================================
  // INITIALIZE FORM
  // ==========================================================

  useEffect(() => {
    // Explicitly start empty.
    setEmail("");
    setPassword("");

    setEmailUnlocked(false);
    setPasswordUnlocked(false);

    setLoginError("");
    setResetMessage("");
  }, []);

  // ==========================================================
  // UNLOCK INPUT
  // ==========================================================

  function unlockEmail(
    event:
      | React.FocusEvent<HTMLInputElement>
      | React.MouseEvent<HTMLInputElement>
  ) {
    setEmailUnlocked(true);

    // Make it editable immediately on the current DOM element.
    event.currentTarget.readOnly = false;
  }

  function unlockPassword(
    event:
      | React.FocusEvent<HTMLInputElement>
      | React.MouseEvent<HTMLInputElement>
  ) {
    setPasswordUnlocked(true);

    // Make it editable immediately on the current DOM element.
    event.currentTarget.readOnly = false;
  }

  // ==========================================================
  // LOGIN
  // ==========================================================

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setLoginError("");
    setResetMessage("");

    const cleanEmail =
      email.trim().toLowerCase();

    const enteredPassword =
      password;

    // --------------------------------------------------------
    // VALIDATION
    // --------------------------------------------------------

    if (!cleanEmail) {
      setLoginError(
        "Please enter your university email."
      );
      return;
    }

    if (!cleanEmail.includes("@")) {
      setLoginError(
        "Please enter a valid email address."
      );
      return;
    }

    if (!enteredPassword) {
      setLoginError(
        "Please enter your password."
      );
      return;
    }

    setLoading(true);

    try {
      // ------------------------------------------------------
      // SUPABASE AUTH
      // ------------------------------------------------------

      const {
        data,
        error,
      } =
        await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: enteredPassword,
        });

      // ------------------------------------------------------
      // AUTH FAILED
      // ------------------------------------------------------

      if (error) {
        console.error(
          "Student login failed:",
          error.message
        );

        setLoginError(
          "Invalid login credentials."
        );

        setLoading(false);
        return;
      }

      // ------------------------------------------------------
      // NO SESSION
      // ------------------------------------------------------

      if (!data.session) {
        setLoginError(
          "Login failed. Please try again."
        );

        setLoading(false);
        return;
      }

      // ------------------------------------------------------
      // SUCCESS
      // ------------------------------------------------------

      // Clear form state before navigating.
      setPassword("");
      setEmail("");

      router.replace(
        "/student/dashboard"
      );
    } catch (error) {
      console.error(
        "Student login exception:",
        error
      );

      setLoginError(
        "Unable to login right now. Please try again."
      );

      setLoading(false);
    }
  }

  // ==========================================================
  // FORGOT PASSWORD
  // ==========================================================

  async function handleForgotPassword() {
    setLoginError("");
    setResetMessage("");

    const cleanEmail =
      email.trim().toLowerCase();

    if (!cleanEmail) {
      setLoginError(
        "Enter your email address first."
      );
      return;
    }

    if (!cleanEmail.includes("@")) {
      setLoginError(
        "Please enter a valid email address."
      );
      return;
    }

    setLoading(true);

    try {
      const {
        error,
      } =
        await supabase.auth.resetPasswordForEmail(
          cleanEmail
        );

      if (error) {
        console.error(
          "Password reset error:",
          error
        );

        setLoginError(
          error.message ||
            "Unable to send reset email."
        );

        return;
      }

      setResetMessage(
        "Password reset email sent. Check your inbox."
      );
    } catch (error) {
      console.error(
        "Password reset exception:",
        error
      );

      setLoginError(
        "Unable to send password reset email."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================================
  // MAIN
  // ==========================================================

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-sky-50 px-5 py-10">

      <div className="mx-auto w-full max-w-xl">

        {/* ================================================== */}
        {/* BRAND */}
        {/* ================================================== */}

        <div className="text-center">

          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-[#075EB3] text-4xl shadow-xl">
            🎓
          </div>

          <h1 className="mt-7 text-4xl font-black tracking-tight text-[#075EB3]">
            Student Login
          </h1>

          <p className="mt-2 text-base text-slate-500">
            Login to track your university bus
          </p>

        </div>

        {/* ================================================== */}
        {/* LOGIN CARD */}
        {/* ================================================== */}

        <div className="mt-10 rounded-[30px] border border-slate-200 bg-white p-7 shadow-xl sm:p-9">

          <form
            onSubmit={handleLogin}
            autoComplete="off"
            noValidate
          >

            {/* ================================================= */}
            {/* EMAIL */}
            {/* ================================================= */}

            <div>

              <label
                htmlFor="student-email"
                className="mb-3 block text-sm font-black text-slate-800"
              >
                University Email
              </label>

              <input
                id="student-email"
                type="email"

                /*
                 * Deliberately no name attribute.
                 * This reduces browser/password-manager
                 * autofill matching.
                 */
                value={email}

                readOnly={!emailUnlocked}

                onFocus={unlockEmail}
                onMouseDown={unlockEmail}

                onChange={(event) => {
                  setEmail(
                    event.target.value
                  );

                  setLoginError("");
                  setResetMessage("");
                }}

                placeholder="Enter your university email"

                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}

                disabled={loading}

                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-base font-medium text-slate-900 outline-none transition focus:border-[#075EB3] focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-70"
              />

            </div>

            {/* ================================================= */}
            {/* PASSWORD */}
            {/* ================================================= */}

            <div className="mt-6">

              <div className="mb-3 flex items-center justify-between">

                <label
                  htmlFor="student-password"
                  className="text-sm font-black text-slate-800"
                >
                  Password
                </label>

                <button
                  type="button"
                  onClick={
                    handleForgotPassword
                  }
                  disabled={loading}
                  className="text-sm font-black text-[#075EB3] transition hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Forgot Password?
                </button>

              </div>

              <input
                id="student-password"
                type="password"

                /*
                 * No name attribute.
                 * Field starts readonly and becomes editable
                 * only after user interaction.
                 */
                value={password}

                readOnly={!passwordUnlocked}

                onFocus={unlockPassword}
                onMouseDown={unlockPassword}

                onChange={(event) => {
                  setPassword(
                    event.target.value
                  );

                  setLoginError("");
                  setResetMessage("");
                }}

                placeholder="Enter your password"

                autoComplete="new-password"

                spellCheck={false}

                disabled={loading}

                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-base font-medium tracking-wide text-slate-900 outline-none transition focus:border-[#075EB3] focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-70"
              />

            </div>

            {/* ================================================= */}
            {/* LOGIN ERROR */}
            {/* ================================================= */}

            {loginError && (
              <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-5 py-4">

                <div className="flex items-center gap-3">

                  <span className="text-lg">
                    ⚠️
                  </span>

                  <p className="text-sm font-semibold text-red-600">
                    {loginError}
                  </p>

                </div>

              </div>
            )}

            {/* ================================================= */}
            {/* RESET SUCCESS */}
            {/* ================================================= */}

            {resetMessage && (
              <div className="mt-5 rounded-2xl border border-green-200 bg-green-50 px-5 py-4">

                <div className="flex items-center gap-3">

                  <span className="text-lg">
                    ✅
                  </span>

                  <p className="text-sm font-semibold text-green-700">
                    {resetMessage}
                  </p>

                </div>

              </div>
            )}

            {/* ================================================= */}
            {/* LOGIN BUTTON */}
            {/* ================================================= */}

            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex w-full items-center justify-center rounded-2xl bg-[#075EB3] px-6 py-4 text-lg font-black text-white shadow-lg transition duration-300 hover:-translate-y-0.5 hover:bg-[#064f99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <span className="flex items-center gap-3">

                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />

                  Please wait...

                </span>
              ) : (
                "Login"
              )}
            </button>

          </form>

          {/* ================================================= */}
          {/* BACK HOME */}
          {/* ================================================= */}

          <button
            type="button"
            onClick={() =>
              router.push("/")
            }
            className="mt-7 w-full text-center text-sm font-semibold text-slate-500 transition hover:text-[#075EB3]"
          >
            ← Back to Home
          </button>

        </div>

        {/* ================================================== */}
        {/* FOOTER */}
        {/* ================================================== */}

        <p className="mt-7 text-center text-xs font-medium text-slate-400">
          AJU Smart Bus • Student Portal
        </p>

      </div>

    </main>
  );
}