"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api";

export type AppNotifType =
  | "order_confirmed"
  | "bus_arriving"
  | "bus_arrived"
  | "breakdown"
  | "accident"
  | "delay"
  | "diversion"
  | "refund"
  | "info";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: AppNotifType;
  ts: number;
  read: boolean;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  pushNotification: (item: {
    id: string;
    title: string;
    message: string;
    type: AppNotifType;
  }) => void;
  markAllRead: () => void;
  clearAll: () => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  pushNotification: () => {},
  markAllRead: () => {},
  clearAll: () => {},
});

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback(
    (item: {
      id: string;
      title: string;
      message: string;
      type: AppNotifType;
    }) => {
      if (seenIdsRef.current.has(item.id)) return;
      seenIdsRef.current.add(item.id);

      const entry: AppNotification = {
        ...item,
        ts: Date.now(),
        read: false,
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 25));
      setToasts((prev) => [entry, ...prev].slice(0, 3));

      window.setTimeout(() => {
        dismissToast(entry.id);
      }, 6500);
    },
    [dismissToast]
  );

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
    setToasts([]);
  }, []);

  // Poll server broadcast / breakdown notifications every 8 seconds
  useEffect(() => {
    let active = true;
    const pollServer = async () => {
      try {
        const list = await api.getNotifications();
        if (!active) return;
        for (const n of list) {
          pushNotification({
            id: `srv-${n.id}`,
            title: n.title,
            message: n.message,
            type: n.notif_type,
          });
        }
      } catch {
        // ignore transient errors
      }
    };
    pollServer();
    const timer = window.setInterval(pollServer, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pushNotification]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        pushNotification,
        markAllRead,
        clearAll,
      }}
    >
      {children}

      {/* Floating Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-20 right-4 z-[80] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => {
            const isAlert =
              toast.type === "breakdown" ||
              toast.type === "accident" ||
              toast.type === "delay";
            const isSuccess =
              toast.type === "order_confirmed" ||
              toast.type === "bus_arrived" ||
              toast.type === "refund";
            const borderCls = isAlert
              ? "border-tertiary/50"
              : isSuccess
              ? "border-primary/50"
              : "border-secondary/40";
            const iconName =
              toast.type === "order_confirmed"
                ? "check_circle"
                : toast.type === "refund"
                ? "currency_rupee"
                : toast.type === "breakdown" || toast.type === "accident"
                ? "warning"
                : toast.type === "bus_arrived" || toast.type === "bus_arriving"
                ? "directions_bus"
                : "notifications";

            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto bg-surface-container-low/95 backdrop-blur-xl border ${borderCls} rounded-2xl p-3.5 shadow-2xl flex items-start gap-2.5 text-xs`}
              >
                <span
                  className={`material-symbols-outlined text-[20px] shrink-0 ${
                    isAlert
                      ? "text-tertiary"
                      : isSuccess
                      ? "text-primary"
                      : "text-secondary"
                  }`}
                >
                  {iconName}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-on-surface truncate">
                    {toast.title}
                  </div>
                  <div className="text-on-surface-variant mt-0.5 leading-snug">
                    {toast.message}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="text-outline hover:text-on-surface px-1 font-bold"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
