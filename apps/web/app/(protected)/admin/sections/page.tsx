"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Layers, Loader2, Plus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { toast } from "sonner";

interface SectionRecord {
  id: number;
  section_name: string;
  grade_level: number;
  school_year: string;
  is_active: boolean;
}

export default function AdminSectionsPage() {
  const [sections, setSections] = useState<SectionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [sectionName, setSectionName] = useState("");
  const [gradeLevel, setGradeLevel] = useState(7);
  const [schoolYear, setSchoolYear] = useState("2025-2026");
  const [isCreating, setIsCreating] = useState(false);

  const fetchSections = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await apiFetch<SectionRecord[] | { items: SectionRecord[] }>(
        "/admin/sections",
        { params: { include_inactive: true } }
      );
      setSections(Array.isArray(data) ? data : data.items ?? []);
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSections();
  }, [fetchSections]);

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      await apiFetch("/admin/sections", {
        method: "POST",
        body: {
          section_name: sectionName.trim(),
          grade_level: Number(gradeLevel),
          school_year: schoolYear.trim(),
        },
      });
      toast.success(`Section "${sectionName}" created!`);
      setSectionName("");
      fetchSections();
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleActive = async (sec: SectionRecord) => {
    try {
      await apiFetch(`/admin/sections/${sec.id}`, {
        method: "PATCH",
        body: { is_active: !sec.is_active },
      });
      toast.success("Section status updated.");
      fetchSections();
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-blue">
          School Sections Management
        </h1>
        <p className="text-sm text-slate-600">
          Create and manage class sections participating in the Virtual Garden.
        </p>
      </div>

      <form
        onSubmit={handleCreateSection}
        className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:grid-cols-4"
      >
        <div>
          <label className="block text-xs font-bold text-slate-700">
            Section Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Narra"
            value={sectionName}
            onChange={(e) => setSectionName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700">
            Grade Level *
          </label>
          <input
            type="number"
            min={1}
            max={12}
            required
            value={gradeLevel}
            onChange={(e) => setGradeLevel(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700">
            School Year *
          </label>
          <input
            type="text"
            required
            placeholder="2025-2026"
            value={schoolYear}
            onChange={(e) => setSchoolYear(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={isCreating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover disabled:opacity-50"
          >
            <Plus className="h-4 w-4 text-brand-gold" />
            {isCreating ? "Adding..." : "Add Section"}
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-brand-blue text-xs font-bold uppercase text-white">
            <tr>
              <th className="px-4 py-3.5">Section Name</th>
              <th className="px-4 py-3.5">Grade Level</th>
              <th className="px-4 py-3.5">School Year</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-blue" />
                </td>
              </tr>
            ) : sections.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  No sections created yet.
                </td>
              </tr>
            ) : (
              sections.map((sec) => (
                <tr key={sec.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-bold text-brand-blue flex items-center gap-2">
                    <Layers className="h-4 w-4 text-brand-gold" />
                    {sec.section_name}
                  </td>
                  <td className="px-4 py-3">Grade {sec.grade_level}</td>
                  <td className="px-4 py-3 text-slate-600">{sec.school_year}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        sec.is_active !== false
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {sec.is_active !== false ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(sec)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      {sec.is_active !== false ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}