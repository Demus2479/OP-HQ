import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, Show, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/layout/error-boundary";
import NotFoundPage from "@/pages/not-found";
import DashboardPage from "@/pages/dashboard";
import EnquiriesPage from "@/pages/enquiries";
import QuotesPage from "@/pages/quotes";
import LiveProjectsPage from "@/pages/live-projects";
import ClientsPage from "@/pages/clients";
import AppointmentsPage from "@/pages/appointments";
import InvoicesPage from "@/pages/invoices";
import TeamPage from "@/pages/team";
import SettingsPage from "@/pages/settings";
import SignQuotePage from "@/pages/sign-quote";
import EnquiryFormPage from "@/pages/enquiry-form";
import PlanningDataPage from "@/pages/planning-data";
import CalculationsPage from "@/pages/calculations";
import RemindersPage from "@/pages/reminders";
import SketchpadPage from "@/pages/sketchpad";
import RecycleBinPage from "@/pages/recycle-bin";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;
}

if (!import.meta.env.DEV && !clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY');

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "none" as const,
  },
  variables: {
    colorPrimary: "#b91c1c",
    colorForeground: "#0f172a",
    colorMutedForeground: "#64748b",
    colorDanger: "#dc2626",
    colorBackground: "#ffffff",
    colorInput: "#f1f5f9",
    colorInputForeground: "#0f172a",
    colorNeutral: "#cbd5e1",
    fontFamily: "Inter, sans-serif",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "w-full max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none !p-0",
    footer: "!hidden",
    headerTitle: "!hidden",
    headerSubtitle: "!hidden",
    header: "!hidden",
    socialButtonsRoot: "!hidden",
    socialButtonsBlockButtonText: "!hidden",
    socialButtonsBlockButton: "!hidden",
    formFieldLabel: "text-slate-600 font-medium text-xs uppercase tracking-wide",
    footerActionLink: "!hidden",
    footerActionText: "!hidden",
    dividerRow: "!hidden",
    dividerText: "!hidden",
    identityPreviewEditButton: "text-red-700",
    formFieldSuccessText: "text-green-600",
    alertText: "text-slate-700 text-sm",
    formButtonPrimary: "!bg-red-700 hover:!bg-red-800 !text-white !font-semibold !rounded-md !h-10",
    formFieldInput: "!border-slate-200 !bg-slate-50 !text-slate-900 !rounded-md !h-10 focus:!border-red-500 focus:!ring-1 focus:!ring-red-500",
    dividerLine: "bg-slate-200",
    alert: "border border-red-100 bg-red-50 rounded-md",
    otpCodeFieldInput: "!border-slate-300 !rounded-md",
    main: "gap-5",
    formFieldRow: "gap-1",
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) queryClient.clear();
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);
  return null;
}

const FEATURES = [
  "Project pipeline & tracking",
  "Automated fee proposals",
  "Drainage & SuDS calculators",
  "Client & invoice management",
  "Calendar & reminders",
  "Sketchpad & PDF annotation",
];

function SignInPage() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-[100dvh] flex bg-slate-950">
      {/* Left brand panel */}
      <div className="hidden lg:flex lg:w-[420px] xl:w-[480px] flex-col shrink-0 relative overflow-hidden"
        style={{ background: "linear-gradient(160deg, #0f172a 0%, #1e1e2e 100%)" }}>
        {/* Subtle grid overlay */}
        <div className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }} />
        {/* Red accent bar at top */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-red-700" />

        <div className="relative flex flex-col h-full p-10">
          {/* Logo */}
          <img
            src={`${basePath}/logo-onn-point.png`}
            alt="Onn Point Civil Engineering"
            className="h-12 w-auto brightness-0 invert"
          />

          {/* Centre content */}
          <div className="mt-auto mb-auto pt-16">
            <div className="inline-flex items-center gap-2 mb-6 px-3 py-1 rounded-full border border-red-800/60 bg-red-950/40">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
              <span className="text-red-400 text-xs font-medium tracking-wide uppercase">Staff Portal</span>
            </div>
            <h2 className="text-white text-[2rem] font-bold leading-tight">
              Project Management<br />
              <span className="text-slate-400 font-normal">for Civil Engineering</span>
            </h2>
            <div className="mt-8 space-y-3">
              {FEATURES.map(f => (
                <div key={f} className="flex items-center gap-3">
                  <div className="w-4 h-4 rounded border border-red-700/50 bg-red-950/60 flex items-center justify-center shrink-0">
                    <div className="w-1.5 h-1.5 rounded-sm bg-red-500" />
                  </div>
                  <span className="text-slate-400 text-sm">{f}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-slate-600 text-xs mt-auto">
            © {new Date().getFullYear()} Onn Point Civil Engineering Design Consultancy Ltd
          </p>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-50">
        <div className="w-full max-w-[360px]">

          {/* Mobile-only logo */}
          <div className="lg:hidden mb-8 text-center">
            <img
              src={`${basePath}/logo-onn-point.png`}
              alt="Onn Point Civil Engineering"
              className="h-10 w-auto mx-auto"
            />
          </div>

          {/* Heading */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Welcome back</h1>
            <p className="text-slate-500 text-sm mt-1.5">Sign in to access OnnPoint Hub</p>
          </div>

          {/* Dev mode bypass */}
          {import.meta.env.DEV && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-800 uppercase tracking-wide">
                  Dev mode
                </span>
                <p className="text-xs text-amber-700">Login not required in development</p>
              </div>
              <button
                onClick={() => setLocation("/dashboard")}
                className="w-full text-sm font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-md px-3 py-2.5 transition-colors text-center"
              >
                Continue without signing in →
              </button>
            </div>
          )}

          {/* Clerk sign-in widget */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-6 py-6">
            {clerkPubKey ? (
              <SignIn
                routing="path"
                path={`${basePath}/sign-in`}
                signUpUrl={undefined}
                forceRedirectUrl={`${basePath}/dashboard`}
              />
            ) : (
              <div className="text-center py-4 text-sm text-slate-500">
                Clerk not configured — use dev bypass above.
              </div>
            )}
          </div>

          {/* Members-only notice */}
          <div className="mt-5 flex items-start gap-2.5">
            <svg className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
            <p className="text-xs text-slate-400 leading-relaxed">
              This is a private staff portal. Access is restricted to authorised team members only. Contact your administrator to request access.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function HomeRedirectDev() {
  const [, setLocation] = useLocation();
  useEffect(() => { setLocation("/dashboard"); }, []);
  return <div className="min-h-[100dvh] bg-slate-50" />;
}

function HomeRedirect() {
  const [, setLocation] = useLocation();

  if (import.meta.env.DEV) return <HomeRedirectDev />;

  return (
    <>
      <Show when="signed-in">
        {(() => {
          setTimeout(() => setLocation("/dashboard"), 0);
          return <div className="min-h-[100dvh] flex items-center justify-center bg-slate-50" />;
        })()}
      </Show>
      <Show when="signed-out">
        {(() => {
          setTimeout(() => setLocation("/sign-in"), 0);
          return <div className="min-h-[100dvh] flex items-center justify-center bg-slate-50" />;
        })()}
      </Show>
    </>
  );
}

const ALL_ROUTES = (
  <Switch>
    <Route path="/" component={HomeRedirect} />
    <Route path="/sign-in/*?" component={SignInPage} />
    <Route path="/dashboard" component={DashboardPage} />
    <Route path="/enquiries" component={EnquiriesPage} />
    <Route path="/quotes" component={QuotesPage} />
    <Route path="/live-projects" component={LiveProjectsPage} />
    <Route path="/clients" component={ClientsPage} />
    <Route path="/appointments" component={AppointmentsPage} />
    <Route path="/invoices" component={InvoicesPage} />
    <Route path="/team" component={TeamPage} />
    <Route path="/settings" component={SettingsPage} />
    <Route path="/planning-data" component={PlanningDataPage} />
    <Route path="/calculations" component={CalculationsPage} />
    <Route path="/reminders" component={RemindersPage} />
    <Route path="/sketchpad" component={SketchpadPage} />
    <Route path="/recycle-bin" component={RecycleBinPage} />
    <Route component={NotFoundPage} />
  </Switch>
);

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey!}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      localization={{
        signIn: {
          start: {
            title: "Staff Sign In",
            subtitle: "Authorised staff only",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <ErrorBoundary>
          {ALL_ROUTES}
        </ErrorBoundary>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <Switch>
        <Route path="/sign/:token" component={SignQuotePage} />
        <Route path="/enquiry-form" component={EnquiryFormPage} />
        <Route component={ClerkProviderWithRoutes} />
      </Switch>
    </WouterRouter>
  );
}
export default App;
