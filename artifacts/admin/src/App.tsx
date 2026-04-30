import { useState } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PuterLogin } from "./components/PuterLogin";
import { Sidebar, MobileTopBar } from "./components/Sidebar";
import { DashboardPage } from "./pages/DashboardPage";
import { AuthProvider, useAuth } from "./lib/authContext";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: false },
  },
});

function ShellRoutes() {
  return (
    <Switch>
      <Route path="/" component={DashboardPage} />
      <Route>
        <div className="mx-auto max-w-3xl px-6 py-12 text-center text-zinc-400">
          <h1 className="text-2xl font-semibold text-zinc-100">Not found</h1>
          <p className="mt-2 text-sm">That page does not exist.</p>
        </div>
      </Route>
    </Switch>
  );
}

function AppShell() {
  const { isSignedIn, ready, signOut } = useAuth();

  if (!ready) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-zinc-950">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  if (!isSignedIn) {
    return null;
  }

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      <Sidebar onSignOut={signOut} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar onSignOut={signOut} />
        <main className="flex-1">
          <ShellRoutes />
        </main>
      </div>
    </div>
  );
}

function App() {
  const [checkVersion, setCheckVersion] = useState(0);
  const [showLogin, setShowLogin] = useState(true);

  function handleSignedIn() {
    setCheckVersion((v) => v + 1);
    setShowLogin(false);
  }

  function handleSignedOut() {
    setShowLogin(true);
  }

  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <AuthProvider triggerCheck={checkVersion} onSignedOut={handleSignedOut}>
          <AuthGate showLogin={showLogin} onSignedIn={handleSignedIn} />
        </AuthProvider>
      </WouterRouter>
    </QueryClientProvider>
  );
}

function AuthGate({
  showLogin,
  onSignedIn,
}: {
  showLogin: boolean;
  onSignedIn: () => void;
}) {
  const { isSignedIn, ready } = useAuth();

  if (!ready) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-zinc-950">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  if (isSignedIn) {
    return <AppShell />;
  }

  if (showLogin) {
    return <PuterLogin onSignedIn={onSignedIn} />;
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-zinc-950">
      <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
    </div>
  );
}

export default App;
