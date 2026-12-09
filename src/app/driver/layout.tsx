
"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function DriverLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [checkingAuth, setCheckingAuth] = useState(true);

  const isLoginPage = pathname === "/driver/login";

  useEffect(() => {
    let mounted = true;

    async function verifyDriverAccess() {
      // Driver login page is public.
      // All other Driver routes require authentication.
      if (isLoginPage) {
        if (mounted) setCheckingAuth(false);
        return;
      }

      setCheckingAuth(true);

      try {
        // Verify the authenticated user with Supabase.
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (!mounted) return;

        // No login session.
        if (error || !user) {
          router.replace("/driver/login");
          return;
        }

        // Read trusted role from app_metadata.
        const role = String(
          user.app_metadata?.role ?? ""
        ).toLowerCase();

        // Only drivers can access Driver Panel.
        if (role !== "driver") {
          if (role === "admin") {
            router.replace("/admin/dashboard");
          } else if (role === "student") {
            router.replace("/student/dashboard");
          } else {
            router.replace("/driver/login");
          }

          return;
        }

        setCheckingAuth(false);
      } catch (err) {
        console.error("DRIVER AUTH ERROR:", err);

        if (mounted) {
          router.replace("/driver/login");
        }
      }
    }

    verifyDriverAccess();

    // Watch for logout and authentication changes.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted || isLoginPage) return;

        if (event === "SIGNED_OUT" || !session?.user) {
          setCheckingAuth(true);
          router.replace("/driver/login");
          return;
        }

        const role = String(
          session.user.app_metadata?.role ?? ""
        ).toLowerCase();

        if (role !== "driver") {
          router.replace(
            role === "admin"
              ? "/admin/dashboard"
              : role === "student"
              ? "/student/dashboard"
              : "/driver/login"
          );
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [isLoginPage, pathname, router]);

  // Public login route.
  if (isLoginPage) {
    return <>{children}</>;
  }

  // Do not render protected page before checking role.
  if (checkingAuth) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-3xl shadow-sm">
            🚌
          </div>

          <h1 className="mt-5 text-2xl font-black text-[#005BAC]">
            AJU Smart Bus
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Verifying Driver Access...
          </p>

          <div className="mx-auto mt-5 h-2 w-48 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-[#005BAC]" />
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
