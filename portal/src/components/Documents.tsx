import { fmtDateTime, toDate } from "../lib/format";
import { CLEARANCE_LABEL, HEALTH_QUESTIONS, type DocSection } from "../content/onboarding";
import { Button, Modal } from "./ui";
import type { Agreement } from "../types";

/** Full date, time and time zone, e.g. "December 27, 2026 at 11:19 PM PST", for signature records. */
export function signedStamp(v: Agreement["agreedAt"]): string {
  const d = toDate(v);
  return d ? d.toLocaleString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "";
}

/** Renders a document (welcome packet or waiver). */
export function DocBody({ sections }: { sections: DocSection[] }) {
  return (
    <div className="doc-body">
      {sections.map((s) => (
        <section key={s.heading} className={s.emphasis ? "doc-emphasis" : undefined}>
          <h3>{s.heading}</h3>
          {s.paragraphs?.map((p, i) => <p key={i}>{p}</p>)}
          {s.bullets && <ul>{s.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

/** The exact signed waiver text plus the signature block, printable. */
export function SignedWaiverModal({ agreement, onClose, clientName }: { agreement: Agreement | null; onClose: () => void; clientName?: string }) {
  return (
    <Modal
      open={!!agreement}
      onClose={onClose}
      wide
      title={agreement?.title ?? "Signed waiver"}
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button onClick={() => agreement && printWaiver(agreement, clientName)}>Print / save as PDF</Button></>}
    >
      {agreement && (
        <div className="signed-doc print-area">
          <pre className="doc-text">{agreement.text}</pre>
          <SignatureBlock agreement={agreement} clientName={clientName} />
        </div>
      )}
    </Modal>
  );
}

export function SignatureBlock({ agreement, clientName }: { agreement: Agreement; clientName?: string }) {
  return (
    <dl className="signature-block">
      <div><dt>Signed by</dt><dd className="signature-name">{agreement.signedName}</dd></div>
      {clientName && clientName !== agreement.signedName && <div><dt>Account</dt><dd>{clientName}</dd></div>}
      {agreement.email && <div><dt>Email</dt><dd>{agreement.email}</dd></div>}
      <div><dt>Date</dt><dd>{signedStamp(agreement.agreedAt)}</dd></div>
      <div><dt>Version</dt><dd>{agreement.version}</dd></div>
      <div><dt>Method</dt><dd>Typed electronic signature in the Toro Fitness client portal</dd></div>
    </dl>
  );
}

/** Health screening answers, with any "yes" answers highlighted. */
export function HealthAnswers({ health }: { health: Agreement }) {
  const yes = HEALTH_QUESTIONS.filter((q) => health.answers?.[q.id]);
  return (
    <div className="stack-sm">
      {yes.length === 0 ? (
        <p className="health-ok">No to every question.</p>
      ) : (
        <ul className="health-flags">
          {yes.map((q) => <li key={q.id}><strong>Yes:</strong> {q.text}</li>)}
        </ul>
      )}
      {health.details && <p><strong>Details:</strong> {health.details}</p>}
      {health.clearance && <p><strong>Medical clearance:</strong> {CLEARANCE_LABEL[health.clearance]}</p>}
      {health.emergencyContact && <p><strong>Emergency contact:</strong> {health.emergencyContact}</p>}
      <p className="muted small">Submitted {fmtDateTime(health.agreedAt)}</p>
    </div>
  );
}

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Opens the signed waiver as a plain page and prints it (or saves as PDF). */
export function printWaiver(a: Agreement, clientName?: string) {
  const w = window.open("", "_blank", "width=820,height=1000");
  if (!w) {
    window.alert("Allow pop-ups for this site to print the waiver.");
    return;
  }
  const rows: [string, string | null | undefined][] = [
    ["Signed by", a.signedName],
    ["Account", clientName && clientName !== a.signedName ? clientName : null],
    ["Email", a.email],
    ["Date", signedStamp(a.agreedAt)],
    ["Version", a.version],
    ["Method", "Typed electronic signature in the Toro Fitness client portal"],
  ];
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(a.title ?? "Signed waiver")} - ${esc(a.signedName ?? "")}</title>
<style>
  body { font: 11pt/1.5 Georgia, "Times New Roman", serif; color: #111; max-width: 7in; margin: 0.6in auto; padding: 0 0.3in; }
  pre { white-space: pre-wrap; font: inherit; margin: 0 0 24pt; }
  table { border-top: 2px solid #111; width: 100%; border-collapse: collapse; padding-top: 8pt; }
  th { text-align: left; width: 1.4in; font: bold 9pt/1.4 Arial, sans-serif; text-transform: uppercase; letter-spacing: 0.05em; color: #444; padding: 6pt 0; vertical-align: top; }
  td { padding: 6pt 0; }
  .sig { font: 22pt "Brush Script MT", "Segoe Script", cursive; }
  @page { margin: 0.5in; }
</style></head><body>
<pre>${esc(a.text ?? "")}</pre>
<table>${rows.filter(([, v]) => v).map(([k, v]) => `<tr><th>${esc(k)}</th><td${k === "Signed by" ? ' class="sig"' : ""}>${esc(String(v))}</td></tr>`).join("")}</table>
</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
}
