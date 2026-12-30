// The queue token slip the front desk hands over at the counter.
//
// Printed from a hidden frame rather than window.print() on the page, so only
// the slip goes to the printer, and nothing opens a popup a browser may block.

export interface TokenSlip {
  hospitalName: string;
  tokenNumber: string;
  patientName: string;
  mrn?: string | null;
  doctorName?: string | null;
  /** Already formatted for display, e.g. "09/12/2026". */
  date: string;
  /** Already formatted for display, e.g. "10:30". */
  time?: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A complete HTML document for one slip, sized for an 80 mm receipt printer. */
export function buildTokenSlipHtml(slip: TokenSlip): string {
  const row = (label: string, value?: string | null) =>
    value ? `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>` : '';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Token ${escapeHtml(slip.tokenNumber)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; margin: 0; color: #000; width: 72mm; }
  h1 { font-size: 14px; text-align: center; margin: 0 0 6px; }
  .label { font-size: 11px; text-align: center; text-transform: uppercase; letter-spacing: 1px; }
  .token { font-size: 44px; font-weight: 700; text-align: center; margin: 2px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; font-weight: 600; padding: 2px 6px 2px 0; white-space: nowrap; vertical-align: top; }
  td { padding: 2px 0; }
  .foot { border-top: 1px dashed #000; margin-top: 8px; padding-top: 4px; font-size: 10px; text-align: center; }
</style>
</head>
<body>
  <h1>${escapeHtml(slip.hospitalName)}</h1>
  <div class="label">Token number</div>
  <div class="token">${escapeHtml(slip.tokenNumber)}</div>
  <table>
    ${row('Patient', slip.patientName)}
    ${row('MRN', slip.mrn)}
    ${row('Doctor', slip.doctorName)}
    ${row('Date', slip.date)}
    ${row('Time', slip.time)}
  </table>
  <div class="foot">Please wait until your token is called.</div>
</body>
</html>`;
}

/** Prints a whole HTML document without leaving the page. */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    frame.remove();
    throw new Error('Printing is not available in this browser');
  }
  doc.open();
  doc.write(html);
  doc.close();

  // The print dialog blocks until it is closed in most browsers; the delay
  // covers the ones where it does not, so the frame is not removed mid-print.
  const cleanUp = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener('afterprint', cleanUp, { once: true });
  win.focus();
  win.print();
  setTimeout(() => frame.isConnected && frame.remove(), 60_000);
}

export function printTokenSlip(slip: TokenSlip): void {
  printHtml(buildTokenSlipHtml(slip));
}
