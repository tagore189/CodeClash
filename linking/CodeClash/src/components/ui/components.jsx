import { useId, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";

function trapDialogTab(event, dialog) {
  if (event.key !== "Tab") return;
  const focusable = [...dialog.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
  if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

export function Button({ variant = "primary", size = "md", loading = false, children, className = "", disabled, ...props }) {
  return <button type="button" className={`ds-button ${className}`.trim()} data-variant={variant} data-size={size} disabled={disabled || loading} {...props}>
    {loading && <Spinner decorative />}{children}
  </button>;
}

export function IconButton({ label, children, size = "md", ...props }) {
  return <button type="button" className="ds-icon-button" data-size={size} aria-label={label} title={label} {...props}>{children}</button>;
}

export function Label({ children, ...props }) { return <label {...props}>{children}</label>; }
export function Input(props) { return <input className="ds-control" {...props} />; }
export function Textarea(props) { return <textarea className="ds-control" rows={3} {...props} />; }
export function Select({ children, ...props }) { return <select className="ds-control" {...props}>{children}</select>; }
export function Checkbox({ label, ...props }) { return <label className="ds-row"><input className="ds-checkbox" type="checkbox" {...props} />{label}</label>; }

export function Card({ title, children, className = "", ...props }) {
  return <section className={`ds-card ${className}`.trim()} {...props}>{title && <h3>{title}</h3>}{children}</section>;
}
export function Badge({ children, className = "", ...props }) { return <span className={`ds-badge ${className}`.trim()} {...props}>{children}</span>; }
export function Avatar({ name = "User", className = "", ...props }) { return <span className={`ds-avatar ${className}`.trim()} role="img" aria-label={`${name} avatar`} {...props}>{name.trim().slice(0, 1).toUpperCase()}</span>; }
export function Separator(props) { return <hr className="ds-separator" {...props} />; }
export function Tooltip({ label, children }) { return <span className="ds-tooltip" data-tooltip={label} tabIndex="0">{children}<span className="sr-only">{label}</span></span>; }
export function Alert({ tone = "info", children, ...props }) { return <div className="ds-alert" data-tone={tone} role={tone === "error" ? "alert" : "status"} {...props}>{children}</div>; }
export function Spinner({ label = "Loading", decorative = false }) { return <LoaderCircle className="ds-spinner" aria-hidden={decorative || undefined} aria-label={decorative ? undefined : label} role={decorative ? undefined : "status"} />; }
export function Skeleton({ width = "100%", label = "Loading content" }) { return <div className="ds-skeleton" style={{ width }} role="status" aria-label={label} />; }
export function EmptyState({ title = "Nothing here yet", children }) { return <section className="ds-empty"><h3>{title}</h3>{children}</section>; }
export function ErrorState({ title = "Something went wrong", children }) { return <section className="ds-error" role="alert"><h3>{title}</h3>{children}</section>; }

export function Dialog({ open, title, onClose, children }) {
  const titleId = useId();
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector("button:not(:disabled)")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog className="ds-dialog" ref={ref} aria-labelledby={titleId} onKeyDown={(event) => trapDialogTab(event, ref.current)} onClose={onClose}>
    <div className="ds-stack"><h2 id={titleId}>{title}</h2>{children}<Button variant="secondary" onClick={onClose}>Close</Button></div>
  </dialog>;
}

export function Drawer({ open, title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector("button:not(:disabled)")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog className="ds-dialog ds-drawer" ref={ref} aria-labelledby="ds-drawer-title" onKeyDown={(event) => trapDialogTab(event, ref.current)} onClose={onClose}>
    <div className="ds-stack"><div className="ds-row"><h2 id="ds-drawer-title">{title}</h2><Button variant="ghost" onClick={onClose}>Close</Button></div>{children}</div>
  </dialog>;
}

export function DropdownMenu({ label = "Actions", items = [] }) {
  const ref = useRef(null);
  return <details className="ds-menu" ref={ref} onKeyDown={(event) => {
    if (event.key === "Escape") { ref.current.open = false; ref.current.querySelector("summary")?.focus(); return; }
    const actions = [...ref.current.querySelectorAll("[role=menuitem]")];
    const current = actions.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const offset = event.key === "ArrowDown" ? 1 : -1;
      actions[(current + offset + actions.length) % actions.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      (event.key === "Home" ? actions[0] : actions.at(-1))?.focus();
    }
  }}>
    <summary className="ds-button" aria-label={label}>{label}<ChevronDown size={16} aria-hidden="true" /></summary>
    <div className="ds-menu-items" role="menu">{items.map((item) => <Button key={item.label} variant="ghost" role="menuitem" onClick={() => { item.onSelect?.(); ref.current.open = false; }}>{item.label}</Button>)}</div>
  </details>;
}

export function ThemePicker() {
  const id = useId();
  const [preference, setPreference] = useState(() => document.documentElement.dataset.themePreference || "dark");
  useEffect(() => {
    const sync = event => setPreference(event.detail);
    window.addEventListener("codeclash-theme", sync);
    return () => window.removeEventListener("codeclash-theme", sync);
  }, []);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    if (!media) return undefined;
    const update = (event) => {
      if (document.documentElement.dataset.themePreference === "system") {
        document.documentElement.dataset.theme = event.matches ? "light" : "dark";
      }
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  function changeTheme(value) {
    setPreference(value);
    window.dispatchEvent(new CustomEvent("codeclash-theme", { detail: value }));
    document.documentElement.dataset.themePreference = value;
    try { localStorage.setItem("codeclash-theme", value); } catch { /* Theme remains active for this page. */ }
    const light = window.matchMedia?.("(prefers-color-scheme: light)").matches;
    document.documentElement.dataset.theme = value === "system" ? (light ? "light" : "dark") : value;
  }
  return <div className="ds-field"><Label htmlFor={id}>Theme</Label><Select id={id} value={preference} onChange={(event) => changeTheme(event.target.value)}>
    <option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option>
  </Select></div>;
}

export function CheckIcon() { return <Check aria-hidden="true" size={16} />; }
