"use client";

import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, Loader2, ShieldAlert } from "lucide-react";
import { apiDownloadFile, apiFetch, ApiError } from "@/lib/api";
import { toast } from "sonner";

interface CollusionPattern {
  endorser_id: number;
  endorser_name: string;
  recipient_id: number;
  recipient_name: string;
  endorsement_count: number;
  total_given: number;
  percentage: number;
}

export default function AdminReportsPage() {
  const [patterns, setPatterns] = useState<CollusionPattern[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    apiFetch<CollusionPattern[] | { items: CollusionPattern[] }>(
      "/admin/reports/endorsement-patterns"
    )
      .then((res) => setPatterns(Array.isArray(res) ? res : res.items ?? []))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  const handleExportCsv = async (reportType: string) => {
    try {
      await apiDownloadFile(
        "/admin/reports/export",
        `green-campus-${reportType}.csv`,
        { report_type: reportType }
      );
      toast.success(`Exported ${reportType} CSV!`);
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-blue">
          CSV Exports &amp; Endorsement Collusion Report
        </h1>
        <p className="text-sm text-slate-600">
          Export school-wide eco-logs or inspect abnormal peer endorsement
          patterns.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <button
          type="button"
          onClick={() => handleExportCsv("logs")}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover"
        >
          <Download className="h-4 w-4 text-brand-gold" />
          Export Eco-Logs CSV
        </button>

        <button
          type="button"
          onClick={() => handleExportCsv("standings")}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-gold px-4 py-2.5 text-xs font-extrabold text-brand-gold-foreground shadow hover:bg-brand-gold-hover"
        >
          <FileSpreadsheet className="h-4 w-4 text-brand-blue" />
          Export Section Standings CSV
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 mb-4">
          <ShieldAlert className="h-5 w-5 text-red-600" />
          <h2 className="text-base font-extrabold text-brand-blue">
            Flagged Endorsement Collusion Pairs
          </h2>
        </div>

        {isLoading ? (
          <div className="py-10 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-blue" />
          </div>
        ) : patterns.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No suspicious endorsement collusion patterns detected.
          </p>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-brand-blue text-xs font-bold uppercase text-white">
              <tr>
                <th className="px-4 py-3">Endorser</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Pair Count</th>
                <th className="px-4 py-3">Share (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {patterns.map((p, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-3 font-semibold">{p.endorser_name}</td>
                  <td className="px-4 py-3 font-semibold">
                    {p.recipient_name}
                  </td>
                  <td className="px-4 py-3">
                    {p.endorsement_count} / {p.total_given}
                  </td>
                  <td className="px-4 py-3 font-bold text-red-700">
                    {p.percentage?.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}