import { Link, useLocation } from "wouter";
import { useAuth } from "../lib/authContext";
import { usePWAInstall } from "../hooks/usePWAInstall";

type NavItem = { href: string; label: string };
type NavSection = { id: string; title: string; items: NavItem[] };

const SECTIONS: NavSection[] = [
  {
    id: "admin",
    title: "Admin",
    items: [
      { href: "/", label: "Dashboard" },
      { href: "/api-connections", label: "API Connections" },
      { href: "/ai-worker", label: "AI Worker" },
    ],
  },
  {
    id: "grudge",
    title: "Grudge Nexus",
    items: [
      { href: "/grudge/prefabs", label: "Prefabs" },
      { href: "/grudge/assets", label: "Assets" },
      { href: "/grudge/characters", label: "Characters" },
    ],
  },
];

function isActive(location: string, href: string): boolean {
  if (href === "/") return location === "/" || location === "";
  return location === href || location.startsWith(`${href}/`);
}

interface SidebarProps { onSignOut: () => void; }

export function Sidebar({ onSignOut }: SidebarProps) {
  const [location] = useLocation();
  const { user, isAdmin } = useAuth();
  const { canInstall, install } = usePWAInstall();

  return (
    <aside className="hidden w-56 shrink-0 border-r border-gs-border bg-gs-panel lg:flex lg:flex-col">
      {/* Brand */}
      <div className="border-b border-gs-border px-4 py-4">
        <div className="flex items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}logo.png`}
            alt="Grudge Studio"
            className="h-10 w-10 rounded-lg shrink-0 object-cover"
            style={{ boxShadow: "0 0 12px rgba(212,175,55,0.3)" }}
          />
          <div>
            <div
              className="text-base font-brand font-black tracking-widest leading-tight"
              style={{ background: "linear-gradient(135deg,#d4af37,#f4d03f)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}
            >
              Grudge Studio
            </div>
            <p className="text-[9px] uppercase tracking-[0.2em] text-gs-gold-dim font-heading">
              Admin Console
            </p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {SECTIONS.map((section) => (
          <div key={section.id} className="mb-5">
            <div className="px-2 pb-2 text-[9px] font-heading font-semibold uppercase tracking-[0.2em] text-gs-silent">
              {section.title}
            </div>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActive(location, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`block rounded px-3 py-1.5 text-xs font-heading tracking-wide transition-all ${
                        active
                          ? "bg-gs-muted text-gs-gold border-l-2 border-gs-gold pl-[10px]"
                          : "text-gs-dim hover:text-gs-parch hover:bg-gs-card"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="border-t border-gs-border px-4 py-3 space-y-2.5">
        {user && (
          <div className="flex items-center gap-2">
            <div
              className="h-7 w-7 rounded flex items-center justify-center text-xs font-heading font-bold shrink-0"
              style={{ background: isAdmin ? "linear-gradient(135deg,#d4af37,#8c7420)" : "#242b38", color: isAdmin ? "#000" : "#888" }}
            >
              {user.username?.[0]?.toUpperCase() ?? "?"}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-gs-parch truncate">{user.username}</div>
              <div className={`text-[9px] uppercase tracking-widest ${isAdmin ? "text-gs-gold" : "text-gs-dim"}`}>
                {isAdmin ? "Admin" : "Member"}
              </div>
            </div>
          </div>
        )}
        {canInstall && (
          <button
            type="button"
            onClick={install}
            className="flex w-full items-center gap-2 rounded border border-gs-gold/30 bg-gs-muted px-3 py-1.5 text-left text-[10px] font-heading uppercase tracking-widest text-gs-gold transition-all hover:border-gs-gold/60 hover:bg-gs-muted/80"
          >
            <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Install app
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full text-left text-[10px] uppercase tracking-widest text-gs-silent hover:text-gs-dim font-heading transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}

interface MobileTopBarProps { onSignOut: () => void; }

export function MobileTopBar({ onSignOut }: MobileTopBarProps) {
  const [location] = useLocation();
  const { user, isAdmin } = useAuth();
  const { canInstall, install } = usePWAInstall();
  const flatItems: NavItem[] = SECTIONS.flatMap((s) => s.items);

  return (
    <header className="sticky top-0 z-10 border-b border-gs-border bg-gs-panel/95 px-4 py-2 backdrop-blur lg:hidden">
      <div className="flex items-center gap-2">
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Grudge Studio" className="h-7 w-7 rounded object-cover shrink-0" />
        <span className="text-sm font-brand font-bold tracking-widest" style={{ background: "linear-gradient(135deg,#d4af37,#f4d03f)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
          Grudge Studio
        </span>
        {user && (
          <span className={`rounded px-1.5 py-0.5 text-[9px] font-heading font-semibold uppercase tracking-wider ${isAdmin ? "bg-gs-muted text-gs-gold" : "bg-gs-card text-gs-dim"}`}>
            {isAdmin ? "Admin" : "Member"}
          </span>
        )}
        <nav className="ml-auto flex gap-1 overflow-x-auto items-center">
          {flatItems.map((item) => {
            const active = isActive(location, item.href);
            return (
              <Link key={item.href} href={item.href}
                className={`whitespace-nowrap rounded px-2 py-1 text-[10px] font-heading uppercase tracking-wide transition ${active ? "bg-gs-muted text-gs-gold" : "text-gs-dim hover:text-gs-parch"}`}>
                {item.label}
              </Link>
            );
          })}
          {canInstall && (
            <button type="button" onClick={install}
              className="flex items-center gap-1 whitespace-nowrap rounded border border-gs-gold/30 bg-gs-muted px-2 py-1 text-[10px] font-heading uppercase tracking-wide text-gs-gold transition hover:border-gs-gold/60">
              <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Install
            </button>
          )}
          <button type="button" onClick={onSignOut}
            className="whitespace-nowrap rounded px-2 py-1 text-[10px] font-heading uppercase tracking-wide text-gs-silent hover:text-gs-dim transition">
            Sign out
          </button>
        </nav>
      </div>
    </header>
  );
}
