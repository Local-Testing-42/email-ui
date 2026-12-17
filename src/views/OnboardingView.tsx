import { useState } from "react";
import { api } from "../api/client";
import { useSession } from "../auth/session";
import { AddInboxWizard } from "../components/AddInboxWizard";
import { Button } from "../components/ui";

type Props = {
  onComplete: () => void | Promise<void>;
};

export function OnboardingView({ onComplete }: Props) {
  const { principal, logout } = useSession();
  const [adding, setAdding] = useState(false);

  const handleAddMailbox = async (email: string, code?: string) => {
    setAdding(true);
    try {
      await api.addMailbox(email, code);
      await onComplete();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="onboarding-wrap">
      <div className="onboarding-frame">
        <div className="spread onboarding-top">
          <div className="brand">
            <span className="brand-mark">CCAIS</span>
            <span className="brand-name">Email Platform</span>
          </div>
          <Button variant="ghost" size="sm" onClick={logout}>
            Sign out
          </Button>
        </div>

        <h1 className="onboarding-title">Connect your inbox</h1>
        <p className="onboarding-sub muted">
          Link at least one mailbox to continue. We&apos;ll verify Graph access, then attach it to
          your account so you can build and dry-run flows.
        </p>

        <AddInboxWizard
          variant="page"
          dismissible={false}
          initialEmail={principal?.email ?? ""}
          adding={adding}
          onAddMailbox={handleAddMailbox}
          onClose={onComplete}
        />
      </div>
    </div>
  );
}
