import { Link, NavLink } from "react-router";
import { motion } from "motion/react";
import { BRAND } from "../brand";
import { useAuth } from "../auth";
import { Chat, Home, Logo, User, Users } from "./Icons";

const tabs = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/room", label: "Tonight", icon: Users, end: false },
  { to: "/matches", label: "Matches", icon: Chat, end: false },
  { to: "/profile", label: "You", icon: User, end: false },
];

/** Members get app-style navigation: a segmented control on desktop, a floating tab bar on phones. */
function useMemberNav() {
  const { me } = useAuth();
  return !!me && me.status === "APPROVED";
}

/** Frosted top bar. `children` go on the right. */
export function NavBar({ children, wide = true }: { children?: React.ReactNode; wide?: boolean }) {
  const member = useMemberNav();
  return (
    <>
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-2.5 sm:px-8 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
          <Link to="/" className="group flex items-center gap-2.5 pr-2">
            <Logo className="size-9 drop-shadow-[0_4px_14px_color-mix(in_srgb,var(--like)_60%,transparent)] transition-transform duration-300 group-hover:rotate-[-12deg]" />
            <span className="font-display text-[1.6rem] italic leading-none tracking-tight">{BRAND}</span>
          </Link>

          {member && (
            <nav aria-label="Main" className="hidden items-center gap-1 rounded-full border border-line bg-[color-mix(in_srgb,var(--text)_4%,transparent)] p-1 md:flex">
              {tabs.map(({ to, label, end }) => (
                <NavLink key={to} to={to} end={end} className="relative rounded-full px-4 py-1.5 text-sm font-medium">
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="nav-pill" className="bg-grad absolute inset-0 rounded-full shadow-[var(--shadow-accent)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                      <span className={`relative transition-colors ${isActive ? "text-accent-ink" : "text-muted hover:text-ink"}`}>{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="flex items-center justify-end gap-2 text-sm">{children}</div>
        </div>
      </header>
      {member && <BottomTabs />}
    </>
  );
}

/** A floating glass pill at the bottom of the screen, with a lit pill sliding under the active tab. */
function BottomTabs() {
  return (
    <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 md:hidden">
      <ul className="glass mx-auto grid max-w-sm grid-cols-4 rounded-full p-1.5 shadow-[var(--shadow-lift)]">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink to={to} end={end} className="relative flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium">
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="tab-pill" className="bg-grad absolute inset-0 rounded-full shadow-[var(--shadow-accent)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <Icon className={`relative size-[22px] transition-colors ${isActive ? "text-accent-ink" : "text-muted"}`} />
                  <span className={`relative transition-colors ${isActive ? "text-accent-ink" : "text-muted"}`}>{label}</span>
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
