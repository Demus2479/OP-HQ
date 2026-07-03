import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { LayoutDashboard, Trello, Users, Calendar, FileText, Settings, LogOut, Search, Bell } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUpsertTeamMember } from "@workspace/api-client-react";
import { useEffect } from "react";

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Pipeline", href: "/pipeline", icon: Trello },
  { name: "Clients", href: "/clients", icon: Users },
  { name: "Appointments", href: "/appointments", icon: Calendar },
  { name: "Invoices", href: "/invoices", icon: FileText },
  { name: "Team", href: "/team", icon: Users },
  { name: "Settings", href: "/settings", icon: Settings },
];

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
      <aside className="w-64 bg-red-50 text-slate-700 flex flex-col border-r border-red-100">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-red-100">
          <img src="/logo-onn-point.png" alt="Onn Point Civil Engineering" className="h-9 w-auto" />
        </div>
        
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {navItems.map((item) => {
            const isActive = location.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-red-700 text-white"
                    : "text-slate-600 hover:bg-red-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-red-100">
          <div className="flex items-center gap-3 mb-3">
            <Avatar className="h-8 w-8 border border-red-200">
              <AvatarImage src={user?.imageUrl} />
              <AvatarFallback className="bg-red-100 text-red-700 text-xs">{user?.firstName?.[0]}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-slate-900 truncate">{user?.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate">{user?.primaryEmailAddress?.emailAddress}</p>
            </div>
          </div>
          <button
            onClick={() => signOut({ redirectUrl: "/" })}
            className="flex items-center gap-2 text-xs text-slate-500 hover:text-red-700 transition-colors w-full px-1 py-1"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
          <h2 className="text-base font-semibold text-slate-800 tracking-tight">
            {navItems.find(i => location.startsWith(i.href))?.name || "Dashboard"}
          </h2>
          
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search projects, clients..."
                className="pl-9 pr-4 py-1.5 bg-slate-100 border-none rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-red-500 w-60"
              />
            </div>
            <button className="relative p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors">
              <Bell className="h-4.5 w-4.5" />
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 bg-red-500 rounded-full"></span>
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
