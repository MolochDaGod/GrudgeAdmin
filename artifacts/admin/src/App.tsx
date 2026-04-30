import { useState } from "react";
import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PuterLogin } from "./components/PuterLogin";
import { Sidebar, MobileTopBar } from "./components/Sidebar";
import { DashboardPage } from "./pages/DashboardPage";
import { PrefabsPage } from "./pages/PrefabsPage";
import { AssetsPage } from "./pages/AssetsPage";
import { CharactersPage } from "./pages/CharactersPage";
import { APIConnectionsPage } from "./pages/APIConnectionsPage";
import { AIWorkerPage } from "./pages/AIWorkerPage";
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
      <Route path="/api-connections" component={APIConnectionsPage} />
      <Route path="/ai-worker" component={AIWorkerPage} />
      <Route path="/grudge/prefabs" component={PrefabsPage} />
      <Route path="/grudge/assets" component={AssetsPage} />
      <Route path="/grudge/characters" component={CharactersPage} />
      <Route path="/prefabs"><Redirect to="/grudge/prefabs" /></Route>
      <Route path="/assets"><Redirect to="/grudge/assets" /></Route>
      <Route path="/characters"><Redirect to="/grudge/characters" /></Route>
      <Route>
        <div className="mx-auto max-w-3xl px-6 py-12 text-center text-gs-dim">
          <h1 className="text-2xl font-heading text-gs-parch">Not found</h1>
          <p className="mt-2 text-sm">That admin page does not exist.</p>
        </div>
      </Route>
    </Switch>
  );
}

function AppShell({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="flex h-screen overflow-hidden bg-gs-bg text-gs-text">
      <Sidebar onSignOut={onSignOut} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar onSignOut={onSignOut} />
        <main className="min-h-0 flex-1 overflow-hidden">
          <ShellRoutes />
        </main>
      </div>
    </div>
  );
}

function AuthGate({ showLogin, onSignedIn, onSignedOut }: {
  showLogin: boolean;
  onSignedIn: () => void;
  onSignedOut: () => void;
}) {
  const { isSignedIn, ready, signOut } = useAuth();

  async function handleSignOut() {
    await signOut();
    onSignedOut();
  }

  if (!ready) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-gs-bg">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-gs-gold border-t-transparent" />
      </div>
    );
  }

  if (isSignedIn) return <AppShell onSignOut={handleSignOut} />;

  if (showLogin) return <PuterLogin onSignedIn={onSignedIn} />;

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gs-bg">
      <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-gs-gold border-t-transparent" />
    </div>
  );
}

function App() {
  const [checkVersion, setCheckVersion] = useState(0);
  const [showLogin, setShowLogin] = useState(true);

  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <AuthProvider triggerCheck={checkVersion} onSignedOut={() => setShowLogin(true)}>
          <AuthGate
            showLogin={showLogin}
            onSignedIn={() => { setCheckVersion((v) => v + 1); setShowLogin(false); }}
            onSignedOut={() => setShowLogin(true)}
          />
        </AuthProvider>
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;
