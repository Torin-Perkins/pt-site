import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useSignedIn } from "../auth";
import { Badge, Button, Card, useAction } from "./ui";

/** Billing on/off. Admins can flip it; trainers just see the state. */
export function BillingSwitch({ on }: { on: boolean }) {
  const { uid, role } = useSignedIn();
  const [run, busy] = useAction();
  const admin = role === "admin";
  function flip() {
    const next = !on;
    const msg = next
      ? "Turn billing on? Clients will see the Billing page and need session credits to request sessions, and you can send invoices and assign memberships. Make sure Stripe is set up with your business details first."
      : "Turn billing off? Clients won't be able to pay, and they can request sessions without credits. Existing memberships in Stripe keep renewing until you end them.";
    if (!window.confirm(msg)) return;
    run(() => setDoc(doc(db, "settings", "app"), { billingEnabled: next, updatedBy: uid, updatedAt: serverTimestamp() }), next ? "Billing is on" : "Billing is off");
  }
  return (
    <Card title="Billing" actions={<Badge status={on ? "active" : "canceled"}>{on ? "On" : "Off"}</Badge>} className="billing-switch">
      {on ? (
        <p className="small" style={{ marginTop: 0 }}>Clients can pay for packages and memberships, and session requests use session credits.</p>
      ) : (
        <>
          <p className="small" style={{ marginTop: 0 }}>
            <strong>Billing is turned off.</strong> Nobody can be charged: clients don't see Billing or session credits, and you can't send invoices or assign memberships.
            Clients can still request sessions (no credits needed), and you confirm each one as usual.
          </p>
          <p className="muted small">Turn it on once your business and Stripe account are ready to take payments.</p>
        </>
      )}
      {admin ? (
        <Button size="sm" variant={on ? "ghost" : "primary"} busy={busy} onClick={flip}>{on ? "Turn billing off" : "Turn billing on"}</Button>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>Only an admin can change this.</p>
      )}
    </Card>
  );
}
