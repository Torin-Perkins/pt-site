import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { call } from "../firebase";
import { fmtDate } from "../lib/format";
import { Badge, Button, Card, Checkbox, Modal, TextInput, useAction, useToast } from "./ui";
import type { UserProfile } from "../types";

interface InviteResult {
  url: string;
  email: string;
  /** False when email is off (local testing) or the email failed: share the link yourself. */
  emailed: boolean;
}

/** The invite link with a copy button, for texting it to the client. */
export function InviteLink({ invite }: { invite: InviteResult }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      toast("Invite link copied", "success");
    } catch {
      toast("Couldn't copy. Select the link and copy it.", "error");
    }
  }
  return (
    <div className="invite-link">
      <p className="small">
        {invite.emailed ? <>Invite emailed to <strong>{invite.email}</strong>. You can also text them this link:</> : <>Email isn't set up here, so send <strong>{invite.email}</strong> this link yourself:</>}
      </p>
      <div className="invite-link-row">
        <input readOnly value={invite.url} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
        <Button size="sm" variant="ghost" onClick={copy}>{copied ? "Copied" : "Copy link"}</Button>
      </div>
      <p className="muted small">The link works for 14 days. Sending a new invite cancels this one.</p>
    </div>
  );
}

/** Coach adds a client: name only for a basic client, or with an email to invite them. */
export function AddClientModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [run, busy] = useAction();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [invite, setInvite] = useState(true);
  const [created, setCreated] = useState<{ uid: string; invite: InviteResult | null } | null>(null);

  function reset() {
    setName("");
    setEmail("");
    setPhone("");
    setInvite(true);
    setCreated(null);
  }
  function close() {
    reset();
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const hasEmail = Boolean(email.trim());
    const res = await run(
      () => call<{ uid: string; invite: InviteResult | null }>("createClient", { name: name.trim(), email: email.trim() || undefined, phone: phone.trim() || undefined, sendInvite: hasEmail && invite }),
      hasEmail && invite ? "Client added and invited" : "Client added",
    );
    if (!res) return;
    if (res.invite) setCreated(res);
    else {
      close();
      navigate(`/clients/${res.uid}`);
    }
  }

  if (created?.invite) {
    return (
      <Modal title="Client added" open={open} onClose={close} footer={<Button onClick={() => { const id = created.uid; close(); navigate(`/clients/${id}`); }}>Open client</Button>}>
        <InviteLink invite={created.invite} />
      </Modal>
    );
  }

  const hasEmail = Boolean(email.trim());
  return (
    <Modal
      title="Add a client"
      open={open}
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" form="add-client" busy={busy} disabled={!name.trim()}>{hasEmail && invite ? "Add and send invite" : "Add client"}</Button>
        </>
      }
    >
      <form id="add-client" className="stack" onSubmit={submit}>
        <TextInput label="Full name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <TextInput label="Email (optional)" type="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} hint="Leave blank for a basic client you manage yourself. You can add an email and invite them later." />
        <TextInput label="Phone (optional)" type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
        {hasEmail && <Checkbox label="Email them an invite to set up their portal login" checked={invite} onChange={setInvite} />}
      </form>
    </Modal>
  );
}

/** Profile tab: whether the client can log in, and inviting them. */
export function PortalAccessCard({ client }: { client: UserProfile }) {
  const [run, busy] = useAction();
  const [email, setEmail] = useState(client.email ?? "");
  const [sent, setSent] = useState<InviteResult | null>(null);
  const inv = client.invite;
  const expired = inv?.expiresAt && inv.expiresAt.toMillis() < Date.now();

  if (!client.managed) {
    return (
      <Card title="Portal access" actions={<Badge status="active">Has login</Badge>}>
        <p className="muted small" style={{ margin: 0 }}>
          {inv?.acceptedAt ? `Joined from your invite on ${fmtDate(inv.acceptedAt, { month: "short", day: "numeric", year: "numeric" })}.` : "Signs in with their own email and password."}
          {client.email && <> {client.email}</>}
        </p>
      </Card>
    );
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const res = await run(() => call<InviteResult>("inviteClient", { clientId: client.id, email: email.trim() || undefined }), "Invite sent");
    if (res) setSent(res);
  }

  return (
    <Card title="Portal access" actions={inv?.sentAt && !expired ? <Badge status="requested">Invite sent</Badge> : <Badge status="canceled">No login</Badge>}>
      <p className="small" style={{ marginTop: 0 }}>
        {inv?.sentAt
          ? <>Invite sent to {inv.email} on {fmtDate(inv.sentAt, { month: "short", day: "numeric" })}{expired ? " (expired)." : `, works until ${fmtDate(inv.expiresAt!, { month: "short", day: "numeric" })}.`}</>
          : "Basic client: you manage everything for them. Invite them when they're ready to use the portal themselves."}
      </p>
      {sent ? (
        <InviteLink invite={sent} />
      ) : (
        <form className="invite-form" onSubmit={send}>
          <TextInput label="Client's email" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" busy={busy}>{inv?.sentAt ? "Send a new invite" : "Send invite"}</Button>
        </form>
      )}
    </Card>
  );
}
