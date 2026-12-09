
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function getAdminService(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!supabaseUrl || !anonKey || !secretKey || !adminEmail) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Missing Supabase server environment variables." },
        { status: 500 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization");

  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Admin access token is missing." },
        { status: 401 }
      ),
    };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Admin session invalid. Please login again." },
        { status: 401 }
      ),
    };
  }

  if (user.email?.trim().toLowerCase() !== adminEmail) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Only the authorized Admin can perform this action." },
        { status: 403 }
      ),
    };
  }

  const admin = createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return {
    ok: true as const,
    admin,
    adminUser: user,
  };
}
