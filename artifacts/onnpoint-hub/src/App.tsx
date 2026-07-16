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

if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY');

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
    colorInput: "#f8fafc",
    colorInputForeground: "#0f172a",
    colorNeutral: "#e2e8f0",
    fontFamily: "Inter, sans-serif",
    borderRadius: "0.5rem",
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
    formFieldLabel: "text-slate-700 font-medium text-sm",
    footerActionLink: "!hidden",
    footerActionText: "!hidden",
    dividerRow: "!hidden",
    dividerText: "!hidden",
    identityPreviewEditButton: "text-red-700",
    formFieldSuccessText: "text-green-600",
    alertText: "text-slate-700",
    formButtonPrimary: "bg-red-700 hover:bg-red-800 text-white font-medium",
    formFieldInput: "border-slate-200 bg-slate-50 text-slate-900 focus:border-red-500 focus:ring-red-500",
    dividerLine: "bg-slate-200",
    alert: "border border-amber-200 bg-amber-50",
    otpCodeFieldInput: "border-slate-200",
    main: "gap-4",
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

function SignInPage() {
  return (
    <div className="min-h-[100dvh] bg-slate-900 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        {/* Branding header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-red-700 mb-4 shadow-lg">
            <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-white" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">OnnPoint Hub</h1>
          <p className="text-slate-400 text-sm mt-1">Staff portal — authorised access only</p>
        </div>

        {/* Sign-in card */}
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-8 pt-8 pb-2">
            <h2 className="text-lg font-semibold text-slate-900">Sign in to your account</h2>
            <p className="text-sm text-slate-500 mt-0.5">Enter your email and password to continue</p>
          </div>
          <div className="px-8 pb-8 pt-4">
            <SignIn
              routing="path"
              path={`${basePath}/sign-in`}
              signUpUrl={undefined}
              forceRedirectUrl={`${basePath}/dashboard`}
            />
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          Contact your administrator if you need access.
        </p>
      </div>
    </div>
  );
}

function HomeRedirect() {
  const [, setLocation] = useLocation();
  return (
    <>
      <Show when="signed-in">
        {(() => {
          setTimeout(() => setLocation("/dashboard"), 0);
          return <div className="min-h-[100dvh] flex items-center justify-center bg-slate-900" />;
        })()}
      </Show>
      <Show when="signed-out">
        {(() => {
          setTimeout(() => setLocation("/sign-in"), 0);
          return <div className="min-h-[100dvh] flex items-center justify-center bg-slate-900" />;
        })()}
      </Show>
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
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
            <Route component={NotFoundPage} />
          </Switch>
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
