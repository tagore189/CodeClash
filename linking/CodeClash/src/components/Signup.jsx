import { hostQuery } from "../lib/authDestination";
import OAuthButtons from "./OAuthButtons";
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import API_BASES from "../api/apiConfig";
import { csrfHeaders } from "../api/csrf";
import { Button, Input, Label, Alert } from "./ui/components";
import "../styles/auth.css";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const navigate = useNavigate();
  const loginPath = "/login" + hostQuery(useLocation().search);

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const checkPasswordStrength = (pwd) => {
    if (pwd.length < 6) return "Weak";
    if (pwd.match(/[A-Z]/) && pwd.match(/[0-9]/) && pwd.length >= 8) return "Strong";
    return "Medium";
  };

  const strengthLabel = (strength) => {
    if (strength === "Weak") return "Weak — use a mix of cases and numbers.";
    if (strength === "Medium") return "Medium — add uppercase letters and numbers.";
    return "Strong — good password strength.";
  };

  const handleSignup = async (event) => {
    event.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!email || !password) {
      setErrorMsg("Please fill in all fields.");
      return;
    }

    if (!validEmail(email)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setErrorMsg("Password should be at least 8 characters long.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await csrfHeaders()) },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok) {
        setSuccessMsg(data.verificationRequired ? "Check your inbox to verify your email and set your password. If needed, request a fresh link from Login." : "Signup request received. Log in with your email and password to continue.");
        setEmail("");
        setPassword("");
        setPasswordStrength("");
      } else {
        setErrorMsg(data.message || "Signup failed. Please try again.");
      }
    } catch {
      setErrorMsg("Server error. Please try again later.");
    }
    setLoading(false);
  };

  const hasErrors = !validEmail(email) || password.length < 8;

  if (successMsg) return (
    <section className="auth-form">
      <h1>Continue to login</h1>
      <p role="status">{successMsg}</p>
      <Button type="button" onClick={() => navigate(loginPath)}>Log in</Button>
      <Button type="button" variant="secondary" onClick={() => setSuccessMsg("")}>Use a different email</Button>
    </section>
  );

  return (
    <form className="auth-form" onSubmit={handleSignup} noValidate>
      <h1>Create an account</h1>
      {errorMsg && <Alert tone="error">{errorMsg}</Alert>}

      <p className="auth-subtitle">Create a participant account. Host access is provisioned by an administrator.</p>

      <div className="auth-field-row">
        <Label htmlFor="signup-email">Email address</Label>
        <Input
          id="signup-email"
          type="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          aria-invalid={email && !validEmail(email)}
          disabled={loading}
        />
        {email && !validEmail(email) && (
          <span id="signup-email-hint" className="auth-hint">Enter a valid email address.</span>
        )}
      </div>

      <div className="auth-field-row">
        <div className="auth-password-wrapper">
          <Label htmlFor="signup-password">Password</Label>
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
          id="signup-password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordStrength(checkPasswordStrength(e.target.value));
          }}
          required
          minLength={8}
          disabled={loading}
        />
      </div>

      {password && (
        <div className="auth-strength">
          <span className="auth-strength-label">Password strength:</span>
          <span
            className={`auth-strength-value ${passwordStrength.toLowerCase()}`}
          >
            {passwordStrength} — {strengthLabel(passwordStrength)}
          </span>
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={loading}
        disabled={hasErrors || loading}
      >
        {loading ? "Creating account…" : "Sign up for free"}
      </Button>

      <p className="auth-terms">
        By signing up, you agree to the{" "}
        <a href="/terms">Terms & Conditions</a>.
      </p>

      <OAuthButtons disabled={loading} onError={setErrorMsg} />

      <p className="auth-footer">
        Already have an account?{" "}
        <a href={loginPath} onClick={(event) => { event.preventDefault(); navigate(loginPath); }}>
          Log in
        </a>
      </p>
    </form>
  );
}
