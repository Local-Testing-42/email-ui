import { useState } from "react";
import { useSession } from "../auth/session";
import { Button } from "../components/ui";
import type { Role } from "../types";

const DEMO_GROUPS = [
  { key: "team-finance", label: "Finance" },
  { key: "team-ops", label: "Operations" },
  { key: "team-support", label: "Support" },
  { key: "platform-admins", label: "Platform Admins" },
];

export function LoginView() {
  const { login } = useSession();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("user");
  const [groups, setGroups] = useState<string[]>(["team-finance"]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggleGroup(key: string) {
    setGroups((prev) =>
      prev.includes(key) ? prev.filter((g) => g !== key) : [...prev, key]
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), role, groups);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={submit}>
        <div className="brand">
          <span className="brand-mark">CCAIS</span>
          <span className="brand-name">Email Platform</span>
        </div>
        <p className="login-sub">Sign in with your PIV card</p>

        {error && <div className="banner banner-err">{error}</div>}

        <label className="field">
          <span>Email (from your PIV / SSO identity)</span>
          <input
            type="email"
            value={email}
            placeholder="you@agency.gov"
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Sign in as</span>
          <div className="role-toggle">
            <Button pressed={role === "user"} onClick={() => setRole("user")}>
              User
            </Button>
            <Button pressed={role === "admin"} onClick={() => setRole("admin")}>
              Admin
            </Button>
          </div>
        </label>

        <div className="field">
          <span>Team groups (Okta claim simulation)</span>
          <div className="group-chips">
            {DEMO_GROUPS.map((g) => (
              <label
                key={g.key}
                className={groups.includes(g.key) ? "group-chip active" : "group-chip"}
              >
                <input
                  type="checkbox"
                  checked={groups.includes(g.key)}
                  onChange={() => toggleGroup(g.key)}
                />
                {g.label}
              </label>
            ))}
          </div>
        </div>

        <p className="muted" style={{ marginTop: 4, fontSize: 13 }}>
          After sign-in, you&apos;ll connect an inbox before using the app.
        </p>

        <Button
          type="submit"
          variant="primary"
          fullWidth
          loading={busy}
          style={{ marginTop: 8 }}
        >
          Sign in
        </Button>
      </form>
    </div>
  );
}
