"use client";

import React, { useState } from "react";
import {
  AlertOctagon,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { CsvRowError } from "@/types/api";
import { toast } from "sonner";

interface CsvImportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CsvImportDialog({
  isOpen,
  onClose,
  onSuccess,
}: CsvImportDialogProps) {
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [rowErrors, setRowErrors] = useState<CsvRowError[]>([]);
  const [errorHeadline, setErrorHeadline] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRowErrors([]);
    setErrorHeadline(null);
    const file = e.target.files?.[0] ?? null;
    setCsvFile(file);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile) {
      toast.error("Please select a CSV file to upload.");
      return;
    }

    setIsUploading(true);
    setRowErrors([]);
    setErrorHeadline(null);

    const formData = new FormData();
    formData.append("file", csvFile);

    try {
      await apiFetch("/admin/users/import", {
        method: "POST",
        body: formData,
      });

      toast.success("CSV batch imported atomically! All users created.");
      setCsvFile(null);
      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (
          err.status === 422 &&
          Array.isArray(err.errors) &&
          err.errors.length > 0
        ) {
          setErrorHeadline(
            err.detail ||
              "Validation failed on one or more rows. Atomic rollback completed — ZERO users were imported."
          );
          setRowErrors(err.errors);
          toast.error("CSV validation failed. Zero users were imported.");
        } else {
          setErrorHeadline(err.detail || err.title);
          toast.error(err.detail || err.title);
        }
      } else {
        setErrorHeadline("Unexpected error while uploading CSV file.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-brand-blue px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-brand-gold" />
            <h2 id="csv-import-modal-title" className="text-base font-bold">
              Atomic Bulk User CSV Import
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import dialog"
            className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleImportSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
            <p className="font-bold text-slate-900">Required CSV Columns:</p>
            <code className="block rounded bg-white p-2 font-mono text-[11px] text-brand-blue border border-slate-200">
              username,full_name,role,section_name,temporary_password,officer_sections
            </code>
            <p className="text-slate-500 pt-1">
              All rows are validated atomically before insertion. If any row has
              an error, the entire batch rolls back and zero accounts are
              created.
            </p>
          </div>

          <div>
            <label
              htmlFor="csv-file-input"
              className="block text-sm font-bold text-slate-800"
            >
              Select CSV File
            </label>
            <input
              id="csv-file-input"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelect}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 file:mr-4 file:rounded-lg file:border-0 file:bg-brand-blue file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-brand-blue-hover"
            />
          </div>

          {errorHeadline && (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border-2 border-red-500 bg-red-50 p-4"
            >
              <div className="flex items-start gap-2.5 text-red-900">
                <AlertOctagon className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
                <div>
                  <h3 className="text-sm font-extrabold">
                    Atomic Import Aborted — Zero Users Imported
                  </h3>
                  <p className="mt-0.5 text-xs text-red-800">{errorHeadline}</p>
                </div>
              </div>

              {rowErrors.length > 0 && (
                <div className="max-h-60 overflow-y-auto rounded-xl border border-red-200 bg-white">
                  <table className="min-w-full divide-y divide-red-100 text-left text-xs">
                    <thead className="bg-red-100/80 font-bold uppercase text-red-950 sticky top-0">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5 w-20">
                          Row #
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 w-40">
                          Username
                        </th>
                        <th scope="col" className="px-3.5 py-2.5">
                          Validation Error
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-red-100">
                      {rowErrors.map((errItem, idx) => (
                        <tr
                          key={`${errItem.row}-${idx}`}
                          className="hover:bg-red-50/40"
                        >
                          <td className="px-3.5 py-2 font-mono font-bold text-red-900">
                            Row {errItem.row}
                          </td>
                          <td className="px-3.5 py-2 font-medium text-slate-800">
                            {errItem.username || (
                              <span className="italic text-slate-400">
                                (empty)
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2 text-red-700 font-medium">
                            {errItem.message ||
                              errItem.error ||
                              "Invalid row data"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!csvFile || isUploading}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Validating &amp; Importing...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 text-brand-gold" />
                  Validate &amp; Import CSV
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}