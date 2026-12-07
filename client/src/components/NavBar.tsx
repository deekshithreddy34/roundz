import { Link, NavLink } from "react-router";
import { BRAND } from "../brand";
import { useAuth } from "../auth";
import { Chat, Home, Logo, User, Users } from "./Icons";

const tabs = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/room", label: "Tonight", icon: Users, end: false },
  { to: "/matches", label: "Letters", icon: Chat, end: false },
  { to: "/profile", label: "You", icon: User, end: false },
];

/** Members get app-style navigation: a segmented control on desktop, a tab bar on phones. */
function useMemberNav() {
  const { me } = useAuth();
  return !!me && me.status === "APPROVED";
}

/** Letterhead: a paper masthead with a double rule underneath. `children` go on the right. */
export function NavBar({ children, wide = true }: { children?: React.ReactNode; wide?: boolean }) {
  const member = useMemberNav();
  return (
    <>
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0 border-b-0">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-2.5 sm:px-8 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
          <Link to="/" className="group flex items-center gap-2.5 pr-2">
            <Logo className="size-9 transition-transform duration-300 group-hover:rotate-[-12deg]" />
            <span className="font-display text-[1.6rem] italic leading-none tracking-tight">{BRAND}</span>
          </Link>

          {member && (
            <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
              {tabs.map(({ to, label, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `relative py-1 font-mono text-[0.72rem] uppercase tracking-[0.16em] transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:origin-left after:bg-accent after:transition-transform ${
                      isActive ? "text-ink after:scale-x-100" : "text-muted after:scale-x-0 hover:text-ink"
                    }`
                  }
                >
                  {label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="flex items-center justify-end gap-2 text-sm">{children}</div>
        </div>
        {/* letterhead double rule */}
        <div className="border-t border-line" />
        <div className="mt-[3px] border-t border-line" />
      </header>
      {member && <BottomTabs />}
    </>
  );
}

function BottomTabs() {
  return (
    <nav aria-label="Main" className="glass fixed inset-x-0 bottom-0 z-30 border-x-0 border-b-0 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 md:hidden">
      <ul className="grid grid-cols-4">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition ${isActive ? "text-accent" : "text-muted"}`}
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-8 w-12 place-items-center rounded-[4px] transition ${isActive ? "bg-tint" : ""}`}>
                    <Icon className="size-[22px]" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Pill({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`chip ${className}`}>{children}</span>;
}
