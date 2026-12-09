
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
        { error: "Admin login token missing. Please log in again." },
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
        { error: "Only the authorized Admin can manage drivers." },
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
// CREATE DRIVER LOGIN + PROFILE + OPTIONAL BUS ASSIGNMENT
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
    const phone = String(body.phone ?? "").trim() || null;
    const licenseNo = String(body.license_no ?? "").trim() || null;
    const busId = String(body.bus_id ?? "").trim() || null;

    if (!fullName || !email || !password) {
      return NextResponse.json(
        { error: "Driver name, email and password are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid driver email address." },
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

    const { data: existingDriver, error: checkError } = await admin
      .from("drivers")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (checkError) {
      return NextResponse.json(
        { error: checkError.message },
        { status: 500 }
      );
    }

    if (existingDriver) {
      return NextResponse.json(
        { error: "A driver with this email already exists." },
        { status: 409 }
      );
    }

    if (busId) {
      const { data: selectedBus, error: busError } = await admin
        .from("buses")
        .select("id,bus_number,driver_id")
        .eq("id", busId)
        .maybeSingle();

      if (busError || !selectedBus) {
        return NextResponse.json(
          { error: busError?.message || "Selected bus was not found." },
          { status: 404 }
        );
      }

      if (selectedBus.driver_id) {
        return NextResponse.json(
          { error: "This bus is already assigned to another driver." },
          { status: 409 }
        );
      }
    }

    // Create the driver's Supabase Auth account.
    const { data: authData, error: authError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "driver" },
        user_metadata: { full_name: fullName },
      });

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: authError?.message || "Unable to create driver login." },
        { status: 400 }
      );
    }

    const driverId = authData.user.id;

    // Use the Auth ID as the driver profile ID.
    const { data: driver, error: insertError } = await admin
      .from("drivers")
      .insert({
        id: driverId,
        full_name: fullName,
        email,
        phone,
        license_no: licenseNo,
      })
      .select("id,full_name,email,phone,license_no,created_at")
      .single();

    if (insertError) {
      await admin.auth.admin.deleteUser(driverId);

      return NextResponse.json(
        { error: `Driver profile creation failed: ${insertError.message}` },
        { status: 500 }
      );
    }

    // Assign the requested bus.
    if (busId) {
      const { data: assignedBus, error: assignError } = await admin
        .from("buses")
        .update({ driver_id: driverId })
        .eq("id", busId)
        .is("driver_id", null)
        .select("id,bus_number")
        .maybeSingle();

      if (assignError || !assignedBus) {
        await admin.from("drivers").delete().eq("id", driverId);
        await admin.auth.admin.deleteUser(driverId);

        return NextResponse.json(
          {
            error:
              assignError?.message ||
              "Bus assignment failed. It may already be assigned.",
          },
          { status: 409 }
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "Driver login and profile created successfully.",
        driver,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE DRIVER ERROR:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error." },
      { status: 500 }
    );
  }
}

// ============================================================
// EDIT DRIVER DETAILS + LOGIN + BUS ASSIGNMENT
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
    const phone = String(body.phone ?? "").trim() || null;
    const licenseNo = String(body.license_no ?? "").trim() || null;
    const busId = String(body.bus_id ?? "").trim() || null;
    const password = String(body.password ?? "");

    if (!id || !fullName || !email) {
      return NextResponse.json(
        { error: "Driver ID, name and email are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid driver email address." },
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

    const { data: currentDriver, error: currentError } = await admin
      .from("drivers")
      .select("id,full_name,email,phone,license_no")
      .eq("id", id)
      .maybeSingle();

    if (currentError) {
      return NextResponse.json(
        { error: currentError.message },
        { status: 500 }
      );
    }

    if (!currentDriver) {
      return NextResponse.json(
        { error: "Driver record not found." },
        { status: 404 }
      );
    }

    const { data: emailMatch, error: emailCheckError } = await admin
      .from("drivers")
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
        { error: "Another driver already uses this email." },
        { status: 409 }
      );
    }

    // Make sure the selected bus exists and is not assigned elsewhere.
    if (busId) {
      const { data: selectedBus, error: busError } = await admin
        .from("buses")
        .select("id,driver_id")
        .eq("id", busId)
        .maybeSingle();

      if (busError || !selectedBus) {
        return NextResponse.json(
          { error: busError?.message || "Selected bus was not found." },
          { status: 404 }
        );
      }

      if (selectedBus.driver_id && selectedBus.driver_id !== id) {
        return NextResponse.json(
          { error: "This bus is already assigned to another driver." },
          { status: 409 }
        );
      }
    }

    // Existing older driver records may not be linked to Auth.
    const {
      data: authUserData,
      error: authUserError,
    } = await admin.auth.admin.getUserById(id);

    const hasLinkedAuth = !authUserError && !!authUserData.user;

    if (!hasLinkedAuth && password) {
      return NextResponse.json(
        {
          error:
            "This older driver record has no linked login account. Create a new driver account for managed login credentials.",
        },
        { status: 409 }
      );
    }

    // Update the linked Auth credentials when one exists.
    if (hasLinkedAuth && authUserData.user) {
      const authUpdates: {
        email?: string;
        email_confirm?: boolean;
        password?: string;
        user_metadata?: Record<string, unknown>;
      } = {
        user_metadata: {
          ...authUserData.user.user_metadata,
          full_name: fullName,
        },
      };

      if (email !== currentDriver.email?.trim().toLowerCase()) {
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
          { error: `Driver login update failed: ${updateAuthError.message}` },
          { status: 400 }
        );
      }
    }

    const { data: updatedDriver, error: updateError } = await admin
      .from("drivers")
      .update({
        full_name: fullName,
        email,
        phone,
        license_no: licenseNo,
      })
      .eq("id", id)
      .select("id,full_name,email,phone,license_no,created_at")
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    // Update bus assignment without losing other driver records.
    if (busId) {
      const { data: assignedBus, error: assignError } = await admin
        .from("buses")
        .update({ driver_id: id })
        .eq("id", busId)
        .select("id")
        .maybeSingle();

      if (assignError || !assignedBus) {
        return NextResponse.json(
          {
            error:
              assignError?.message ||
              "Driver profile was updated, but bus assignment failed. Please refresh and check the assignment.",
          },
          { status: 409 }
        );
      }

      const { error: clearError } = await admin
        .from("buses")
        .update({ driver_id: null })
        .eq("driver_id", id)
        .neq("id", busId);

      if (clearError) {
        return NextResponse.json(
          { error: `Bus assigned, but old assignment could not be cleared: ${clearError.message}` },
          { status: 500 }
        );
      }
    } else {
      const { error: clearError } = await admin
        .from("buses")
        .update({ driver_id: null })
        .eq("driver_id", id);

      if (clearError) {
        return NextResponse.json(
          { error: clearError.message },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: "Driver details, login and bus assignment updated successfully.",
      driver: updatedDriver,
    });
  } catch (error) {
    console.error("UPDATE DRIVER ERROR:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error." },
      { status: 500 }
    );
  }
}

// ============================================================
// DELETE DRIVER + LINKED LOGIN + UNASSIGN BUS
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
        { error: "Driver ID is required." },
        { status: 400 }
      );
    }

    const { data: driver, error: findError } = await admin
      .from("drivers")
      .select("id,full_name")
      .eq("id", id)
      .maybeSingle();

    if (findError) {
      return NextResponse.json(
        { error: findError.message },
        { status: 500 }
      );
    }

    if (!driver) {
      return NextResponse.json(
        { error: "Driver record not found." },
        { status: 404 }
      );
    }

    // Unassign bus before deleting the driver profile.
    const { error: unassignError } = await admin
      .from("buses")
      .update({ driver_id: null })
      .eq("driver_id", id);

    if (unassignError) {
      return NextResponse.json(
        { error: `Unable to unassign driver's bus: ${unassignError.message}` },
        { status: 500 }
      );
    }

    // Delete Auth account if this driver is linked to one.
    const { data: authUserData, error: authLookupError } =
      await admin.auth.admin.getUserById(id);

    if (!authLookupError && authUserData.user) {
      const { error: deleteAuthError } =
        await admin.auth.admin.deleteUser(id);

      if (deleteAuthError) {
        return NextResponse.json(
          { error: `Driver login deletion failed: ${deleteAuthError.message}` },
          { status: 400 }
        );
      }
    }

    const { error: deleteDriverError } = await admin
      .from("drivers")
      .delete()
      .eq("id", id);

    if (deleteDriverError) {
      return NextResponse.json(
        { error: deleteDriverError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `${driver.full_name} and their login account were deleted successfully.`,
    });
  } catch (error) {
    console.error("DELETE DRIVER ERROR:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error." },
      { status: 500 }
    );
  }
}
