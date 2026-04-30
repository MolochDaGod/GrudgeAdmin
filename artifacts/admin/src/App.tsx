import { useEffect, useState } from "react";
import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TokenGate } from "./components/TokenGate";
import { TopNav } from "./components/TopNav";
import { PrefabsPage } from "./pages/PrefabsPage";
import { AssetsPage } from "./pages/AssetsPage";
import { CharactersPage } from "./pages/CharactersPage";
import {
  getAdminToken,
  subscribeAdminToken,
} from "./lib/auth";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: false },
  },
});

function useHasAdminToken(): boolean {
  const [hasToken, setHasToken] = useState<boolean>(() => !!getAdminToken());
  useEffect(() => {
    const update = (): void => setHasToken(!!getAdminToken());
    const offSubscribe = subscribeAdminToken(update);
    const onStorage = (e: StorageEvent): void => {
      if (e.key === "grudge_admin_token") update();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      offSubscribe();
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return hasToken;
}

function ShellRoutes() {
  return (
    <Switch>
      <Route path="/">
        <Redirect to="/prefabs" />
      </Route>
      <Route path="/prefabs" component={PrefabsPage} />
      <Route path="/assets" component={AssetsPage} />
      <Route path="/characters" component={CharactersPage} />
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
  const hasToken = useHasAdminToken();
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        {hasToken ? (
          <div className="min-h-screen bg-zinc-950 text-zinc-100">
            <TopNav />
            <main>
              <ShellRoutes />
            </main>
          </div>
        ) : (
          <TokenGate />
        )}
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;
