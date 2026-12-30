import { fmtDate, fmtDateTime, toDate } from "../lib/format";
import { esc, printPage } from "../lib/exporting";
import { CLEARANCE_LABEL, HEALTH_QUESTIONS, WAIVER, WAIVER_TITLE, WAIVER_VERSION, docToText, type DocSection } from "../content/onboarding";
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
      {signatureRows(agreement, clientName).filter(([, v]) => v).map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd className={k === "Signed by" && agreement.method !== "paper" ? "signature-name" : undefined}>{v}</dd></div>
      ))}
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

/** Signature details for a waiver, as label/value rows. */
function signatureRows(a: Agreement, clientName?: string): [string, string | null | undefined][] {
  const paper = a.method === "paper";
  return [
    ["Signed by", a.signedName],
    ["Account", clientName && clientName !== a.signedName ? clientName : null],
    ["Email", a.email],
    ["Date", paper ? fmtDate(a.signedOn, { month: "long", day: "numeric", year: "numeric" }) : signedStamp(a.agreedAt)],
    ["Version", a.version],
    ["Method", paper ? `Signed on paper. Recorded in the portal by ${a.recordedByName || "the coach"} on ${signedStamp(a.agreedAt)}` : "Typed electronic signature in the Toro Fitness client portal"],
  ];
}

/** Opens the signed waiver as a plain page and prints it (or saves as PDF). */
export function printWaiver(a: Agreement, clientName?: string) {
  const rows = signatureRows(a, clientName).filter(([, v]) => v);
  printPage(
    `${a.title ?? "Signed waiver"} - ${a.signedName ?? ""}`,
    `<pre>${esc(a.text ?? "")}</pre>
<table class="sig-table">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td${k === "Signed by" && a.method !== "paper" ? ' class="sig"' : ""}>${esc(v)}</td></tr>`).join("")}</table>`,
  );
}

/** A blank copy of the current waiver with lines to sign by hand. */
export function printBlankWaiver(clientName?: string) {
  printPage(
    WAIVER_TITLE,
    `<pre>${esc(docToText(WAIVER_TITLE, WAIVER))}</pre>
<table class="sig-table">
  <tr><th>Client name (print)</th><td class="line">${esc(clientName ?? "")}</td></tr>
  <tr><th>Signature</th><td class="line"></td></tr>
  <tr><th>Date</th><td class="line"></td></tr>
  <tr><th>Version</th><td>${esc(WAIVER_VERSION)}</td></tr>
</table>`,
  );
}
