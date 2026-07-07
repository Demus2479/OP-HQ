import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { AlertTriangle, Radio } from "lucide-react";

const API = import.meta.env.VITE_API_URL ?? "";

interface Notification {
  type: string;
  message: string;
  severity: "info" | "warning" | "urgent";
  link?: string;
}

const SEVERITY_DOT: Record<string, string> = {
  urgent: "bg-white",
  warning: "bg-amber-300",
  info:    "bg-red-200",
};

export function NotificationTicker() {
  const [, navigate] = useLocation();

  const { data: notifications = [] } = useQuery<Notification[]>({
    queryKey: ["notifications"],
    queryFn: async () => {
      const r = await fetch(`${API}/api/notifications`);
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  if (notifications.length === 0) return null;

  const urgentCount  = notifications.filter(n => n.severity === "urgent").length;
  const warningCount = notifications.filter(n => n.severity === "warning").length;

  const hasUrgent  = urgentCount > 0;
  const hasWarning = !hasUrgent && warningCount > 0;

  return (
    <div className="h-7 bg-red-700 flex items-center shrink-0 overflow-hidden select-none">

      {/* Fixed brand label */}
      <div className="flex items-center gap-2 pl-3 pr-4 shrink-0 border-r border-red-600 h-full bg-red-800">
        {hasUrgent ? (
          <AlertTriangle className="h-3 w-3 text-amber-300 shrink-0" strokeWidth={2.5} />
        ) : (
          <Radio className="h-3 w-3 text-red-300 shrink-0" strokeWidth={2} />
        )}
        <span className="text-[10px] font-bold tracking-[0.12em] text-white uppercase whitespace-nowrap">
          {hasUrgent
            ? `${urgentCount} Alert${urgentCount > 1 ? "s" : ""}`
            : hasWarning
            ? "Action Required"
            : "Updates"}
        </span>
      </div>

      {/* Fade-in edge */}
      <div className="w-6 shrink-0 h-full bg-gradient-to-r from-red-700 to-transparent z-10 pointer-events-none" />

      {/* Scrolling track */}
      <div className="flex-1 overflow-hidden relative -ml-6">
        <div
          className="flex items-center gap-0 whitespace-nowrap ticker-scroll"
          style={{ animationDuration: `${Math.max(20, notifications.length * 9)}s` }}
        >
          {[...notifications, ...notifications].map((notif, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-2 cursor-pointer group px-5"
              onClick={() => notif.link && navigate(notif.link)}
            >
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 opacity-90 ${SEVERITY_DOT[notif.severity] ?? SEVERITY_DOT.info}`}
              />
              <span className="text-[11px] font-medium text-white/85 group-hover:text-white transition-colors leading-none">
                {notif.message}
              </span>
              <span className="text-red-500 ml-3 text-xs" aria-hidden>|</span>
            </span>
          ))}
        </div>
      </div>

      {/* Fade-out edge */}
      <div className="w-8 shrink-0 h-full bg-gradient-to-l from-red-700 to-transparent pointer-events-none" />
    </div>
  );
}
