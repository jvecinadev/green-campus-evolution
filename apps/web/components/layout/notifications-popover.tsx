"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  CheckCheck,
  ChevronRight,
  Leaf,
  Loader2,
  RotateCw,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ApiError, apiFetch } from "@/lib/api";

type ApiRecord = Record<string, unknown>;
type LoadState = "loading" | "success" | "error";

interface AppNotification {
  key: string;
  serverId?: string | number;
  title: string;
  message: string;
  createdAt?: string;
  href?: string;
  kind?: string;
  read: boolean;
}

const FALLBACK_MESSAGE =
  "No additional details were included with this notification.";

const MANILA_DATE_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const HREF_KEYS = [
  "href",
  "link",
  "url",
  "action_url",
  "actionUrl",
  "route",
  "redirect_url",
  "deep_link",
  "deepLink",
] as const;

function isRecord(value: unknown): value is ApiRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickText(
  record: ApiRecord,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string") {
      const text = value.trim();

      if (text && !/^(undefined|null|n\/a)$/i.test(text)) {
        return text;
      }
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }

  return undefined;
}

function pickBoolean(
  record: ApiRecord,
  keys: readonly string[],
): boolean | undefined {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "boolean") {
      return value;
    }

    if (value === 1 || value === "1" || value === "true") {
      return true;
    }

    if (value === 0 || value === "0" || value === "false") {
      return false;
    }
  }

  return undefined;
}

function pickId(
  record: ApiRecord,
  keys: readonly string[],
): string | number | undefined {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === "string") {
      const text = value.trim();

      if (text && !/^(undefined|null)$/i.test(text)) {
        return text;
      }
    }
  }

  return undefined;
}

function parseCount(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.trunc(value));
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);

    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.trunc(parsed));
    }
  }

  return undefined;
}

function humanize(value?: string): string | undefined {
  if (!value) {
    return undefined;
  }

  const text = value.replace(/[_-]+/g, " ").trim();

  if (!text) {
    return undefined;
  }

  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

function extractHref(
  record: ApiRecord,
  data: ApiRecord,
): string | undefined {
  const raw =
    pickText(record, HREF_KEYS) ?? pickText(data, HREF_KEYS);

  if (!raw) {
    return undefined;
  }

  const replaced = raw.replace(
    /\{([a-zA-Z0-9_]+)\}/g,
    (placeholder, key: string) => {
      const candidate = record[key] ?? data[key];

      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }

      if (typeof candidate === "number" && Number.isFinite(candidate)) {
        return String(candidate);
      }

      return placeholder;
    },
  );

  const href = replaced.trim();

  if (!href || href === "#" || href.startsWith("//") || /[{}]/.test(href)) {
    return undefined;
  }

  // Discard links that would route to /undefined or into the API.
  if (/\bundefined\b|\bnull\b/i.test(href) || /^\/api(\/|$)/i.test(href)) {
    return undefined;
  }

  if (/^https?:\/\//i.test(href)) {
    return href;
  }

  if (href.startsWith("/")) {
    return href;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
    return undefined;
  }

  return `/${href.replace(/^\/+/, "")}`;
}

function getNotificationRows(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (!isRecord(payload)) {
    return [];
  }

  const candidates = [
    payload.items,
    payload.notifications,
    payload.results,
    payload.data,
    payload.records,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate;
    }

    if (isRecord(candidate)) {
      for (const nestedKey of [
        "items",
        "notifications",
        "results",
        "records",
      ]) {
        const nested = candidate[nestedKey];

        if (Array.isArray(nested)) {
          return nested;
        }
      }
    }
  }

  return [];
}

function normalizeNotification(
  value: unknown,
  index: number,
): AppNotification | null {
  if (typeof value === "string") {
    const text = value.trim();

    if (!text) {
      return null;
    }

    return {
      key: `notification-string-${index}`,
      title: "Notification",
      message: text,
      read: false,
    };
  }

  if (!isRecord(value)) {
    return null;
  }

  const record = value;
  const data = isRecord(record.data) ? record.data : {};

  const serverId =
    pickId(record, ["notification_id", "notificationId", "id", "uuid", "_id"]) ??
    pickId(data, ["notification_id", "notificationId", "id", "uuid", "_id"]);

  const kind = pickText(record, ["type", "category", "kind", "event_type"]) ??
    pickText(data, ["type", "category", "kind", "event_type"]);

  const title =
    pickText(record, ["title", "subject", "heading"]) ??
    pickText(data, ["title", "subject", "heading"]) ??
    pickText(record, ["type_label", "typeLabel", "category_label"]) ??
    pickText(data, ["type_label", "typeLabel", "category_label"]) ??
    humanize(kind) ??
    "Notification";

  const message =
    pickText(record, [
      "message",
      "body",
      "content",
      "description",
      "detail",
      "text",
      "summary",
    ]) ??
    pickText(data, [
      "message",
      "body",
      "content",
      "description",
      "detail",
      "text",
      "summary",
    ]) ??
    FALLBACK_MESSAGE;

  const createdAt =
    pickText(record, [
      "created_at",
      "createdAt",
      "timestamp",
      "sent_at",
      "sentAt",
      "time",
      "date",
    ]) ??
    pickText(data, [
      "created_at",
      "createdAt",
      "timestamp",
      "sent_at",
      "sentAt",
      "time",
      "date",
    ]);

  const readAt =
    record.read_at ?? record.readAt ?? data.read_at ?? data.readAt;

  const status = (
    pickText(record, ["status", "state"]) ??
    pickText(data, ["status", "state"]) ??
    ""
  ).toUpperCase();

  const read =
    pickBoolean(record, ["is_read", "isRead", "read"]) ??
    pickBoolean(data, ["is_read", "isRead", "read"]) ??
    (readAt !== null && readAt !== undefined
      ? true
      : status === "READ" || status === "SEEN");

  return {
    key:
      serverId !== undefined
        ? String(serverId)
        : `notification-${index}-${createdAt ?? "unknown"}`,
    serverId,
    title,
    message,
    createdAt,
    href: extractHref(record, data),
    kind,
    read,
  };
}

function normalizeNotifications(payload: unknown): {
  items: AppNotification[];
  unreadCount: number;
} {
  const rows = getNotificationRows(payload);
  const byKey = new Map<string, AppNotification>();

  rows.forEach((row, index) => {
    const item = normalizeNotification(row, index);

    if (item && !byKey.has(item.key)) {
      byKey.set(item.key, item);
    }
  });

  const items = Array.from(byKey.values());
  const computedUnread = items.reduce(
    (total, item) => total + (item.read ? 0 : 1),
    0,
  );

  if (!isRecord(payload)) {
    return { items, unreadCount: computedUnread };
  }

  const data = isRecord(payload.data) ? payload.data : {};
  const meta = isRecord(payload.meta) ? payload.meta : {};
  const summary = isRecord(payload.summary) ? payload.summary : {};

  const candidates = [
    payload.unread_count,
    payload.unreadCount,
    data.unread_count,
    data.unreadCount,
    meta.unread_count,
    meta.unreadCount,
    summary.unread_count,
    summary.unreadCount,
  ];

  for (const candidate of candidates) {
    const parsed = parseCount(candidate);

    if (parsed !== undefined) {
      return { items, unreadCount: parsed };
    }
  }

  return { items, unreadCount: computedUnread };
}

function getErrorMessage(error: unknown): string {
  const fallback =
    "Notifications are temporarily unavailable. Please try again.";

  if (error instanceof ApiError) {
    const detail = typeof error.detail === "string" ? error.detail.trim() : "";

    if (detail) {
      return detail;
    }

    const extra = error as ApiError & {
      title?: unknown;
      message?: unknown;
    };

    const title = typeof extra.title === "string" ? extra.title.trim() : "";

    if (title) {
      return title;
    }

    const message =
      typeof extra.message === "string" ? extra.message.trim() : "";

    if (message) {
      return message;
    }

    return fallback;
  }

  if (error instanceof Error) {
    return error.message.trim() || fallback;
  }

  return fallback;
}

function formatRelativeTime(value?: string) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return formatDistanceToNow(date, { addSuffix: true });
}

function formatAbsoluteTime(value?: string) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return MANILA_DATE_FORMATTER.format(date);
}

function NotificationGlyph({ kind }: { kind?: string }) {
  const normalized = (kind ?? "").toLowerCase();

  if (
    normalized.includes("verif") ||
    normalized.includes("approv") ||
    normalized.includes("success")
  ) {
    return (
      <CheckCheck className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
    );
  }

  if (
    normalized.includes("reject") ||
    normalized.includes("warning") ||
    normalized.includes("alert")
  ) {
    return (
      <AlertCircle className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
    );
  }

  if (
    normalized.includes("eco") ||
    normalized.includes("garden") ||
    normalized.includes("point")
  ) {
    return <Leaf className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />;
  }

  return <Bell className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />;
}

export function NotificationsPopover() {
  const router = useRouter();
  const pathname = usePathname();
  const panelId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const readInFlightRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  const selectedItem = selectedKey
    ? (items.find((item) => item.key === selectedKey) ?? null)
    : null;

  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  const loadNotifications = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (inFlightRef.current) {
        return;
      }

      inFlightRef.current = true;

      if (!options.silent) {
        setLoadState((current) =>
          current === "success" ? "success" : "loading",
        );
      }

      try {
        const payload = await apiFetch<unknown>("/notifications", {
          params: { limit: 30, offset: 0 },
        });

        if (!mountedRef.current) {
          return;
        }

        const normalized = normalizeNotifications(payload);

        setItems(normalized.items);
        setUnreadCount(normalized.unreadCount);
        setError("");
        setLoadState("success");
        hasLoadedRef.current = true;
      } catch (loadError) {
        if (!mountedRef.current) {
          return;
        }

        setError(getErrorMessage(loadError));

        // Keep an existing list visible when a background refresh fails.
        if (!hasLoadedRef.current) {
          setLoadState("error");
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadNotifications();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications({ silent: true });
      }
    }, 45_000);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void loadNotifications({ silent: true });
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    void loadNotifications({ silent: hasLoadedRef.current });
  }, [isOpen, loadNotifications]);

  useEffect(() => {
    setIsOpen(false);
    setSelectedKey(null);
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const panel = panelRef.current;
    const container = containerRef.current;
    const mobileQuery = window.matchMedia("(max-width: 639px)");
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    function syncOverflow(isMobile: boolean) {
      document.body.style.overflow = isMobile ? "hidden" : previousOverflow;
    }

    function handleMediaChange(event: MediaQueryListEvent) {
      syncOverflow(event.matches);
    }

    syncOverflow(mobileQuery.matches);

    const focusTimer = window.setTimeout(() => {
      panel?.focus({ preventScroll: true });
    }, 30);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();

        if (selectedKeyRef.current) {
          setSelectedKey(null);

          window.setTimeout(() => {
            panel?.focus({ preventScroll: true });
          }, 0);

          return;
        }

        setIsOpen(false);
        setSelectedKey(null);
        return;
      }

      if (event.key !== "Tab" || !panel) {
        return;
      }

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) {
        return;
      }

      const activeElement = document.activeElement;

      if (!panel.contains(activeElement)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (
        event.shiftKey &&
        (activeElement === first || activeElement === panel)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      if (container && !container.contains(event.target as Node)) {
        setIsOpen(false);
        setSelectedKey(null);
      }
    }

    mobileQuery.addEventListener("change", handleMediaChange);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.clearTimeout(focusTimer);
      mobileQuery.removeEventListener("change", handleMediaChange);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  function closePanel() {
    setIsOpen(false);
    setSelectedKey(null);
  }

  function handleTriggerClick() {
    if (isOpen) {
      closePanel();
      return;
    }

    setIsOpen(true);
  }

  const markItemRead = useCallback(async (item: AppNotification) => {
    if (item.read) {
      return;
    }

    setItems((current) =>
      current.map((entry) =>
        entry.key === item.key ? { ...entry, read: true } : entry,
      ),
    );
    setUnreadCount((current) => Math.max(0, current - 1));

    if (item.serverId === undefined) {
      return;
    }

    const requestKey = String(item.serverId);

    if (readInFlightRef.current.has(requestKey)) {
      return;
    }

    readInFlightRef.current.add(requestKey);

    try {
      await apiFetch(
        `/notifications/${encodeURIComponent(requestKey)}/read`,
        { method: "POST" },
      );
    } catch (markError) {
      setItems((current) =>
        current.map((entry) =>
          entry.key === item.key ? { ...entry, read: false } : entry,
        ),
      );
      setUnreadCount((current) => current + 1);
      toast.error(getErrorMessage(markError));
    } finally {
      readInFlightRef.current.delete(requestKey);
    }
  }, []);

  const routeTo = useCallback(
    (href: string) => {
      setIsOpen(false);
      setSelectedKey(null);

      if (/^https?:\/\//i.test(href)) {
        window.location.assign(href);
        return;
      }

      router.push(href);
    },
    [router],
  );

  const handleNotificationClick = useCallback(
    (item: AppNotification) => {
      void markItemRead(item);

      if (item.href) {
        routeTo(item.href);
        return;
      }

      setSelectedKey(item.key);

      window.setTimeout(() => {
        panelRef.current?.focus({ preventScroll: true });
      }, 0);
    },
    [markItemRead, routeTo],
  );

  const handleMarkAllRead = useCallback(async () => {
    if (isMarkingAll || unreadCount === 0) {
      return;
    }

    setIsMarkingAll(true);

    const previousItems = items;
    const previousUnread = unreadCount;

    setItems((current) =>
      current.map((item) => ({ ...item, read: true })),
    );
    setUnreadCount(0);

    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
      toast.success("All notifications marked as read.");
    } catch (markError) {
      setItems(previousItems);
      setUnreadCount(previousUnread);
      toast.error(getErrorMessage(markError));
    } finally {
      setIsMarkingAll(false);
    }
  }, [isMarkingAll, items, unreadCount]);

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTriggerClick}
        title={isOpen ? "Close notifications" : "Notifications"}
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : "Notifications"
        }
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] sm:h-10 sm:w-10 ${
          isOpen
            ? "border-[#FFD700] bg-[#FFD700] text-[#000098] shadow-sm"
            : "border-white/20 bg-white/10 text-white hover:bg-white/20 active:scale-95"
        }`}
      >
        <Bell
          className="h-[18px] w-[18px] sm:h-5 sm:w-5"
          strokeWidth={2.2}
          aria-hidden="true"
        />

        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className={`absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-black leading-none ring-2 ${
              isOpen
                ? "bg-[#000098] text-white ring-[#FFD700]"
                : "bg-[#FFD700] text-[#000098] ring-[#000098]"
            }`}
          >
            {badgeLabel}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <>
          <div
            aria-hidden="true"
            onClick={closePanel}
            className="fixed inset-x-0 bottom-0 top-16 z-40 cursor-default bg-slate-950/40 backdrop-blur-[2px] sm:hidden"
          />

          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${panelId}-title`}
            aria-busy={loadState === "loading" && items.length === 0}
            tabIndex={-1}
            className="animate-in fade-in-0 slide-in-from-top-2 fixed left-3 right-3 top-[4.5rem] z-50 flex max-h-[calc(100dvh-5.25rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left text-slate-900 shadow-2xl outline-none duration-150 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:max-h-[min(36rem,calc(100vh-6rem))] sm:w-[25rem]"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-3.5 py-3 sm:px-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id={`${panelId}-title`}
                    className="text-sm font-bold text-[#000098]"
                  >
                    Notifications
                  </h2>

                  {unreadCount > 0 ? (
                    <span className="rounded-full bg-[#FFD700] px-2 py-0.5 text-[10px] font-black tracking-wide text-[#000098]">
                      {badgeLabel} new
                    </span>
                  ) : null}
                </div>

                <p className="mt-0.5 text-[11px] text-slate-500">
                  Latest updates and review activity
                </p>

                <span
                  role="status"
                  aria-live="polite"
                  className="sr-only"
                >
                  {loadState === "loading" && items.length === 0
                    ? "Loading notifications"
                    : unreadCount > 0
                      ? `${unreadCount} unread notifications`
                      : "No unread notifications"}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    disabled={isMarkingAll}
                    title="Mark all as read"
                    aria-label="Mark all notifications as read"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#000098] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isMarkingAll ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCheck
                        className="h-4 w-4"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={closePanel}
                  aria-label="Close notifications"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#000098] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098]"
                >
                  <X
                    className="h-4 w-4"
                    strokeWidth={2.3}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {error && items.length > 0 ? (
              <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-900 sm:px-4">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <AlertCircle
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <span className="truncate">Couldn&apos;t refresh.</span>
                </span>

                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="shrink-0 text-[11px] font-bold underline underline-offset-2 hover:text-amber-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098]"
                >
                  Retry
                </button>
              </div>
            ) : null}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {selectedItem ? (
                <div className="bg-white p-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKey(null);

                      window.setTimeout(() => {
                        panelRef.current?.focus({ preventScroll: true });
                      }, 0);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg text-xs font-bold text-[#000098] transition-colors hover:text-[#00007a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
                  >
                    <ArrowLeft
                      className="h-3.5 w-3.5"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                    All notifications
                  </button>

                  <div className="mt-4 flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6e6f7] text-[#000098]">
                      <NotificationGlyph kind={selectedItem.kind} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-base font-bold leading-6 text-[#000098]">
                        {selectedItem.title}
                      </h3>

                      {formatAbsoluteTime(selectedItem.createdAt) ? (
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                          {formatAbsoluteTime(selectedItem.createdAt)}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                    {selectedItem.message}
                  </p>

                  {selectedItem.href ? (
                    <button
                      type="button"
                      onClick={() => routeTo(selectedItem.href as string)}
                      className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#000098] px-4 text-xs font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2"
                    >
                      Open update
                      <ArrowUpRight
                        className="h-4 w-4"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </button>
                  ) : null}
                </div>
              ) : loadState === "loading" && items.length === 0 ? (
                <div aria-hidden="true">
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="flex gap-3 border-b border-slate-100 px-3.5 py-3.5 last:border-b-0 sm:px-4"
                    >
                      <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-slate-100" />

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
                        <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                        <div className="h-2.5 w-24 animate-pulse rounded bg-slate-100" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : loadState === "error" && items.length === 0 ? (
                <div
                  role="alert"
                  className="flex flex-col items-center px-6 py-10 text-center"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                    <AlertCircle
                      className="h-5 w-5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>

                  <p className="mt-3 text-sm font-bold text-slate-800">
                    Couldn&apos;t load notifications
                  </p>

                  <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                    {error}
                  </p>

                  <button
                    type="button"
                    onClick={() => void loadNotifications()}
                    className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#000098] px-3.5 text-xs font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2"
                  >
                    <RotateCw
                      className="h-3.5 w-3.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    Try again
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-12 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <BellOff
                      className="h-5 w-5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>

                  <p className="mt-3 text-sm font-bold text-slate-800">
                    You&apos;re all caught up
                  </p>

                  <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                    New verification and section updates will appear here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const relativeTime = formatRelativeTime(item.createdAt);
                    const absoluteTime = formatAbsoluteTime(item.createdAt);

                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => handleNotificationClick(item)}
                          className={`group flex w-full items-start gap-3 px-3.5 py-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#000098] sm:px-4 ${
                            item.read
                              ? "bg-white hover:bg-slate-50"
                              : "bg-[#fffbeb] hover:bg-[#fff7d6]"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              item.read
                                ? "bg-slate-100 text-slate-500"
                                : "bg-[#e6e6f7] text-[#000098]"
                            }`}
                          >
                            <NotificationGlyph kind={item.kind} />
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span
                                className={`min-w-0 break-words text-sm ${
                                  item.read
                                    ? "font-semibold text-slate-700"
                                    : "font-bold text-[#000098]"
                                }`}
                              >
                                <span className="sr-only">
                                  {item.read
                                    ? "Read notification. "
                                    : "Unread notification. "}
                                </span>
                                {item.title}
                              </span>

                              {!item.read ? (
                                <span
                                  aria-hidden="true"
                                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#000098] ring-2 ring-[#fffbeb]"
                                />
                              ) : null}
                            </span>

                            <span className="mt-1 line-clamp-2 break-words text-xs leading-5 text-slate-600">
                              {item.message}
                            </span>

                            {relativeTime ? (
                              <time
                                dateTime={item.createdAt}
                                title={absoluteTime}
                                className="mt-1.5 block text-[11px] font-medium text-slate-400"
                              >
                                {relativeTime}
                              </time>
                            ) : null}
                          </span>

                          {item.href ? (
                            <ArrowUpRight
                              className="mt-2 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-[#000098]"
                              strokeWidth={2.2}
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronRight
                              className="mt-2 h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#000098]"
                              strokeWidth={2.2}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}