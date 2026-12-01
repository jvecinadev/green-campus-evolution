"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { NotificationItem, NotificationsResponse } from "@/types/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export function NotificationsPopover() {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await apiFetch<NotificationsResponse | NotificationItem[]>(
        "/notifications",
        { params: { limit: 15, offset: 0 } }
      );

      if (Array.isArray(data)) {
        setItems(data);
        setUnreadCount(data.filter((n) => !n.is_read).length);
      } else {
        setItems(data.items ?? []);
        setUnreadCount(
          data.unread_count ??
            (data.items ?? []).filter((n) => !n.is_read).length
        );
      }
    } catch {
      // Fail quietly on background poll
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 45000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const handleMarkRead = async (id: number) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "POST" });
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, is_read: true } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
      setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
      toast.success("All notifications marked as read.");
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          if (!isOpen) fetchNotifications();
        }}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={isOpen}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-brand-gold"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand-gold px-1 text-xs font-extrabold text-brand-gold-foreground shadow">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Notifications list"
            className="absolute right-0 z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-brand-blue px-4 py-3 text-white">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-brand-gold px-2 py-0.5 text-xs font-bold text-slate-900">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-gold hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {isLoading && items.length === 0 ? (
                <div className="flex items-center justify-center py-8 text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  Loading notifications...
                </div>
              ) : items.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  You&apos;re all caught up!
                </p>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => !item.is_read && handleMarkRead(item.id)}
                    className={`cursor-pointer p-3.5 transition hover:bg-slate-50 ${
                      !item.is_read ? "bg-brand-blue-light/40" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      {!item.is_read && (
                        <span
                          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-blue"
                          aria-label="Unread"
                        />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {item.message}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {formatDistanceToNow(new Date(item.created_at), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}