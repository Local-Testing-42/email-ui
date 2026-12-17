import { useState } from "react";
import { api } from "../api/client";
import type { MailboxCheck } from "../types";
import { Button } from "./ui";

type Step = "email" | "result" | "verify";

type Props = {
  adding: boolean;
  onAddMailbox: (email: string, code?: string) => Promise<void>;
  onClose?: () => void;
  variant?: "modal" | "page";
  initialEmail?: string;
  dismissible?: boolean;
};

const STEPS: { id: Step; label: string; title: string }[] = [
  { id: "email", label: "Enter email", title: "Enter mailbox email" },
  { id: "result", label: "Check access", title: "Check Graph access" },
  { id: "verify", label: "Verify", title: "Verify ownership" },
];

function stepIndex(step: Step) {
  return STEPS.findIndex((s) => s.id === step);
}

export function AddInboxWizard({
  adding,
  onAddMailbox,
  onClose,
  variant = "modal",
  initialEmail = "",
  dismissible = variant === "modal",
}: Props) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(initialEmail);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<MailboxCheck | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const [code, setCode] = useState("");
  const [codeTtlSeconds, setCodeTtlSeconds] = useState(600);
  const [error, setError] = useState<string | null>(null);

  const current = stepIndex(step);
  const activeStep = STEPS[current];

  const runCheck = async (target: string) => {
    setChecking(true);
    setError(null);
    try {
      const result = await api.checkMailbox(target);
      setCheck(result);
      setStep("result");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check mailbox access.");
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = email.trim();
    if (!target) return;
    runCheck(target);
  };

  const startVerification = async () => {
    if (!check) return;
    setSendingCode(true);
    setError(null);
    try {
      const res = await api.sendMailboxVerification(check.email);
      if (res.already_linked) {
        onClose?.();
        return;
      }
      if (res.expires_in_seconds != null) setCodeTtlSeconds(res.expires_in_seconds);
      setCode("");
      setStep("verify");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the verification email.");
    } finally {
      setSendingCode(false);
    }
  };

  const linkInbox = async (verificationCode?: string) => {
    if (!check) return;
    setError(null);
    try {
      await onAddMailbox(check.email, verificationCode);
      if (dismissible) onClose?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to link inbox.");
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    linkInbox(trimmed);
  };

  const backToEmail = () => {
    setStep("email");
    setCheck(null);
    setCode("");
    setError(null);
  };

  const hasAccess = check?.exists && check.integrated;
  const needsVerification = hasAccess && !check.already_linked && check.requires_verification;

  const resultTitle = check?.already_linked
    ? "Already linked"
    : hasAccess
      ? "Access confirmed"
      : "No access yet";

  const panelTitle =
    step === "result" && check ? resultTitle : step === "verify" ? "Enter verification code" : activeStep.title;

  const panelSubtitle =
    step === "email"
      ? "We'll check Microsoft Graph to see whether our service account can access this mailbox."
      : step === "result" && check?.already_linked
        ? "This inbox is already linked to your account."
        : step === "result" && hasAccess && needsVerification
          ? "We can reach this mailbox. Confirm ownership with a one-time code."
          : step === "result" && hasAccess
            ? "We already have access. Link it to start building flows."
            : step === "result"
              ? "Grant folder access in Outlook, then check again."
              : step === "verify"
                ? `Code expires in ${Math.max(1, Math.round(codeTtlSeconds / 60))} minutes and can only be used once.`
                : null;

  let content: React.ReactNode = null;
  let actions: React.ReactNode = null;

  if (step === "email") {
    content = (
      <form id="add-inbox-email" onSubmit={handleSubmit} className="wizard-form">
        <label className="field">
          <span>Mailbox email</span>
          <input
            type="email"
            value={email}
            autoFocus
            onChange={(e) => setEmail(e.target.value)}
            placeholder="mailbox@agency.gov"
          />
          <span className="field-hint">Use the primary address of the mailbox you want to connect.</span>
        </label>
        {error && <p className="wizard-error">{error}</p>}
      </form>
    );
    actions = (
      <>
        {dismissible && onClose && (
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        <Button
          variant="primary"
          type="submit"
          form="add-inbox-email"
          loading={checking}
          disabled={!email.trim()}
        >
          Check access
        </Button>
      </>
    );
  } else if (step === "result" && check) {
    if (check.already_linked) {
      content = (
        <div className="wizard-form">
          <div className="wizard-status">
            <span className="pill pill-ok">Already linked</span>
            <strong>{check.email}</strong>
          </div>
          <p className="muted wizard-copy">You're all set - this inbox is ready to use.</p>
        </div>
      );
      actions = (
        <>
          <Button variant="ghost" onClick={backToEmail}>
            Check another
          </Button>
          <Button variant="primary" onClick={() => onClose?.()}>
            {dismissible ? "Done" : "Continue"}
          </Button>
        </>
      );
    } else if (hasAccess) {
      content = (
        <div className="wizard-form">
          <div className="wizard-status">
            <span className="pill pill-ok">Access confirmed</span>
            <strong>{check.display_name || check.email}</strong>
          </div>
          <p className="muted wizard-copy">
            {needsVerification ? (
              <>
                We have access to <strong>{check.email}</strong>. To confirm you do too, we'll email
                a 6-digit code to that inbox - open it in Outlook and enter the code here.
              </>
            ) : (
              <>
                We already have access to <strong>{check.email}</strong>. Link it to your account to
                start building flows against it.
              </>
            )}
          </p>
          {error && <p className="wizard-error">{error}</p>}
        </div>
      );
      actions = (
        <>
          <Button variant="ghost" onClick={backToEmail}>
            Previous
          </Button>
          {needsVerification ? (
            <Button variant="primary" loading={sendingCode} onClick={startVerification}>
              Email me a code
            </Button>
          ) : (
            <Button variant="primary" loading={adding} onClick={() => linkInbox()}>
              Link inbox
            </Button>
          )}
        </>
      );
    } else {
      content = (
        <div className="wizard-form">
          <div className="wizard-status">
            <span className="pill pill-skipped">No access yet</span>
            <strong>{check.email}</strong>
          </div>
          <p className="muted wizard-copy">
            {check.exists
              ? "We found this mailbox, but our service account can't read its inbox yet."
              : "We couldn't find this mailbox in your organization."}{" "}
            To grant access from Outlook:
          </p>
          {check.detail && <p className="wizard-detail muted">{check.detail}</p>}
          <ol className="wizard-instructions">
            <li>
              Open <strong>Outlook</strong> signed in as the mailbox owner (or an account with full
              access to it).
            </li>
            <li>
              Go to <strong>Settings → General → Delegation</strong> and add your organization's
              automation service account as a delegate.
            </li>
            <li>
              Back in the folder list, <strong>right-click the Inbox folder</strong> you want us to
              work with and choose <strong>Sharing and permissions</strong> (or{" "}
              <strong>Properties → Permissions</strong> in desktop Outlook).
            </li>
            <li>
              Add the service account's email address there and grant it permission to read and
              manage items in that folder.
            </li>
            <li>
              Ask your admin to register the mailbox in this platform - access usually appears
              within a few minutes.
            </li>
          </ol>
          <p className="muted wizard-copy">
            Once that's done, come back and check again. If you're not sure who your admin is,
            contact your IT support team.
          </p>
        </div>
      );
      actions = (
        <>
          <Button variant="ghost" onClick={backToEmail}>
            Previous
          </Button>
          <Button variant="primary" loading={checking} onClick={() => runCheck(check.email)}>
            Check again
          </Button>
        </>
      );
    }
  } else if (step === "verify" && check) {
    content = (
      <form id="add-inbox-verify" onSubmit={handleVerifySubmit} className="wizard-form">
        <div className="wizard-status">
          <span className="pill pill-ok">Code sent</span>
          <strong>{check.email}</strong>
        </div>
        <p className="muted wizard-copy">
          We sent a 6-digit verification code to <strong>{check.email}</strong> from the automation
          service account. Open that inbox in Outlook, find the email, and enter the code below.
        </p>
        <label className="field">
          <span>Verification code</span>
          <input
            value={code}
            autoFocus
            inputMode="numeric"
            maxLength={6}
            onChange={(e) => setCode(e.target.value)}
            placeholder="123456"
            className="wizard-code-input"
          />
          <span className="field-hint">Enter the 6-digit code from the verification email.</span>
        </label>
        {error && <p className="wizard-error">{error}</p>}
      </form>
    );
    actions = (
      <>
        <Button variant="ghost" onClick={() => setStep("result")}>
          Previous
        </Button>
        <Button loading={sendingCode} onClick={startVerification}>
          Resend code
        </Button>
        <Button
          variant="primary"
          type="submit"
          form="add-inbox-verify"
          loading={adding}
          disabled={code.trim().length < 6}
        >
          Verify & link
        </Button>
      </>
    );
  }

  const body = (
    <div className={`wizard-shell${variant === "page" ? " wizard-shell-page" : ""}`}>
      <aside className="wizard-rail" aria-label="Wizard steps">
        <div className="wizard-rail-head">
          <span className="wizard-rail-kicker">Add inbox</span>
          <p className="wizard-rail-lead">Connect a mailbox in three steps.</p>
        </div>
        <ol className="wizard-steps">
          {STEPS.map((s, i) => {
            const status = i < current ? "done" : i === current ? "active" : "pending";
            return (
              <li key={s.id} className={`wizard-step wizard-step-${status}`}>
                <span className="wizard-step-marker" aria-hidden="true">
                  {status === "done" ? (
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                      <path
                        d="M3.5 8.5 6.5 11.5 12.5 4.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="wizard-step-label">{s.label}</span>
              </li>
            );
          })}
        </ol>
      </aside>

      <div className="wizard-main">
        <div className="wizard-main-head">
          <div>
            <h3 className="wizard-title">{panelTitle}</h3>
            {panelSubtitle && <p className="wizard-subtitle muted">{panelSubtitle}</p>}
          </div>
        </div>

        <div className="wizard-main-body">{content}</div>

        <div className="wizard-actions">{actions}</div>
      </div>
    </div>
  );

  if (variant === "page") {
    return <div className="wizard-page-body">{body}</div>;
  }

  return (
    <div className="modal-overlay" onClick={dismissible ? onClose : undefined}>
      <div
        className="card modal-card wizard-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Add inbox"
        onClick={(e) => e.stopPropagation()}
      >
        {body}
      </div>
    </div>
  );
}
