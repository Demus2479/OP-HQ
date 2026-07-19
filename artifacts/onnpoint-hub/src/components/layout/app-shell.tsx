import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { LayoutDashboard, Users, Calendar, FileText, Settings, LogOut, Inbox, FileSignature, Briefcase, PanelLeftClose, PanelLeftOpen, MapPin, Calculator, Bell, PenLine, Menu, X, Trash2 } from "lucide-react";
import { APP_VERSION } from "@/version";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUpsertTeamMember } from "@workspace/api-client-react";
import { useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { BusinessPanel } from "@/components/layout/business-panel";
import { NotificationTicker } from "@/components/layout/notification-ticker";
import { InstallPrompt } from "@/components/layout/install-prompt";

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { type: "divider", label: "Projects" },
  { name: "Enquiries", href: "/enquiries", icon: Inbox },
  { name: "Quotes", href: "/quotes", icon: FileSignature },
  { name: "Live Projects", href: "/live-projects", icon: Briefcase },
  { type: "divider", label: "Manage" },
  { name: "Clients", href: "/clients", icon: Users },
  { name: "Calendar", href: "/appointments", icon: Calendar },
  { name: "Reminders", href: "/reminders", icon: Bell },
  { name: "Invoices", href: "/invoices", icon: FileText },
  { name: "Team", href: "/team", icon: Users },
  { name: "Settings", href: "/settings", icon: Settings },
  { name: "Recycle Bin", href: "/recycle-bin", icon: Trash2 },
];

type NavItem =
  | { name: string; href: string; icon: React.ComponentType<{ className?: string }> }
  | { type: "divider"; label: string };

export function AppShell({ children, noPadding = false }: { children: React.ReactNode; noPadding?: boolean }) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const upsertTeamMember = useUpsertTeamMember();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("sidebar-collapsed") === "true"; } catch { return false; }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (user) {
      upsertTeamMember.mutate({
        data: {
          id: user.id,
          name: user.fullName ||
            [user.firstName, user.lastName].filter(Boolean).join(" ") ||
            (user.primaryEmailAddress?.emailAddress?.split("@")[0]
              ?.replace(/[._-]+/g, " ")
              ?.replace(/\b\w/g, c => c.toUpperCase()) ?? "Unknown"),
          email: user.primaryEmailAddress?.emailAddress || "",
          avatarUrl: user.imageUrl,
        }
      });
    }
  }, [user?.id]);

  function toggle() {
    setCollapsed(c => {
      const next = !c;
      try { localStorage.setItem("sidebar-collapsed", String(next)); } catch {}
      return next;
    });
  }

  const topBarPages: { href: string; name: string }[] = [
    { href: "/planning-data", name: "Planning Data" },
    { href: "/calculations", name: "Calculations" },
  ];

  const pageTitle =
    topBarPages.find(p => location.startsWith(p.href))?.name ||
    (navItems as NavItem[])
      .filter((i): i is { name: string; href: string; icon: React.ComponentType<{ className?: string }> } => !("type" in i))
      .find(i => location.startsWith(i.href))?.name ||
    "Dashboard";

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen bg-slate-50">
        {/* Mobile nav backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 bg-black/40 z-40 md:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Sidebar — hidden on mobile unless mobileNavOpen, inline on desktop */}
        <aside
          className={`
            bg-red-50 text-slate-700 flex flex-col border-r border-red-100 shrink-0
            transition-transform duration-200
            fixed md:relative inset-y-0 left-0 z-50 md:z-auto
            ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0
          `}
          style={{ width: collapsed ? "56px" : "224px" }}
        >
          {/* Logo + toggle */}
          <div className={`border-b border-red-100 flex items-center shrink-0 ${collapsed ? "justify-center py-3 px-2" : "px-4 py-3 gap-2"}`}>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <img src="/logo-onn-point.png" alt="Onn Point Civil Engineering" className="h-14 w-auto" />
                <p className="text-[10px] text-slate-400 mt-0.5 pl-0.5">{APP_VERSION}</p>
              </div>
            )}
            <button
              onClick={toggle}
              className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-100 transition-colors shrink-0"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          {/* Nav */}
          <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto overflow-x-hidden">
            {(navItems as NavItem[]).map((item, i) => {
              if ("type" in item) {
                if (collapsed) {
                  return <div key={`divider-${i}`} className="my-2 border-t border-red-100 mx-1" />;
                }
                return (
                  <div key={`divider-${i}`} className="px-2 pt-3 pb-1">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">{item.label}</p>
                  </div>
                );
              }

              const isActive = location.startsWith(item.href);
              const Icon = item.icon;

              const linkEl = (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-2.5 rounded-md text-sm font-medium transition-colors ${
                    collapsed ? "justify-center px-0 py-2" : "px-3 py-2"
                  } ${
                    isActive
                      ? "bg-red-700 text-white"
                      : "text-slate-600 hover:bg-red-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && item.name}
                </Link>
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.name}>
                    <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                    <TooltipContent side="right">{item.name}</TooltipContent>
                  </Tooltip>
                );
              }

              return linkEl;
            })}
          </nav>

          {/* User footer */}
          <div className={`border-t border-red-100 ${collapsed ? "p-2 flex flex-col items-center gap-2" : "p-3"}`}>
            {user ? (
              collapsed ? (
                <>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Avatar className="h-7 w-7 border border-red-200 shrink-0 cursor-pointer">
                        <AvatarImage src={user.imageUrl} />
                        <AvatarFallback className="bg-red-100 text-red-700 text-xs">{user.firstName?.[0]}</AvatarFallback>
                      </Avatar>
                    </TooltipTrigger>
                    <TooltipContent side="right">{user.fullName}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => signOut({ redirectUrl: "/" })}
                        className="p-1.5 text-slate-400 hover:text-red-700 transition-colors rounded-md hover:bg-red-100"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right">Sign Out</TooltipContent>
                  </Tooltip>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <Avatar className="h-7 w-7 border border-red-200 shrink-0">
                      <AvatarImage src={user.imageUrl} />
                      <AvatarFallback className="bg-red-100 text-red-700 text-xs">{user.firstName?.[0]}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">{user.fullName}</p>
                      <p className="text-[10px] text-slate-500 truncate">{user.primaryEmailAddress?.emailAddress}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => signOut({ redirectUrl: "/" })}
                    className="flex items-center gap-2 text-xs text-slate-400 hover:text-red-700 transition-colors w-full px-1 py-0.5"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </>
              )
            ) : (
              /* Dev mode — not signed in */
              collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="w-7 h-7 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center cursor-default">
                      <span className="text-[9px] font-bold text-amber-700">DEV</span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right">Dev mode — not signed in</TooltipContent>
                </Tooltip>
              ) : (
                <div className="flex items-center gap-2.5 px-1 py-0.5">
                  <div className="w-7 h-7 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
                    <span className="text-[9px] font-bold text-amber-700">DEV</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-900">Dev mode</p>
                    <p className="text-[10px] text-slate-500">Not signed in</p>
                  </div>
                </div>
              )
            )}
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Topbar */}
          <header className="h-12 bg-white border-b border-slate-200 flex items-center justify-between px-3 md:px-5 shrink-0">
            <div className="flex items-center gap-2">
              {/* Mobile hamburger */}
              <button
                className="md:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h2 className="text-sm font-semibold text-slate-700 tracking-tight">{pageTitle}</h2>
            </div>

            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/planning-data"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      location.startsWith("/planning-data")
                        ? "text-red-700 bg-red-50 ring-1 ring-red-200"
                        : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Planning</span>
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="bottom">Planning Data</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/calculations"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      location.startsWith("/calculations")
                        ? "text-red-700 bg-red-50 ring-1 ring-red-200"
                        : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    <span>Calculators</span>
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="bottom">Drainage Calculators</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/sketchpad"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      location.startsWith("/sketchpad")
                        ? "text-red-700 bg-red-50 ring-1 ring-red-200"
                        : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    <span>Annotate</span>
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="bottom">Sketchpad &amp; Annotations</TooltipContent>
              </Tooltip>
              <div className="w-px h-5 bg-slate-200 mx-1" />
              <BusinessPanel />
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search..."
                  className="pl-3 pr-3 py-1.5 bg-slate-100 border-none rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-red-400 w-48"
                />
              </div>
            </div>
          </header>

          {/* Notification Ticker */}
          <NotificationTicker />

          {/* Page Content */}
          <div className={noPadding ? "flex-1 overflow-hidden" : "flex-1 overflow-auto p-6"}>
            {children}
          </div>
        </main>
      </div>
      <InstallPrompt />
    </TooltipProvider>
  );
}
