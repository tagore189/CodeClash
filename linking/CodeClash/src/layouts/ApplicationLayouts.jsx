import { hostQuery } from "../lib/authDestination";
import { Component, Suspense, useState } from "react";
import { Activity, Code2, LayoutDashboard, Menu, Trophy, UserRound } from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Footer from "../Shared/Footer";
import { useFeatureConfig } from "../featureConfig";
import { useAuthDisplay } from "../context/authDisplay";
import { Avatar, Button, Drawer, DropdownMenu, Spinner, ThemePicker } from "../components/ui/components";
import { getDashboardNavigation } from "./dashboardNavigation";
import "./application-layouts.css";

const icons = { layout: LayoutDashboard, code: Code2, activity: Activity, trophy: Trophy, user: UserRound };

export function RouteLoading() {
  return <div className="cc-route-status" role="status" aria-live="polite"><Spinner label="Loading page" /><span>Loading page</span></div>;
}

export function RouteFailure({ onRetry }) {
  return <section className="cc-route-failure" role="alert"><h1>Page unavailable</h1><p>Something went wrong while opening this page.</p>{onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}</section>;
}

class RouteErrorBoundary extends Component {
  state = { failed: false, revision: 0 };

  static getDerivedStateFromError() { return { failed: true }; }

  handleRetry = () => this.setState((state) => ({ failed: false, revision: state.revision + 1 }));

  render() {
    if (this.state.failed) return <RouteFailure onRetry={this.handleRetry} />;
    return <div key={this.state.revision} className="cc-route-boundary">{this.props.children}</div>;
  }
}

function RouteContent() {
  return <RouteErrorBoundary><Suspense fallback={<RouteLoading />}><Outlet /></Suspense></RouteErrorBoundary>;
}

function PublicNavigation({ onNavigate }) {
  const featureConfig = useFeatureConfig();
  const { status, user } = useAuthDisplay();
  const links = [
    ["Challenges", "/prompt"],
    ["Leaderboard", "/leaderboard"],
    ["About", "/about"],
    ["Contact", "/contact"],
    ...(featureConfig.resolved && featureConfig.productArenaEnabled ? [["Product Arena", "/product-arena"]] : []),
  ];
  return <>
    {links.map(([label, to]) => <NavLink key={to} to={to} onClick={onNavigate} className={({ isActive }) => isActive ? "cc-nav-link is-active" : "cc-nav-link"}>{label}</NavLink>)}
    {status === "authenticated" && user?.role === "host" && <NavLink to="/host" onClick={onNavigate} className={({ isActive }) => isActive ? "cc-nav-link is-active" : "cc-nav-link"}>Host dashboard</NavLink>}
  </>;
}

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { status, user } = useAuthDisplay();
  const name = user?.username || user?.profile?.fullName || user?.email || "Profile";
  return <div className="cc-shell cc-public-shell">
    <header className="cc-public-header">
      <a className="cc-skip-link" href="#cc-main-content">Skip to content</a>
      <Link className="cc-brand" to="/" aria-label="CodeClash home"><img src="/Logochat.png" alt="" /><span>CodeClash</span></Link>
      <nav className="cc-public-nav" aria-label="Main navigation"><PublicNavigation /></nav>
      <div className="cc-public-account">
        {status === "authenticated" ? <Link className="cc-profile-link" to="/profile"><Avatar name={name} /><span>{name}</span></Link> : <><Link className="cc-account-link" to="/login">Log in</Link><Link className="cc-account-primary" to="/signup">Sign up</Link></>}
      </div>
      <Button className="cc-mobile-menu-button" variant="secondary" aria-label="Open site navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={18} aria-hidden="true" /></Button>
    </header>
    <Drawer open={menuOpen} title="Navigation" onClose={() => setMenuOpen(false)}>
      <nav className="cc-mobile-nav" aria-label="Mobile navigation"><PublicNavigation onNavigate={() => setMenuOpen(false)} />
        {status === "authenticated" ? <Link className="cc-nav-link" to="/profile" onClick={() => setMenuOpen(false)}>Profile · {name}</Link> : <><Link className="cc-nav-link" to="/login" onClick={() => setMenuOpen(false)}>Log in</Link><Link className="cc-nav-link" to="/signup" onClick={() => setMenuOpen(false)}>Sign up</Link></>}
      </nav>
    </Drawer>
    <div id="cc-main-content" className="cc-public-content" tabIndex="-1"><RouteContent /></div>
    <Footer />
  </div>;
}

export function AuthLayout() {
  const location = useLocation();
  const isLogin = location.pathname === "/login";
  return <div className="cc-shell cc-auth-shell">
    <header className="cc-auth-header"><a className="cc-skip-link" href="#cc-main-content">Skip to content</a><Link className="cc-brand" to="/" aria-label="CodeClash home"><img src="/Logochat.png" alt="" /><span>CodeClash</span></Link><nav aria-label="Account navigation"><Link to={(isLogin ? "/signup" : "/login") + hostQuery(location.search)}>{isLogin ? "Create account" : "Log in"}</Link></nav></header>
    <div className="cc-auth-content" id="cc-main-content" tabIndex="-1"><RouteContent /></div>
  </div>;
}

function SidebarNavigation({ role, onNavigate }) {
  const links = getDashboardNavigation(role);
  const { user } = useAuthDisplay();
  if (user?.isSuperAdmin) links.unshift({ label: "Administration", to: "/admin", icon: "activity" });
  if (!links.length) return <p className="cc-sidebar-message">Sign in to see your workspace links.</p>;
  return <nav className="cc-sidebar-nav" aria-label="Workspace navigation">
    {links.map((item) => {
      const Icon = icons[item.icon] || Code2;
      return <NavLink key={item.to} to={item.to} end={item.to === "/leaderboard"} onClick={onNavigate} className={({ isActive }) => isActive ? "cc-sidebar-link is-active" : "cc-sidebar-link"}>
        <Icon size={18} aria-hidden="true" /><span>{item.label}</span>
      </NavLink>;
    })}
  </nav>;
}

function ProfileMenu() {
  const { status, user, logout } = useAuthDisplay();
  const navigate = useNavigate();
  const name = user?.username || user?.profile?.fullName || user?.email || "Account";
  if (status !== "authenticated") return <Link className="cc-topbar-login" to="/login">Log in</Link>;
  return <DropdownMenu label={`${name} profile menu`} items={[
    { label: "Profile", onSelect: () => navigate("/profile") },
    { label: "Log out", onSelect: async () => { if (await logout()) navigate("/", { replace: true }); } },
  ]} />;
}

function Breadcrumbs({ pathname }) {
  const title = pathname.startsWith("/compiler/") ? "Competition workspace"
    : pathname.startsWith("/monitor") ? "Live monitoring"
      : pathname === "/host" ? "Host dashboard"
        : pathname.startsWith("/leaderboard") ? "Leaderboard"
          : pathname === "/prompt" ? "Challenges"
            : pathname === "/admin" ? "Administration" : pathname === "/profile" ? "Profile" : "Workspace";
  if (pathname.startsWith("/compiler/") || pathname.startsWith("/monitor")) return <span className="cc-breadcrumbs">{title}</span>;
  return <nav className="cc-breadcrumbs" aria-label="Breadcrumb"><Link to="/">CodeClash</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>;
}

export function DashboardLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { status, user } = useAuthDisplay();
  const location = useLocation();
  return <div className="cc-shell cc-dashboard-shell">
    <a className="cc-skip-link" href="#cc-main-content">Skip to content</a>
    <aside className="cc-sidebar" aria-label="Desktop workspace sidebar">
      <Link className="cc-brand cc-sidebar-brand" to="/" aria-label="CodeClash home"><img src="/Logochat.png" alt="" /><span>CodeClash</span></Link>
      <p className="cc-sidebar-role">{status === "authenticated" ? `${user.role} workspace` : "Workspace"}</p>
      <SidebarNavigation role={status === "authenticated" ? user.role : null} />
    </aside>
    <header className="cc-dashboard-topbar">
      <Button variant="secondary" className="cc-mobile-sidebar-button" aria-label="Open workspace navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}><Menu size={18} aria-hidden="true" /></Button>
      <Breadcrumbs pathname={location.pathname} />
      <div className="cc-topbar-actions"><ThemePicker /><ProfileMenu /></div>
    </header>
    <Drawer open={mobileNavOpen} title="Workspace navigation" onClose={() => setMobileNavOpen(false)}>
      <SidebarNavigation role={status === "authenticated" ? user.role : null} onNavigate={() => setMobileNavOpen(false)} />
    </Drawer>
    <div className="cc-dashboard-content" id="cc-main-content" tabIndex="-1"><RouteContent /></div>
  </div>;
}

export function WorkspaceLayout() {
  const location = useLocation();
  return <div className="cc-shell cc-workspace-shell">
    <a className="cc-skip-link" href="#cc-main-content">Skip to content</a>
    <header className="cc-workspace-topbar"><Link className="cc-brand" to={location.pathname.startsWith("/monitor") ? "/host" : "/prompt"} aria-label="Back to challenges"><img src="/Logochat.png" alt="" /><span>CodeClash</span></Link><Breadcrumbs pathname={location.pathname} /><ProfileMenu /></header>
    <div className="cc-workspace-content" id="cc-main-content" tabIndex="-1"><RouteContent /></div>
  </div>;
}

export function NotFoundPage() {
  return <main className="cc-not-found"><h1>Page not found</h1><p>The address may be incorrect or the page may have moved.</p><Link className="cc-account-primary" to="/">Return to CodeClash</Link></main>;
}

export function ApplicationShellBoundary({ children }) {
  return <RouteErrorBoundary>{children}</RouteErrorBoundary>;
}
