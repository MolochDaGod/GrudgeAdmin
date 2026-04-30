import { Link, useLocation } from "wouter";
import { useAuth } from "../lib/authContext";

type NavItem = { href: string; label: string };
type NavSection = { id: string; title: string; items: NavItem[] };

const SECTIONS: NavSection[] = [
  {
    id: "admin",
    title: "Menu",
    items: [{ href: "/", label: "Dashboard" }],
  },
];

function isActive(location: string, href: string): boolean {
  if (href === "/") return location === "/" || location === "";
  return location === href || location.startsWith(`${href}/`);
}

interface SidebarProps {
  onSignOut: () => void;
}

export function Sidebar({ onSignOut }: SidebarProps) {
  const [location] = useLocation();
  const { user, isAdmin } = useAuth();

  return (
    <aside className="hidden w-60 shrink-0 border-r border-zinc-800 bg-zinc-950 lg:flex lg:flex-col">
      <div className="border-b border-zinc-800 px-5 py-4">
        <span className="text-lg font-semibold tracking-tight text-zinc-100">
          Grudge Studio
        </span>
        <p className="mt-0.5 text-xs uppercase tracking-widest text-emerald-500">
          Admin Console
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {SECTIONS.map((section) => (
          <div key={section.id} className="mb-6">
            <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              {section.title}
            </div>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActive(location, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`block rounded-md px-3 py-1.5 text-sm transition ${
                        active
                          ? "bg-zinc-800 text-zinc-50"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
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

      <div className="border-t border-zinc-800 px-5 py-4 space-y-3">
        {user && (
          <div className="flex items-center gap-2.5">
            <div
              className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0 ${
                isAdmin ? "bg-emerald-700" : "bg-zinc-700"
              }`}
            >
              {user.username?.[0]?.toUpperCase() ?? "?"}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-200 truncate">
                {user.username}
              </div>
              <div className="text-[10px] text-zinc-500">
                {isAdmin ? "Admin" : "Member"}
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full text-left text-xs text-zinc-500 hover:text-zinc-300 transition"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}

interface MobileTopBarProps {
  onSignOut: () => void;
}

export function MobileTopBar({ onSignOut }: MobileTopBarProps) {
  const [location] = useLocation();
  const { user, isAdmin } = useAuth();
  const flatItems: NavItem[] = SECTIONS.flatMap((s) => s.items);

  return (
    <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/95 px-4 py-2 backdrop-blur lg:hidden">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold tracking-tight text-zinc-100">
          Grudge Studio
        </span>
        {user && (
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              isAdmin
                ? "bg-emerald-950 text-emerald-400"
                : "bg-zinc-800 text-zinc-400"
            }`}
          >
            {isAdmin ? "Admin" : "Member"}
          </span>
        )}
        <nav className="ml-auto flex gap-1 overflow-x-auto items-center">
          {flatItems.map((item) => {
            const active = isActive(location, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-xs transition ${
                  active
                    ? "bg-zinc-800 text-zinc-50"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={onSignOut}
            className="whitespace-nowrap rounded-md px-2 py-1 text-xs text-zinc-500 hover:text-zinc-300 transition"
          >
            Sign out
          </button>
        </nav>
      </div>
    </header>
  );
}
