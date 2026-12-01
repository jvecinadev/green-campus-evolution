"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckSquare, ClipboardList, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { EcoLog, PaginatedLogsResponse } from "@/types/api";
import { useAuth } from "@/context/auth-context";

export default function OfficerDashboardPage() {
  const { user } = useAuth();
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadCount() {
      try {
        const data = await apiFetch<PaginatedLogsResponse | EcoLog[]>(
          "/verification/queue",
          { params: { status: "PENDING", limit: 50 } }
        );
        if (Array.isArray(data)) {
          setPendingCount(data.length);
        } else {
          setPendingCount(data.total ?? data.items?.length ?? 0);
        }
      } catch {
        // Ignore
      } finally {
        setIsLoading(false);
      }
    }
    loadCount();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-blue">
          Officer Verification Overview
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Welcome, {user?.full_name}. Review pending learner photo submissions
          for your assigned sections.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Pending Logs in Queue
            </span>
            <ClipboardList className="h-5 w-5 text-brand-blue" />
          </div>
          {isLoading ? (
            <Loader2 className="mt-3 h-6 w-6 animate-spin text-brand-blue" />
          ) : (
            <p className="mt-2 text-4xl font-black text-brand-blue">
              {pendingCount}
            </p>
          )}
          <Link
            href="/officer/queue"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover"
          >
            <CheckSquare className="h-4 w-4 text-brand-gold" />
            Open Verification Queue
          </Link>
        </div>
      </div>
    </div>
  );
}