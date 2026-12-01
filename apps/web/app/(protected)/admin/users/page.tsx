"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { UserMe } from "@/types/api";
import { CsvImportDialog } from "@/components/admin/csv-import-dialog";
import { toast } from "sonner";

interface SectionItem {
  id: number;
  section_name: string;
  grade_level: number;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserMe[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [roleFilter, setRoleFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("LEARNER");
  const [tempPassword, setTempPassword] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await apiFetch<UserMe[] | { items: UserMe[] }>(
        "/admin/users",
        {
          params: {
            role: roleFilter || undefined,
            q: searchQuery || undefined,
          },
        }
      );
      setUsers(Array.isArray(data) ? data : data.items ?? []);
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsLoading(false);
    }
  }, [roleFilter, searchQuery]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    apiFetch<SectionItem[] | { items: SectionItem[] }>("/admin/sections")
      .then((res) => setSections(Array.isArray(res) ? res : res.items ?? []))
      .catch(() => {});
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await apiFetch("/admin/users", {
        method: "POST",
        body: {
          username: username.trim(),
          full_name: fullName.trim(),
          role,
          temporary_password: tempPassword,
          temp_password: tempPassword,
          section_id: sectionId ? Number(sectionId) : null,
        },
      });
      toast.success(`User ${username} created!`);
      setCreateModalOpen(false);
      setUsername("");
      setFullName("");
      setTempPassword("");
      setSectionId("");
      fetchUsers();
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (u: UserMe) => {
    try {
      await apiFetch(`/admin/users/${u.id}`, {
        method: "PATCH",
        body: { is_active: !u.is_active },
      });
      toast.success(
        `User ${u.username} ${!u.is_active ? "activated" : "deactivated"}.`
      );
      fetchUsers();
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-blue">
            Users &amp; Atomic CSV Import
          </h1>
          <p className="text-sm text-slate-600">
            Manage Learner, Officer, and Admin accounts or bulk-import via CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setCsvModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-gold px-4 py-2.5 text-xs font-extrabold text-brand-gold-foreground shadow hover:bg-brand-gold-hover"
          >
            <FileSpreadsheet className="h-4 w-4 text-brand-blue" />
            Import CSV
          </button>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover"
          >
            <Plus className="h-4 w-4 text-brand-gold" />
            Create User
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by username or full name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium"
        >
          <option value="">All Roles</option>
          <option value="LEARNER">LEARNER</option>
          <option value="OFFICER">OFFICER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-brand-blue text-xs font-bold uppercase text-white">
              <tr>
                <th className="px-4 py-3.5">Username</th>
                <th className="px-4 py-3.5">Full Name</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Section</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-blue" />
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-brand-blue">
                      {u.username}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {u.full_name}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-brand-blue-light px-2.5 py-0.5 text-xs font-bold text-brand-blue">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.section_name ||
                        (u.section_id ? `Section #${u.section_id}` : "—")}
                    </td>
                    <td className="px-4 py-3">
                      {u.is_active !== false ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                          <UserCheck className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-900">
                          <UserX className="h-3 w-3" /> Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        {u.is_active !== false ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Atomic CSV Import Modal */}
      <CsvImportDialog
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        onSuccess={fetchUsers}
      />

      {/* Create User Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-brand-blue px-6 py-4 text-white">
              <h2 className="text-base font-bold">Create New User</h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Role *
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="LEARNER">LEARNER</option>
                    <option value="OFFICER">OFFICER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Section
                  </label>
                  <select
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        G{s.grade_level} - {s.section_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Temporary Password *
                </label>
                <input
                  type="password"
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-brand-blue px-4 py-2 text-xs font-bold text-white hover:bg-brand-blue-hover disabled:opacity-50"
                >
                  {isSubmitting ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}