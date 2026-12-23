import { hostQuery, authDestination } from "../lib/authDestination";
import { useAuthDisplay } from "../context/authDisplay";
import OAuthButtons from "./OAuthButtons";
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import API_BASES from "../api/apiConfig";
import { csrfHeaders, setCsrfToken } from "../api/csrf";
import { notifyAuthDisplayChanged } from "../context/authDisplay";
import { Button, Input, Label, Alert } from "./ui/components";
import "../styles/auth.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [mail, setMail] = useState(false);
  useEffect(() => { fetch("/api/auth/mail-status").then(r => r.json()).then(data => setMail(data.enabled === true)).catch(() => {}); }, []);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const intent = hostQuery(location.search);
  const { status, user } = useAuthDisplay();

  useEffect(() => {
    if (status === "authenticated" && !loading) {
      navigate(authDestination(user.role === "host" ? "/host" : "/prompt", intent), { replace: true });
    }
  }, [navigate, status, user, intent, loading]);

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const hasErrors = !validEmail(email) || password.length < 8;

  const handleLogin = async (event) => {
    event?.preventDefault();
    setErrorMsg("");
    if (!email || !password) {
      setErrorMsg("Please fill in all fields.");
      return;
    } else if (!validEmail(email)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await csrfHeaders()) },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok) {
        localStorage.setItem("loggedIn", "true");
        setCsrfToken(data.csrfToken || null);
        if (data.token) localStorage.setItem("token", data.token);
        else localStorage.removeItem("token");
        localStorage.setItem(
          "userType",
          data.role || (data.redirect === "/host" ? "host" : "participant"),
        );
        if (email) localStorage.setItem("email", email);
        if (data?.user?.username || data?.user?.name) {
          localStorage.setItem("username", data.user.username || data.user.name);
        }
        notifyAuthDisplayChanged();
        navigate(authDestination(data.redirect, intent), { replace: true });
      } else {
        setErrorMsg(data.message || "Login failed. Please try again.");
      }
    } catch {
      setErrorMsg("Server error. Please try again later.");
    }
    setLoading(false);
  };

  return (
    <form className="auth-form" onSubmit={handleLogin} noValidate>
      <h1>{intent ? "Sign in to host" : "Sign in"}</h1>
      {intent && <p className="auth-subtitle">Use an account with host access. New accounts start as participants.</p>}
      {errorMsg && <Alert tone="error">{errorMsg}</Alert>}

      <div className="auth-field-row">
        <Label htmlFor="auth-email">Email address</Label>
        <Input
          id="auth-email"
          type="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          aria-invalid={email && !validEmail(email)}
          aria-describedby="auth-email-hint"
          disabled={loading}
        />
        {email && !validEmail(email) && (
          <span id="auth-email-hint" className="auth-hint">Enter a valid email address.</span>
        )}
      </div>

      <div className="auth-field-row">
        <div className="auth-password-wrapper">
          <Label htmlFor="auth-password">Password</Label>
          <button
            type="button"
            className="auth-toggle-visibility"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            disabled={loading}
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <Input
          id="auth-password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          aria-describedby="auth-password-hint"
          disabled={loading}
        />
        <span id="auth-password-hint" className="auth-hint">At least 8 characters.</span>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={loading}
        disabled={hasErrors || loading}
      >
        {loading ? "Signing in…" : "Sign in"}
      </Button>


      {mail && <a href="/account-access">Verify email or reset password</a>}
      <OAuthButtons disabled={loading} onError={setErrorMsg} />

      <p className="auth-footer">
        Need an account?{" "}
        <a href={"/signup" + intent} onClick={(e) => { e.preventDefault(); navigate("/signup" + intent); }}>
          Sign up
        </a>
      </p>
    </form>
  );
}
