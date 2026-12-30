/**
 * Exports: printable pages (print or "Save as PDF" from the browser's print
 * dialog) and CSV files that open in Excel, Numbers or Google Sheets.
 */

export const esc = (v: unknown): string =>
  String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const PRINT_CSS = `
  * { box-sizing: border-box; }
  body { font: 10.5pt/1.45 Helvetica, Arial, sans-serif; color: #111; max-width: 7.5in; margin: 0.4in auto; padding: 0 0.25in; }
  .brand { font-weight: 800; letter-spacing: .06em; color: #1e3a5f; font-size: 9pt; margin: 0 0 6pt; }
  .brand span { color: #c98a2e; }
  h1 { font-size: 19pt; margin: 0 0 2pt; }
  h2 { font-size: 13.5pt; margin: 18pt 0 4pt; border-bottom: 2px solid #1e3a5f; padding-bottom: 2pt; break-after: avoid; }
  h3 { font-size: 11pt; margin: 12pt 0 3pt; break-after: avoid; }
  .sub { color: #555; margin: 0 0 10pt; }
  .meta { color: #555; font-size: 9.5pt; margin: 0 0 6pt; }
  .note { background: #f4f6f9; border-left: 3px solid #c98a2e; padding: 5pt 8pt; margin: 4pt 0 8pt; }
  table { width: 100%; border-collapse: collapse; margin: 4pt 0 8pt; break-inside: auto; }
  tr { break-inside: avoid; }
  th, td { text-align: left; padding: 3.5pt 6pt; border-bottom: 1px solid #ddd; vertical-align: top; }
  th { font-size: 8pt; text-transform: uppercase; letter-spacing: .05em; color: #555; border-bottom: 1.5px solid #999; }
  td.n, th.n { text-align: right; white-space: nowrap; }
  tfoot td { font-weight: 700; border-top: 1.5px solid #999; border-bottom: 0; }
  .targets { display: flex; flex-wrap: wrap; gap: 6pt 16pt; margin: 4pt 0 8pt; }
  .targets div { border: 1px solid #ddd; border-radius: 6pt; padding: 4pt 9pt; }
  .targets b { display: block; font-size: 13pt; }
  .targets span { font-size: 8pt; text-transform: uppercase; color: #555; letter-spacing: .05em; }
  .section { break-inside: avoid-page; }
  pre { white-space: pre-wrap; font: inherit; margin: 0 0 18pt; }
  .sig-table th { width: 1.4in; }
  .sig { font: 22pt "Brush Script MT", "Segoe Script", cursive; }
  .line { border-bottom: 1px solid #111; height: 26pt; }
  .foot { margin-top: 18pt; color: #777; font-size: 8.5pt; }
  a { color: inherit; }
  @page { margin: 0.45in; }
`;

/**
 * Opens an empty window for printing. Call it straight from a click (before
 * any await) so pop-up blockers allow it, then pass it to printPage.
 */
export function openPrintWindow(): Window | null {
  const w = window.open("", "_blank", "width=860,height=1000");
  if (!w) window.alert("Allow pop-ups for this site to print or save as PDF.");
  else w.document.write("<p style='font:14px sans-serif;padding:2rem'>Preparing…</p>");
  return w;
}

/**
 * Shows a clean page with the given body and opens the print dialog. From
 * there the person can print it or choose "Save as PDF".
 */
export function printPage(title: string, bodyHtml: string, win?: Window | null): void {
  const w = win === undefined ? openPrintWindow() : win;
  if (!w) return;
  w.document.open();
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body>
<p class="brand">TORO <span>FITNESS</span></p>
${bodyHtml}
<p class="foot">Toro Fitness · torofitness.fit · Printed ${esc(new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }))}</p>
</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
}

export type Cell = string | number | null | undefined;

export function toCsv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/** Downloads rows as a .csv file (with a BOM so Excel reads accents correctly). */
export function downloadCsv(filename: string, rows: Cell[][]): void {
  const blob = new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Dana Whitfield", "Meal plan" → "dana-whitfield-meal-plan". */
export const fileSlug = (...parts: (string | null | undefined)[]) =>
  parts
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 80) || "export";
