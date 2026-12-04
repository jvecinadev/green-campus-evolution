


"use client";

import React, { useEffect, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface AuditEntry {
  id: number;
  actor_id: number | null;
  actor_username?: string | null;
  action: string;
  target_type?: string | null;
  target_id?: string | number | null;
  details?: unknown;
  created_at: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    apiFetch<AuditEntry[] | { items: AuditEntry[] }>("/admin/audit-logs", {
      params: { limit: 100 },
    })
      .then((res) => setLogs(Array.isArray(res) ? res : res.items ?? []))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-blue">
          Immutable Audit Trail
        </h1>
        <p className="text-sm text-slate-600">
          Chronological record of security, verification, and administrative
          events.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-brand-blue text-xs font-bold uppercase text-white">
            <tr>
              <th className="px-4 py-3.5">Timestamp</th>
              <th className="px-4 py-3.5">Actor</th>
              <th className="px-4 py-3.5">Action</th>
              <th className="px-4 py-3.5">Target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              <tr>
                <td colSpan={4} className="py-10 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-blue" />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(entry.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {entry.actor_username ||
                      (entry.actor_id ? `User #${entry.actor_id}` : "System")}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue-light px-2.5 py-0.5 font-mono text-xs font-bold text-brand-blue">
                      <ShieldAlert className="h-3 w-3" />
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {entry.target_type || "—"}{" "}
                    {entry.target_id ? `#${entry.target_id}` : ""}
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