import { useEffect, useState } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PuterLogin } from "./components/PuterLogin";
import { Sidebar, MobileTopBar } from "./components/Sidebar";
import { DashboardPage } from "./pages/DashboardPage";
import { getPuter } from "./lib/puter";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: false },
  },
});

function usePuterAuth() {
  const [signedIn, setSignedIn] = useState<boolean>(false);
  const [ready, setReady] = useState<boolean>(false);

  useEffect(() => {
    function check() {
      try {
        const puter = getPuter();
        setSignedIn(puter.auth.isSignedIn());
      } catch {
        setSignedIn(false);
      } finally {
        setReady(true);
      }
    }
    if (document.readyState === "complete") {
      check();
    } else {
      window.addEventListener("load", check, { once: true });
    }
  }, []);

  function onSignedIn() {
    setSignedIn(true);
  }

  function onSignedOut() {
    setSignedIn(false);
  }

  return { signedIn, ready, onSignedIn, onSignedOut };
}

function ShellRoutes() {
  return (
    <Switch>
      <Route path="/" component={DashboardPage} />
      <Route>
        <div className="mx-auto max-w-3xl px-6 py-12 text-center text-zinc-400">
          <h1 className="text-2xl font-semibold text-zinc-100">Not found</h1>
          <p className="mt-2 text-sm">That admin page does not exist.</p>
        </div>
      </Route>
    </Switch>
  );
}

function App() {
  const { signedIn, ready, onSignedIn, onSignedOut } = usePuterAuth();

  if (!ready) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-zinc-950">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        {signedIn ? (
          <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
            <Sidebar onSignOut={onSignedOut} />
            <div className="flex min-w-0 flex-1 flex-col">
              <MobileTopBar onSignOut={onSignedOut} />
              <main className="flex-1">
                <ShellRoutes />
              </main>
            </div>
          </div>
        ) : (
          <PuterLogin onSignedIn={onSignedIn} />
        )}
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;
