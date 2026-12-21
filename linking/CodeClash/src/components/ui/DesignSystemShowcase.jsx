import { useState } from "react";
import { Check, CircleHelp, Code2 } from "lucide-react";
import {
  Alert, Avatar, Badge, Button, Card, Checkbox, Dialog, DropdownMenu, Drawer,
  EmptyState, ErrorState, IconButton, Input, Label, Select, Separator, Skeleton,
  Spinner, Textarea, ThemePicker, Tooltip,
} from "./components";

export default function DesignSystemShowcase() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  return <main className="ds-showcase"><div className="ds-container">
    <header className="ds-header"><div className="ds-stack">
      <Badge>Phase 3C.1 · Design foundation</Badge>
      <h1>CodeClash design system</h1>
      <p>Shared accessible foundations, isolated from the legacy application pages.</p>
    </div><ThemePicker /></header>

    <Card title="Typography and tokens" className="ds-stack">
      <h1>Display / 36 px</h1><h2>Section / 24 px</h2><p>Body text uses Geist. <code>const editor = "JetBrains Mono";</code></p>
      <div className="ds-row">{["canvas", "surface", "surface-raised", "border", "primary", "success", "warning", "error", "info"].map((token) => <Badge key={token}>{token}</Badge>)}</div>
      <div className="ds-grid">{["text", "text-muted", "primary", "success", "warning", "error", "info"].map((token) => <div className="ds-row" key={token}><span className={`ds-swatch ds-swatch-${token}`} />{token}</div>)}</div>
    </Card>

    <div className="ds-grid">
      <Card title="Actions" className="ds-stack"><div className="ds-row"><Button>Primary action</Button><Button variant="secondary">Secondary</Button><Button variant="ghost">Ghost</Button><Button size="sm">Small</Button><Button loading>Loading</Button><Button disabled>Disabled</Button></div>
        <div className="ds-row"><IconButton label="Help"><CircleHelp size={18} /></IconButton><Tooltip label="Supplementary help text"><IconButton label="Code details"><Code2 size={18} /></IconButton></Tooltip><DropdownMenu items={[{ label: "Edit" }, { label: "Archive" }]} /></div>
      </Card>
      <Card title="Fields" className="ds-stack"><div className="ds-field"><Label htmlFor="ds-name">Display name</Label><Input id="ds-name" placeholder="Ada Lovelace" /></div><div className="ds-field"><Label htmlFor="ds-description">Description</Label><Textarea id="ds-description" placeholder="A short description" /></div><div className="ds-field"><Label htmlFor="ds-select">Difficulty</Label><Select id="ds-select"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></Select></div><Checkbox label="Keep me updated" /><div className="ds-field"><Label htmlFor="ds-invalid">Invalid field example</Label><Input id="ds-invalid" aria-invalid="true" aria-describedby="ds-error-text" /><span id="ds-error-text">Enter a valid value.</span></div></Card>
    </div>

    <Card title="Data and feedback" className="ds-stack"><div className="ds-row"><Avatar name="Ada Lovelace" /><Badge>Active</Badge><Badge><Check size={14} aria-hidden="true" /> Verified</Badge></div><Separator /><Alert tone="success">Your changes were saved.</Alert><Alert tone="warning">The deadline is approaching.</Alert><Alert tone="error">The request could not be completed.</Alert><div className="ds-row"><Spinner /><Skeleton width="12rem" /></div><div className="ds-grid"><EmptyState title="No submissions yet"><p>Submissions will appear here.</p></EmptyState><ErrorState title="Unable to load submissions"><p>Check your connection and try again.</p></ErrorState></div></Card>

    <Card title="Overlays" className="ds-row"><Button onClick={() => setDialogOpen(true)}>Open dialog</Button><Button variant="secondary" onClick={() => setDrawerOpen(true)}>Open drawer</Button></Card>
    <Dialog open={dialogOpen} title="Review changes" onClose={() => setDialogOpen(false)}><p>Confirm the details before continuing.</p></Dialog>
    <Drawer open={drawerOpen} title="Quick settings" onClose={() => setDrawerOpen(false)}><p>Drawer content stays keyboard accessible.</p></Drawer>
  </div></main>;
}
