"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BrainCircuit,
  Clock,
  Loader2,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { AdminDashboardData } from "@/types/api";

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadAdminDashboard() {
      try {
        const res = await apiFetch<AdminDashboardData>("/admin/dashboard");
        setData(res);
      } catch {
        // Fallback if empty
      } finally {
        setIsLoading(false);
      }
    }
    loadAdminDashboard();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-brand-blue" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-blue">
            School-Wide Admin Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Real-time KPIs, AI screening metrics, and eco-activity breakdown.
          </p>
        </div>
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover"
        >
          <Users className="h-4 w-4 text-brand-gold" />
          Manage Users &amp; CSV Import
        </Link>
      </div>

      {/* KPI Cards — Numbers strictly in Deep Blue (#000098) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Total Users
            </span>
            <Users className="h-5 w-5 text-brand-blue" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {(data?.total_users ?? 0).toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Active Learners
            </span>
            <Award className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {(data?.active_learners ?? 0).toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Total Eco-Points
            </span>
            <Sparkles className="h-5 w-5 text-brand-gold" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {(data?.total_points ?? 0).toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Pending Logs
            </span>
            <Clock className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {(data?.pending_logs ?? 0).toLocaleString()}
          </p>
        </div>
      </div>

      {/* AI Metrics & Activity Breakdown Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-brand-blue" />
            <h2 className="text-base font-extrabold text-brand-blue">
              AI Screening Metrics
            </h2>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
            <span className="text-xs font-semibold text-slate-500">
              Total AI Evaluated Logs
            </span>
            <p className="mt-1 text-2xl font-black text-brand-blue">
              {data?.ai_metrics?.evaluated_count ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-4 border border-amber-200">
            <span className="text-xs font-semibold text-amber-900">
              High-Confidence Officer Overrides
            </span>
            <p className="mt-1 text-2xl font-black text-brand-blue">
              {data?.ai_metrics?.high_confidence_overrides ?? 0}
            </p>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <h2 className="text-base font-extrabold text-brand-blue mb-4">
            Verified Activity Breakdown
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.activity_breakdown ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="activity_type" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar
                  dataKey="count"
                  name="Logs Count"
                  fill="#000098"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="points"
                  name="Eco-Points"
                  fill="#FFD700"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}