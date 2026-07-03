import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { LayoutDashboard, Users, Calendar, FileText, Settings, LogOut, Search, Bell, Inbox, FileSignature, Briefcase } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUpsertTeamMember } from "@workspace/api-client-react";
import { useEffect } from "react";

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { type: "divider", label: "Projects" },
  { name: "Enquiries", href: "/enquiries", icon: Inbox },
  { name: "Quotes", href: "/quotes", icon: FileSignature },
  { name: "Live Projects", href: "/live-projects", icon: Briefcase },
  { type: "divider", label: "Manage" },
  { name: "Clients", href: "/clients", icon: Users },
  { name: "Appointments", href: "/appointments", icon: Calendar },
  { name: "Invoices", href: "/invoices", icon: FileText },
  { name: "Team", href: "/team", icon: Users },
  { name: "Settings", href: "/settings", icon: Settings },
];

type NavItem = 
  | { name: string; href: string; icon: React.ComponentType<{ className?: string }> }
  | { type: "divider"; label: string };

export function AppShell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const upsertTeamMember = useUpsertTeamMember();

  useEffect(() => {
    if (user) {
      upsertTeamMember.mutate({
        data: {
          id: user.id,
          name: user.fullName || "Unknown",
          email: user.primaryEmailAddress?.emailAddress || "",
          avatarUrl: user.imageUrl,
        }
      });
    }
  }, [user?.id]);

  return (
    <div className="flex h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className="w-56 bg-red-50 text-slate-700 flex flex-col border-r border-red-100 shrink-0">
        {/* Logo */}
        <div className="px-4 py-4 border-b border-red-100">
          <img src="/logo-onn-point.png" alt="Onn Point Civil Engineering" className="h-16 w-auto" />
        </div>

        <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
          {(navItems as NavItem[]).map((item, i) => {
            if ("type" in item) {
              return (
                <div key={`divider-${i}`} className="px-2 pt-3 pb-1">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">{item.label}</p>
                </div>
              );
            }
            const isActive = location.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-red-700 text-white"
                    : "text-slate-600 hover:bg-red-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-red-100">
          <div className="flex items-center gap-2.5 mb-2.5">
            <Avatar className="h-7 w-7 border border-red-200 shrink-0">
              <AvatarImage src={user?.imageUrl} />
              <AvatarFallback className="bg-red-100 text-red-700 text-xs">{user?.firstName?.[0]}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-slate-900 truncate">{user?.fullName}</p>
              <p className="text-[10px] text-slate-500 truncate">{user?.primaryEmailAddress?.emailAddress}</p>
            </div>
          </div>
          <button
            onClick={() => signOut({ redirectUrl: "/" })}
            className="flex items-center gap-2 text-xs text-slate-400 hover:text-red-700 transition-colors w-full px-1 py-0.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-12 bg-white border-b border-slate-200 flex items-center justify-between px-5 shrink-0">
          <h2 className="text-sm font-semibold text-slate-700 tracking-tight">
            {(navItems as NavItem[])
              .filter((i): i is { name: string; href: string; icon: React.ComponentType<{ className?: string }> } => !("type" in i))
              .find(i => location.startsWith(i.href))?.name || "Dashboard"}
          </h2>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search..."
                className="pl-8 pr-3 py-1.5 bg-slate-100 border-none rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-red-400 w-48"
              />
            </div>
            <button className="relative p-1.5 text-slate-400 hover:bg-slate-100 rounded-full transition-colors">
              <Bell className="h-4 w-4" />
              <span className="absolute top-1 right-1 h-1.5 w-1.5 bg-red-500 rounded-full"></span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-auto p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
