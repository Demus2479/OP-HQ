import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { AlertTriangle, Info, Zap, CheckCircle2 } from "lucide-react";

const API = import.meta.env.VITE_API_URL ?? "";

interface Notification {
  type: string;
  message: string;
  severity: "info" | "warning" | "urgent";
  link?: string;
}

const SEVERITY_STYLES: Record<string, { dot: string; text: string }> = {
  urgent: { dot: "bg-red-400", text: "text-red-200" },
  warning: { dot: "bg-amber-400", text: "text-amber-200" },
  info: { dot: "bg-sky-400", text: "text-sky-200" },
};

const SEP = "·";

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

  const urgentCount = notifications.filter(n => n.severity === "urgent").length;
  const warningCount = notifications.filter(n => n.severity === "warning").length;

  return (
    <div className="h-7 bg-slate-900 flex items-center shrink-0 overflow-hidden select-none">
      {/* Fixed label */}
      <div className="flex items-center gap-1.5 px-3 shrink-0 border-r border-slate-700 h-full bg-slate-800">
        {urgentCount > 0 ? (
          <Zap className="h-3 w-3 text-red-400" fill="currentColor" />
        ) : warningCount > 0 ? (
          <AlertTriangle className="h-3 w-3 text-amber-400" />
        ) : (
          <Info className="h-3 w-3 text-sky-400" />
        )}
        <span className="text-[10px] font-bold tracking-widest text-slate-300 uppercase whitespace-nowrap">
          {urgentCount > 0 ? `${urgentCount} Alert${urgentCount > 1 ? "s" : ""}` : "Updates"}
        </span>
      </div>

      {/* Scrolling track */}
      <div className="flex-1 overflow-hidden relative">
        <div
          className="flex items-center gap-6 whitespace-nowrap ticker-scroll"
          style={{ animationDuration: `${Math.max(18, notifications.length * 8)}s` }}
        >
          {/* Duplicate items for seamless loop */}
          {[...notifications, ...notifications].map((notif, idx) => {
            const styles = SEVERITY_STYLES[notif.severity] || SEVERITY_STYLES.info;
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-2 cursor-pointer group"
                onClick={() => notif.link && navigate(notif.link)}
              >
                <span className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${styles.dot}`} />
                <span className={`text-[11px] font-medium ${styles.text} group-hover:text-white transition-colors`}>
                  {notif.message}
                </span>
                <span className="text-slate-600 text-xs">{SEP}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
