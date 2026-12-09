
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

async function authorizeAdmin(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!url || !anonKey || !serviceKey || !adminEmail) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Missing Supabase server environment variables." },
        { status: 500 }
      ),
    };
  }

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Admin login token missing. Please login again." },
        { status: 401 }
      ),
    };
  }

  const authClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(token);

  if (error || !user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Invalid or expired Admin session." },
        { status: 401 }
      ),
    };
  }

  if (user.email?.trim().toLowerCase() !== adminEmail) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Only the authorized Admin can manage students." },
        { status: 403 }
      ),
    };
  }

  const admin = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return { ok: true as const, admin };
}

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
// CREATE STUDENT
// ============================================================

export async function POST(request: Request) {
  const auth = await authorizeAdmin(request);
  if (!auth.ok) return auth.response;

  const { admin } = auth;

  try {
    const body = await request.json();

    const fullName = String(body.full_name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const enrollmentNo = String(body.enrollment_no ?? "").trim();
    const phone = String(body.phone ?? "").trim() || null;
    const course = String(body.course ?? "").trim() || null;
    const year = String(body.year ?? "").trim() || null;
    const semester = String(body.semester ?? "").trim() || null;

    if (!fullName || !email || !password || !enrollmentNo) {
      return NextResponse.json(
        { error: "Name, email, password and enrollment number are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid student email." },
        { status: 400 }
      );
    }

    if (!validPassword(password)) {
      return NextResponse.json(
        {
          error:
            "Password must contain at least 8 characters, including uppercase, lowercase, number and special character.",
        },
        { status: 400 }
      );
    }

    const { data: existingEmail, error: emailError } = await admin
      .from("students")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (emailError) {
      return NextResponse.json(
        { error: emailError.message },
        { status: 500 }
      );
    }

    if (existingEmail) {
      return NextResponse.json(
        { error: "A student with this email already exists." },
        { status: 409 }
      );
    }

    const { data: existingEnrollment, error: enrollmentError } =
      await admin
        .from("students")
        .select("id")
        .eq("enrollment_no", enrollmentNo)
        .maybeSingle();

    if (enrollmentError) {
      return NextResponse.json(
        { error: enrollmentError.message },
        { status: 500 }
      );
    }

    if (existingEnrollment) {
      return NextResponse.json(
        { error: "This enrollment number is already registered." },
        { status: 409 }
      );
    }

    const { data: authData, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "student" },
        user_metadata: {
          full_name: fullName,
          enrollment_no: enrollmentNo,
        },
      });

    if (createError || !authData.user) {
      return NextResponse.json(
        { error: createError?.message || "Unable to create student login." },
        { status: 400 }
      );
    }

    const { data: student, error: insertError } = await admin
      .from("students")
      .insert({
        id: authData.user.id,
        full_name: fullName,
        email,
        enrollment_no: enrollmentNo,
        phone,
        course,
        year,
        semester,
      })
      .select(
        "id,full_name,email,enrollment_no,phone,course,year,semester,created_at"
      )
      .single();

    if (insertError) {
      await admin.auth.admin.deleteUser(authData.user.id);

      return NextResponse.json(
        { error: insertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Student created successfully.",
        student,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE STUDENT ERROR:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error." },
      { status: 500 }
    );
  }
}

// ============================================================
// EDIT STUDENT
// ============================================================

export async function PATCH(request: Request) {
  const auth = await authorizeAdmin(request);
  if (!auth.ok) return auth.response;

  const { admin } = auth;

  try {
    const body = await request.json();

    const id = String(body.id ?? "").trim();
    const fullName = String(body.full_name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const enrollmentNo = String(body.enrollment_no ?? "").trim();
    const phone = String(body.phone ?? "").trim() || null;
    const course = String(body.course ?? "").trim() || null;
    const year = String(body.year ?? "").trim() || null;
    const semester = String(body.semester ?? "").trim() || null;
    const password = String(body.password ?? "");

    if (!id || !fullName || !email || !enrollmentNo) {
      return NextResponse.json(
        { error: "Student ID, name, email and enrollment number are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 }
      );
    }

    if (password && !validPassword(password)) {
      return NextResponse.json(
        {
          error:
            "New password must contain at least 8 characters, including uppercase, lowercase, number and special character.",
        },
        { status: 400 }
      );
    }

    const { data: currentStudent, error: currentError } = await admin
      .from("students")
      .select("id,email")
      .eq("id", id)
      .maybeSingle();

    if (currentError) {
      return NextResponse.json(
        { error: currentError.message },
        { status: 500 }
      );
    }

    if (!currentStudent) {
      return NextResponse.json(
        { error: "Student record not found." },
        { status: 404 }
      );
    }

    const { data: emailMatch, error: emailCheckError } = await admin
      .from("students")
      .select("id")
      .eq("email", email)
      .neq("id", id)
      .limit(1)
      .maybeSingle();

    if (emailCheckError) {
      return NextResponse.json(
        { error: emailCheckError.message },
        { status: 500 }
      );
    }

    if (emailMatch) {
      return NextResponse.json(
        { error: "Another student already uses this email." },
        { status: 409 }
      );
    }

    const { data: enrollmentMatch, error: enrollmentCheckError } =
      await admin
        .from("students")
        .select("id")
        .eq("enrollment_no", enrollmentNo)
        .neq("id", id)
        .limit(1)
        .maybeSingle();

    if (enrollmentCheckError) {
      return NextResponse.json(
        { error: enrollmentCheckError.message },
        { status: 500 }
      );
    }

    if (enrollmentMatch) {
      return NextResponse.json(
        { error: "Another student already uses this enrollment number." },
        { status: 409 }
      );
    }

    const { data: authUserData, error: authUserError } =
      await admin.auth.admin.getUserById(id);

    if (authUserError || !authUserData.user) {
      return NextResponse.json(
        {
          error:
            "This student has no linked Supabase Auth account. Their login account must be linked before editing.",
        },
        { status: 409 }
      );
    }

    const authUpdates: {
      email?: string;
      email_confirm?: boolean;
      password?: string;
      user_metadata?: Record<string, unknown>;
    } = {
      user_metadata: {
        ...authUserData.user.user_metadata,
        full_name: fullName,
        enrollment_no: enrollmentNo,
      },
    };

    if (email !== currentStudent.email?.toLowerCase()) {
      authUpdates.email = email;
      authUpdates.email_confirm = true;
    }

    if (password) {
      authUpdates.password = password;
    }

    const { error: updateAuthError } =
      await admin.auth.admin.updateUserById(id, authUpdates);

    if (updateAuthError) {
      return NextResponse.json(
        { error: `Login account update failed: ${updateAuthError.message}` },
        { status: 400 }
      );
    }

    const { data: updatedStudent, error: updateError } = await admin
      .from("students")
      .update({
        full_name: fullName,
        email,
        enrollment_no: enrollmentNo,
        phone,
        course,
        year,
        semester,
      })
      .eq("id", id)
      .select(
        "id,full_name,email,enrollment_no,phone,course,year,semester,created_at"
      )
      .single();

    if (updateError) {
      return NextResponse.json(
        {
          error:
            `Auth account was updated, but student profile update failed: ${updateError.message}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Student profile and login account updated successfully.",
      student: updatedStudent,
    });
  } catch (error) {
    console.error("UPDATE STUDENT ERROR:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error." },
      { status: 500 }
    );
  }
}

// ============================================================
// DELETE STUDENT
// ============================================================

export async function DELETE(request: Request) {
  const auth = await authorizeAdmin(request);
  if (!auth.ok) return auth.response;

  const { admin } = auth;

  try {
    const body = await request.json();
    const id = String(body.id ?? "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "Student ID is required." },
        { status: 400 }
      );
    }

    const { data: student, error: findError } = await admin
      .from("students")
      .select("id")
      .eq("id", id)
      .maybeSingle();

    if (findError) {
      return NextResponse.json(
        { error: findError.message },
        { status: 500 }
      );
    }

    if (!student) {
      return NextResponse.json(
        { error: "Student record not found." },
        { status: 404 }
      );
    }

    const { data: authUser, error: authLookupError } =
      await admin.auth.admin.getUserById(id);

    if (!authLookupError && authUser.user) {
      const { error: deleteAuthError } =
        await admin.auth.admin.deleteUser(id);

      if (deleteAuthError) {
        return NextResponse.json(
          { error: deleteAuthError.message },
          { status: 400 }
        );
      }
    }

    const { error: deleteStudentError } = await admin
      .from("students")
      .delete()
      .eq("id", id);

    if (deleteStudentError) {
      return NextResponse.json(
        { error: deleteStudentError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Student and login account deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE STUDENT ERROR:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error." },
      { status: 500 }
    );
  }
}
