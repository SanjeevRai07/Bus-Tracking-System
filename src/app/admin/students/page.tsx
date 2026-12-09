
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Student = {
  id: string;
  full_name: string;
  enrollment_no: string;
  email: string;
  phone: string | null;
  course: string | null;
  year: string | null;
  semester: string | null;
  created_at?: string;
};

type StudentForm = {
  full_name: string;
  enrollment_no: string;
  email: string;
  phone: string;
  course: string;
  year: string;
  semester: string;
  password: string;
};

const emptyForm: StudentForm = {
  full_name: "",
  enrollment_no: "",
  email: "",
  phone: "",
  course: "",
  year: "",
  semester: "",
  password: "",
};

function validPassword(password: string) {
  return (
    password.length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export default function AdminStudentsPage() {
  const router = useRouter();
  const requestInFlightRef = useRef(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentForm>(emptyForm);

  // ============================================================
  // LOAD STUDENTS
  // ============================================================

  const loadData = useCallback(async () => {
    if (requestInFlightRef.current) return;

    requestInFlightRef.current = true;

    try {
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/admin/login");
        return;
      }

      const { data, error: queryError } = await supabase
        .from("students")
        .select(
          "id,full_name,enrollment_no,email,phone,course,year,semester,created_at"
        )
        .order("created_at", { ascending: false });

      if (queryError) throw queryError;

      setStudents(
        (data ?? []).map((student) => ({
          ...student,
          phone: student.phone ?? null,
          course: student.course ?? null,
          year: student.year ?? null,
          semester: student.semester ?? null,
        })) as Student[]
      );
    } catch (err) {
      console.error("Student loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load students."
      );
    } finally {
      setLoading(false);
      requestInFlightRef.current = false;
    }
  }, [router]);

  useEffect(() => {
    void loadData();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadData();
      }
    }, 10000);

    return () => window.clearInterval(timer);
  }, [loadData]);

  // ============================================================
  // ADMIN API REQUEST
  // ============================================================

  async function sendStudentRequest(
    method: "POST" | "PATCH" | "DELETE",
    body: Record<string, unknown>
  ) {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session?.access_token) {
      throw new Error(
        "Admin session expired. Please log in again."
      );
    }

    const response = await fetch("/api/admin/students", {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error || "Student operation failed."
      );
    }

    return result;
  }

  // ============================================================
  // REFRESH AND LOGOUT
  // ============================================================

  async function handleRefresh() {
    setRefreshing(true);

    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  // ============================================================
  // ADD STUDENT
  // ============================================================

  function openAddStudent() {
    setEditingStudent(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowFormModal(true);
  }

  // ============================================================
  // EDIT STUDENT
  // ============================================================

  function openEditStudent(student: Student) {
    setEditingStudent(student);

    setForm({
      full_name: student.full_name,
      enrollment_no: student.enrollment_no,
      email: student.email,
      phone: student.phone || "",
      course: student.course || "",
      year: student.year || "",
      semester: student.semester || "",
      password: "",
    });

    setSelectedStudent(null);
    setError("");
    setSuccess("");
    setShowFormModal(true);
  }

  function closeForm() {
    if (saving) return;

    setShowFormModal(false);
    setEditingStudent(null);
    setForm(emptyForm);
    setError("");
  }

  // ============================================================
  // CREATE / UPDATE STUDENT
  // ============================================================

  async function handleSaveStudent(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const fullName = form.full_name.trim();
    const enrollmentNo = form.enrollment_no.trim();
    const email = form.email.trim().toLowerCase();

    if (!fullName || !enrollmentNo || !email) {
      setError(
        "Name, enrollment number and email are required."
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!editingStudent && !form.password) {
      setError("Please enter a login password.");
      return;
    }

    if (form.password && !validPassword(form.password)) {
      setError(
        "Password must have at least 8 characters, including uppercase, lowercase, number and special character."
      );
      return;
    }

    setSaving(true);

    try {
      const isEditing = Boolean(editingStudent);

      const body: Record<string, unknown> = {
        full_name: fullName,
        enrollment_no: enrollmentNo,
        email,
        phone: form.phone.trim() || null,
        course: form.course.trim() || null,
        year: form.year.trim() || null,
        semester: form.semester.trim() || null,
      };

      if (editingStudent) {
        body.id = editingStudent.id;
      }

      if (form.password) {
        body.password = form.password;
      }

      await sendStudentRequest(
        isEditing ? "PATCH" : "POST",
        body
      );

      setShowFormModal(false);
      setEditingStudent(null);
      setForm(emptyForm);

      setSuccess(
        isEditing
          ? "Student profile, course and academic details updated successfully."
          : "Student account created successfully. The student can now log in using the supplied credentials."
      );

      await loadData();
    } catch (err) {
      console.error("Save student error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save student."
      );
    } finally {
      setSaving(false);
    }
  }

  // ============================================================
  // DELETE STUDENT
  // ============================================================

  async function handleDeleteStudent(student: Student) {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${student.full_name}?\n\nThis will also delete the student's Supabase login account. This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingId(student.id);

    try {
      await sendStudentRequest("DELETE", {
        id: student.id,
      });

      setSelectedStudent(null);

      setSuccess(
        `${student.full_name} and their login account were deleted successfully.`
      );

      await loadData();
    } catch (err) {
      console.error("Delete student error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete student."
      );
    } finally {
      setDeletingId("");
    }
  }

  // ============================================================
  // SEARCH
  // ============================================================

  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return students;

    return students.filter((student) =>
      [
        student.full_name,
        student.enrollment_no,
        student.email,
        student.phone || "",
        student.course || "",
        student.year || "",
        student.semester || "",
        student.id,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [students, searchQuery]);

  // ============================================================
  // MAIN UI
  // ============================================================

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-7 lg:px-8">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}

        <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-black tracking-[0.18em] text-[#005BAC]">
              AJU SMART BUS
            </p>

            <h1 className="mt-2 text-3xl font-black text-slate-900 md:text-4xl">
              Student Management
            </h1>

            <p className="mt-2 text-sm text-slate-500 md:text-base">
              Add, edit, update and manage university students.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-700">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-500" />
              System Online
            </div>

            <button
              type="button"
              onClick={openAddStudent}
              className="rounded-xl bg-[#005BAC] px-5 py-3 text-sm font-black text-white shadow-md transition hover:bg-blue-700"
            >
              + Add Student
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-600 hover:bg-red-100"
            >
              Logout
            </button>
          </div>
        </header>

        {/* ALERTS */}

        {error && (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-5 py-4">
            <p className="font-bold text-red-700">
              ⚠️ {error}
            </p>
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 px-5 py-4">
            <p className="font-bold text-green-700">
              ✓ {success}
            </p>
          </div>
        )}

        {/* STATISTICS */}

        <section className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-2xl">
                🎓
              </div>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#005BAC]">
                REGISTERED
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-slate-400">
              Total Students
            </p>

            <p className="mt-1 text-3xl font-black text-slate-900">
              {loading ? "—" : students.length}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-2xl">
                🔎
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                RESULTS
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-slate-400">
              Matching Students
            </p>

            <p className="mt-1 text-3xl font-black text-emerald-600">
              {filteredStudents.length}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-2xl">
                ⚡
              </div>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
                DATABASE
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-slate-400">
              Database Status
            </p>

            <p className="mt-1 text-3xl font-black text-violet-600">
              {error ? "ERROR" : "READY"}
            </p>
          </div>
        </section>

        {/* STUDENT TABLE */}

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-5 border-b border-slate-100 px-6 py-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-2xl font-black text-slate-900">
                All Students
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Search by name, enrollment, email, course, year or semester.
              </p>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="🔎 Search students..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-sm outline-none transition focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100 lg:max-w-md"
            />
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500">
              Loading students...
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="text-5xl">🎓</div>

              <h3 className="mt-5 text-xl font-black text-slate-800">
                {searchQuery ? "No matching students" : "No students found"}
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Add a student to get started.
              </p>

              {!searchQuery && (
                <button
                  type="button"
                  onClick={openAddStudent}
                  className="mt-5 rounded-xl bg-[#005BAC] px-6 py-3 text-sm font-black text-white hover:bg-blue-700"
                >
                  + Add First Student
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1350px]">
                <thead className="bg-slate-50">
                  <tr className="text-left text-xs font-black uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-4">Student</th>
                    <th className="px-5 py-4">Enrollment</th>
                    <th className="px-5 py-4">Email</th>
                    <th className="px-5 py-4">Phone</th>
                    <th className="px-5 py-4">Course</th>
                    <th className="px-5 py-4">Year</th>
                    <th className="px-5 py-4">Semester</th>
                    <th className="px-5 py-4 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredStudents.map((student) => (
                    <tr
                      key={student.id}
                      className="border-t border-slate-100 transition hover:bg-blue-50/40"
                    >
                      <td className="px-5 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg font-black text-[#005BAC]">
                            {student.full_name.charAt(0).toUpperCase()}
                          </div>

                          <span className="font-black text-slate-800">
                            {student.full_name}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-5">
                        <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-bold text-[#005BAC]">
                          {student.enrollment_no}
                        </span>
                      </td>

                      <td className="px-5 py-5 text-sm font-semibold text-slate-700">
                        {student.email}
                      </td>

                      <td className="px-5 py-5 text-sm font-semibold text-slate-700">
                        {student.phone || "—"}
                      </td>

                      <td className="px-5 py-5 text-sm font-bold text-slate-700">
                        {student.course || "—"}
                      </td>

                      <td className="px-5 py-5 text-sm font-bold text-slate-700">
                        {student.year || "—"}
                      </td>

                      <td className="px-5 py-5 text-sm font-bold text-slate-700">
                        {student.semester || "—"}
                      </td>

                      <td className="px-5 py-5">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(student)}
                            className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-700 hover:bg-slate-200"
                          >
                            View
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditStudent(student)}
                            className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-black text-[#005BAC] hover:bg-blue-100"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteStudent(student)}
                            disabled={deletingId === student.id}
                            className="rounded-xl bg-red-50 px-3 py-2 text-xs font-black text-red-600 hover:bg-red-100 disabled:opacity-50"
                          >
                            {deletingId === student.id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* ======================================================
          ADD / EDIT STUDENT MODAL
      ====================================================== */}

      {showFormModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">

            <div className="flex items-start justify-between rounded-t-3xl bg-gradient-to-r from-[#005BAC] to-[#0878d1] px-6 py-6 text-white">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">
                  STUDENT MANAGEMENT
                </p>

                <h2 className="mt-1 text-2xl font-black">
                  {editingStudent ? "Edit Student Details" : "Create Student Login"}
                </h2>

                <p className="mt-1 text-sm text-blue-100">
                  Manage student personal and academic information.
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-2xl font-bold hover:bg-white/20 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-6 p-6">

              {/* PERSONAL DETAILS */}

              <div>
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-black uppercase tracking-wider text-[#005BAC]">
                  Personal Information
                </h3>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Student Full Name *
                    </label>

                    <input
                      required
                      type="text"
                      value={form.full_name}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          full_name: event.target.value,
                        }))
                      }
                      placeholder="Enter student full name"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Enrollment Number *
                    </label>

                    <input
                      required
                      type="text"
                      value={form.enrollment_no}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          enrollment_no: event.target.value,
                        }))
                      }
                      placeholder="Enter enrollment number"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Student Email *
                    </label>

                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                      placeholder="student@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Phone Number
                    </label>

                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          phone: event.target.value,
                        }))
                      }
                      placeholder="+91 XXXXX XXXXX"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>
                </div>
              </div>

              {/* ACADEMIC DETAILS */}

              <div>
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-black uppercase tracking-wider text-[#005BAC]">
                  Academic Information
                </h3>

                <div className="grid gap-5 sm:grid-cols-3">
                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Course / Branch
                    </label>

                    <input
                      type="text"
                      value={form.course}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          course: event.target.value,
                        }))
                      }
                      placeholder="e.g. B.Tech CSE"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Year
                    </label>

                    <select
                      value={form.year}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          year: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    >
                      <option value="">Select Year</option>
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                      <option value="5th Year">5th Year</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-black text-slate-700">
                      Semester
                    </label>

                    <select
                      value={form.semester}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          semester: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    >
                      <option value="">Select Semester</option>
                      {Array.from({ length: 10 }, (_, index) => (
                        <option
                          key={index + 1}
                          value={String(index + 1)}
                        >
                          Semester {index + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* LOGIN DETAILS */}

              <div>
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-black uppercase tracking-wider text-[#005BAC]">
                  Login Information
                </h3>

                <div>
                  <label className="mb-2 block text-sm font-black text-slate-700">
                    {editingStudent
                      ? "New Password (Optional)"
                      : "Login Password *"}
                  </label>

                  <input
                    type="password"
                    required={!editingStudent}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        password: event.target.value,
                      }))
                    }
                    placeholder={
                      editingStudent
                        ? "Leave blank to keep existing password"
                        : "Enter a strong login password"
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none focus:border-[#005BAC] focus:bg-white focus:ring-4 focus:ring-blue-100"
                  />

                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Minimum 8 characters, including uppercase, lowercase,
                    number and special character. Password is managed by
                    Supabase Authentication, not stored as plain text.
                  </p>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  {error}
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-black text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#005BAC] px-7 py-3 text-sm font-black text-white shadow-md hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingStudent
                      ? "Save Changes"
                      : "Create Student Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================
          VIEW STUDENT MODAL
      ====================================================== */}

      {selectedStudent && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl">

            <div className="flex items-start justify-between bg-gradient-to-r from-[#005BAC] to-[#0878d1] px-6 py-6 text-white">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">
                  STUDENT PROFILE
                </p>

                <h2 className="mt-1 text-2xl font-black">
                  {selectedStudent.full_name}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-2xl hover:bg-white/20"
              >
                ×
              </button>
            </div>

            <div className="grid gap-4 p-6 sm:grid-cols-2">
              {[
                ["Full Name", selectedStudent.full_name],
                ["Enrollment Number", selectedStudent.enrollment_no],
                ["Email", selectedStudent.email],
                ["Phone", selectedStudent.phone || "—"],
                ["Course / Branch", selectedStudent.course || "—"],
                ["Year", selectedStudent.year || "—"],
                ["Semester", selectedStudent.semester || "—"],
                ["Student ID", selectedStudent.id],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-2xl bg-slate-50 p-4"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {label}
                  </p>

                  <p className="mt-1 break-all font-black text-slate-800">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 px-6 py-5">
              <button
                type="button"
                onClick={() => openEditStudent(selectedStudent)}
                className="rounded-xl bg-blue-50 px-5 py-3 text-sm font-black text-[#005BAC] hover:bg-blue-100"
              >
                Edit Student
              </button>

              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-xl bg-slate-100 px-5 py-3 text-sm font-black text-slate-700 hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
