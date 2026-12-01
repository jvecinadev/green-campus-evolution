"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Download, Eye, Loader2, Sparkles } from "lucide-react";
import { apiDownloadFile, apiFetch, ApiError } from "@/lib/api";
import { CertificatePreviewItem, GeneratedCertificate } from "@/types/api";
import { toast } from "sonner";

export default function AdminCertificatesPage() {
  const [month, setMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [rankingBasis, setRankingBasis] = useState<
    "TOTAL_POINTS" | "PER_LEARNER"
  >("TOTAL_POINTS");
  const [topN, setTopN] = useState<number>(3);
  const [reissue, setReissue] = useState<boolean>(false);

  const [previewItems, setPreviewItems] = useState<CertificatePreviewItem[]>(
    []
  );
  const [certificates, setCertificates] = useState<GeneratedCertificate[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const loadPreviewAndCertificates = useCallback(async () => {
    try {
      setIsLoadingPreview(true);
      const [rankingRes, certsRes] = await Promise.all([
        apiFetch<CertificatePreviewItem[] | { items: CertificatePreviewItem[] }>(
          "/admin/certificates/ranking",
          {
            params: { month, ranking_basis: rankingBasis, top_n: topN },
          }
        ),
        apiFetch<GeneratedCertificate[] | { items: GeneratedCertificate[] }>(
          "/admin/certificates",
          { params: { month } }
        ),
      ]);

      setPreviewItems(
        Array.isArray(rankingRes) ? rankingRes : rankingRes.items ?? []
      );
      setCertificates(
        Array.isArray(certsRes) ? certsRes : certsRes.items ?? []
      );
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsLoadingPreview(false);
    }
  }, [month, rankingBasis, topN]);

  useEffect(() => {
    loadPreviewAndCertificates();
  }, [loadPreviewAndCertificates]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    try {
      await apiFetch("/admin/certificates/generate", {
        method: "POST",
        body: {
          month,
          ranking_basis: rankingBasis,
          top_n: topN,
          reissue,
        },
      });
      toast.success(`Certificates generated for ${month}!`);
      loadPreviewAndCertificates();
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadZip = async () => {
    try {
      await apiDownloadFile(
        "/admin/certificates/download",
        `certificates-${month}.zip`,
        { month }
      );
      toast.success("Downloaded monthly certificates ZIP.");
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  const handleDownloadSingle = async (cert: GeneratedCertificate) => {
    try {
      await apiDownloadFile(
        `/admin/certificates/${cert.id}/download`,
        `certificate-${cert.section_name}-${cert.period_month}-R${cert.revision}.pdf`
      );
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-blue">
            Monthly Eco-Certificates
          </h1>
          <p className="text-sm text-slate-600">
            Preview top-performing sections, generate PDF certificates, and
            download archives.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-gold px-4 py-2.5 text-xs font-extrabold text-brand-gold-foreground shadow hover:bg-brand-gold-hover"
        >
          <Download className="h-4 w-4 text-brand-blue" />
          Download {month} ZIP
        </button>
      </div>

      {/* Section 1: Generate Certificates Form */}
      <form
        onSubmit={handleGenerate}
        className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:grid-cols-5"
      >
        <div>
          <label className="block text-xs font-bold text-slate-700">
            Month (YYYY-MM)
          </label>
          <input
            type="month"
            required
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            Ranking Basis
          </label>
          <select
            value={rankingBasis}
            onChange={(e) =>
              setRankingBasis(
                e.target.value as "TOTAL_POINTS" | "PER_LEARNER"
              )
            }
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="TOTAL_POINTS">Total Points</option>
            <option value="PER_LEARNER">Points Per Learner</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            Top N (1–10)
          </label>
          <input
            type="number"
            min={1}
            max={10}
            value={topN}
            onChange={(e) => setTopN(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex items-center pt-5">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={reissue}
              onChange={(e) => setReissue(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-blue"
            />
            Reissue (Increment Revision)
          </label>
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={isGenerating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover disabled:opacity-50"
          >
            <Award className="h-4 w-4 text-brand-gold" />
            {isGenerating ? "Generating..." : "Generate PDFs"}
          </button>
        </div>
      </form>

      {/* Section 2: Ranking Preview Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 mb-3">
          <Eye className="h-4 w-4 text-brand-blue" />
          <h2 className="text-base font-extrabold text-brand-blue">
            Ranking Preview ({month})
          </h2>
        </div>

        {isLoadingPreview ? (
          <div className="py-8 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-blue" />
          </div>
        ) : previewItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No sections with verified points found for {month}.
          </p>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
              <tr>
                <th className="px-4 py-2.5">Rank</th>
                <th className="px-4 py-2.5">Section</th>
                <th className="px-4 py-2.5">Total Points</th>
                <th className="px-4 py-2.5">Per Learner Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {previewItems.map((item) => (
                <tr key={item.section_id}>
                  <td className="px-4 py-2.5 font-black text-brand-blue">
                    #{item.rank}
                  </td>
                  <td className="px-4 py-2.5 font-semibold">
                    {item.section_name}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="rounded-full bg-brand-gold px-2.5 py-0.5 text-xs font-extrabold text-brand-gold-foreground">
                      {item.total_points} pts
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {item.points_per_learner?.toFixed(1) ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Section 3: Generated Certificates List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-brand-gold" />
          <h2 className="text-base font-extrabold text-brand-blue">
            Issued Certificates ({month})
          </h2>
        </div>

        {certificates.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No certificates generated for {month} yet.
          </p>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-brand-blue text-xs font-bold uppercase text-white">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Section</th>
                <th className="px-4 py-3">Basis</th>
                <th className="px-4 py-3">Revision</th>
                <th className="px-4 py-3 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {certificates.map((cert) => (
                <tr key={cert.id}>
                  <td className="px-4 py-3 font-bold text-brand-blue">
                    #{cert.rank_position}
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {cert.section_name}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {cert.ranking_basis}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono font-bold">
                    R{cert.revision ?? 1}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(cert)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-blue-hover"
                    >
                      <Download className="h-3.5 w-3.5 text-brand-gold" />
                      PDF
                    </button>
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