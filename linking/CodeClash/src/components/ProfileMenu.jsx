import { useRef, useEffect, createElement } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  ChartSpline,
  Trophy,
  Code2,
  Folder,
  Bookmark,
  Award,
  ShieldCheck,
  Monitor,
  LayoutDashboard,
  Swords,
  UserRound,
  LifeBuoy,
  LogOut,
  Link2,
} from "lucide-react";
import { useAuthDisplay } from "../context/authDisplay";
import { useFeatureConfig } from "../featureConfig";
import { Avatar, ThemePicker } from "./ui/components";
import "../styles/member.css";

export default function ProfileMenu() {
  const { status, user, logout } = useAuthDisplay();
  const { githubEnabled, httpSessionAuthEnabled } = useFeatureConfig();
  const ref = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.open = false;
    const outside = (e) => {
      if (!el.contains(e.target)) el.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [location, status]);
  if (status !== "authenticated")
    return (
      <Link className="cc-topbar-login" to="/login">
        Log in
      </Link>
    );
  const name = user.username || user.profile?.fullName || user.email || "Account";
  const host = user.role === "host";
  const avatar = user.profile?.avatar ? (
    <img
      alt=""
      className="ds-avatar"
      style={{ objectFit: "cover" }}
      src={user.profile.avatar}
      referrerPolicy="no-referrer"
    />
  ) : (
    <Avatar name={name} />
  );
  const cards = host
    ? [
        ["My contests", "/host", LayoutDashboard],
        ["Grading", "/leaderboard/host", Trophy],
        ["Monitor", "/monitor", Monitor],
        ["Challenges", "/prompt", Code2],
        ["Battle Arena", "/arena", Swords],
        ...(user.isSuperAdmin ? [["Admin", "/admin", ShieldCheck]] : []),
      ]
    : [
        ["Progress", "/performance", ChartSpline],
        ["Leaderboard", "/leaderboard", Trophy],
        ["Challenges", "/prompt", Code2],
        ["Submissions", "/performance#history", Folder],
        ["Saved", "/prompt?saved=1", Bookmark],
        ["Badges", "/performance#badges", Award],
      ];
  return (
    <details
      className="cc-person"
      ref={ref}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) ref.current.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          ref.current.open = false;
          ref.current.querySelector("summary").focus();
        }
      }}
    >
      <summary aria-label={name + " profile menu"}>{avatar}</summary>
      <div className="cc-pop">
        <Link to="/profile">
          {avatar}
          <div>
            <strong>{name}</strong>
            <small>{user.isSuperAdmin ? "Super admin" : host ? "Host" : "Participant"}</small>
          </div>
        </Link>
        <div className="cc-tiles">
          {cards.map(([label, to, icon]) => (
            <Link key={to} to={to}>
              {createElement(icon, { size: 22 })}
              {label}
            </Link>
          ))}
        </div>
        {!host && (
          <Link to="/arena">
            <Swords />
            Battle Arena
          </Link>
        )}
        <Link to="/profile">
          <UserRound />
          My profile
        </Link>
        {httpSessionAuthEnabled && (
          <Link to="/profile#sessions">
            <ShieldCheck />
            Security &amp; sessions
          </Link>
        )}
        {githubEnabled && (
          <Link to="/profile#github">
            <Link2 />
            Connected accounts
          </Link>
        )}
        <Link to="/contact">
          <LifeBuoy />
          Help &amp; feedback
        </Link>
        <ThemePicker />
        <button
          onClick={async () => {
            if (await logout()) navigate("/", { replace: true });
          }}
        >
          <LogOut />
          Log out
        </button>
      </div>
    </details>
  );
}
