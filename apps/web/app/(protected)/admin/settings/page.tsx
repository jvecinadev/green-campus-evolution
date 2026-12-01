"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Save, Settings } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { toast } from "sonner";

export default function AdminSettingsPage() {
  const [settingsJson, setSettingsJson] = useState<string>("{}");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    apiFetch<Record<string, unknown>>("/admin/settings")
      .then((res) => {
        const payload = "settings" in res ? res.settings : res;
        setSettingsJson(JSON.stringify(payload, null, 2));
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const parsed = JSON.parse(settingsJson);
      await apiFetch("/admin/settings", {
        method: "PATCH",
        body: { settings: parsed },
      });
      toast.success("System settings saved!");
    } catch (err) {
      if (err instanceof SyntaxError) {
        toast.error("Invalid JSON format.");
      } else if (err instanceof ApiError) {
        toast.error(err.detail);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-blue">
          System Settings
        </h1>
        <p className="text-sm text-slate-600">
          Configure school-wide gamification thresholds and AI parameters.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
      >
        <div className="flex items-center gap-2 text-brand-blue font-bold text-sm">
          <Settings className="h-4 w-4" />
          <span>Configuration Payload (JSON)</span>
        </div>

        {isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-brand-blue" />
        ) : (
          <textarea
            rows={10}
            value={settingsJson}
            onChange={(e) => setSettingsJson(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs text-emerald-400"
          />
        )}

        <button
          type="submit"
          disabled={isSaving || isLoading}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-blue-hover disabled:opacity-50"
        >
          <Save className="h-4 w-4 text-brand-gold" />
          {isSaving ? "Saving..." : "Save Settings"}
        </button>
      </form>
    </div>
  );
}