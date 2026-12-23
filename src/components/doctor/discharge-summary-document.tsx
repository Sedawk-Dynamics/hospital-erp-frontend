'use client';

import { forwardRef } from 'react';
import type { DischargeDocument, DischargeVitalRow } from '@/hooks/use-doctor';
import { resolveLogoUrl } from '@/hooks/use-branding';
import { cn } from '@/lib/utils';

// A fully-detailed, print-ready IP discharge summary. Rendered on screen as a
// preview and printed as-is (the @media print block below isolates this node so
// the browser prints ONLY the document, not the app chrome). The server PDF at
// /mrd/discharge-summary/:id/pdf renders the same structure.

const fmtDate = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';
const fmtDateTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—';
const dash = (v?: string | number | null) => (v === null || v === undefined || v === '' ? '—' : String(v));

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 break-inside-avoid">
      <h3 className="mb-1.5 flex items-center gap-2 border-b border-slate-200 pb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--brand)' }}>
        <span className="inline-block h-3 w-[3px] rounded" style={{ backgroundColor: 'var(--brand)' }} />
        {title}
      </h3>
      <div className="text-[12.5px] leading-relaxed text-[#1a2332]">{children}</div>
    </section>
  );
}

function Prose({ text }: { text?: string | null }) {
  if (!text || !text.trim()) return <p className="italic text-[#6b7280]">Not recorded.</p>;
  return <p className="whitespace-pre-wrap">{text.trim()}</p>;
}

// Parse the AI day-wise hospital course. Any text before the first day header
// is the overview; each day is a header line `Day <n> | <title> | <type>`
// followed by that day's summary lines.
function parseDayBlocks(text: string): {
  preamble: string;
  blocks: Array<{ day: string; title: string; type: string; body: string }>;
} {
  const blocks: Array<{ day: string; title: string; type: string; body: string }> = [];
  const preambleLines: string[] = [];
  let current: { day: string; title: string; type: string; body: string[] } | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const m = /^Day\b\s*([^|]*)\|([^|]*)\|(.*)$/i.exec(line);
    if (m) {
      if (current) blocks.push({ ...current, body: current.body.join('\n').trim() });
      current = { day: `Day ${m[1].trim()}`.replace(/\s+/g, ' ').trim(), title: m[2].trim(), type: m[3].trim(), body: [] };
    } else if (current) {
      current.body.push(raw);
    } else {
      preambleLines.push(raw);
    }
  }
  if (current) blocks.push({ ...current, body: current.body.join('\n').trim() });
  return { preamble: preambleLines.join('\n').trim(), blocks };
}

function HospitalCourse({ text }: { text: string }) {
  const { preamble, blocks } = parseDayBlocks(text);
  // No recognisable day headers → fall back to plain prose.
  if (blocks.length === 0) return <Prose text={text} />;
  const clean = (v: string) => (v && v !== '-' ? v : '');
  return (
    <div className="space-y-2.5">
      {preamble && <p className="whitespace-pre-wrap">{preamble}</p>}
      {blocks.map((b, i) => (
        <div key={i} className="break-inside-avoid">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-[11.5px] font-bold" style={{ color: 'var(--brand)' }}>{b.day}</span>
            {clean(b.title) && <span className="text-[11.5px] font-semibold text-[#1a2332]">· {b.title}</span>}
            {clean(b.type) && (
              <span className="text-[10px] font-medium text-[#6b7280]">· {b.type}</span>
            )}
          </div>
          {b.body && <p className="mt-0.5 whitespace-pre-wrap pl-0.5">{b.body}</p>}
        </div>
      ))}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number | null)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[11.5px]">
        <thead>
          <tr className="text-white" style={{ backgroundColor: 'var(--brand)' }}>
            {head.map((h) => (
              <th key={h} className="border px-2 py-1 text-left font-semibold" style={{ borderColor: 'var(--brand)' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={i % 2 ? 'bg-[#eef2f5]' : 'bg-white'}>
              {r.map((c, j) => (
                <td key={j} className="border border-[#d3d8de] px-2 py-1 align-top">{c === null || c === '' ? '—' : c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const vitalCells = (v: DischargeVitalRow): (string | null)[] => [
  fmtDateTime(v.at),
  v.bp ?? null,
  v.pulse != null ? String(v.pulse) : null,
  v.temp != null ? `${v.temp}°C` : null,
  v.rr != null ? String(v.rr) : null,
  v.spo2 != null ? `${v.spo2}%` : null,
  v.weight != null ? `${v.weight} kg` : null,
  v.height != null ? `${v.height} cm` : null,
  v.bmi != null ? String(v.bmi) : null,
  v.sugar != null ? String(v.sugar) : null,
];

/** "Dr. <name>" for the signing doctor, without a double prefix. */
function signerLabel(name: string | null | undefined): string | null {
  const n = (name ?? '').trim();
  if (!n) return null;
  return /^dr\.?\s/i.test(n) ? n : `Dr. ${n}`;
}

export const DischargeSummaryDocument = forwardRef<HTMLDivElement, { doc: DischargeDocument }>(
  function DischargeSummaryDocument({ doc }, ref) {
    const p = doc.patient;
    const info: Array<[string, string]> = [
      ['Patient Name', p.name],
      ['MRN / UHID', dash(p.mrn)],
      ['Age / Gender', `${dash(p.age)}${p.gender ? ' / ' + p.gender : ''}`],
      ['Blood Group', dash(p.bloodGroup)],
      ['Phone', dash(p.phone)],
      ['Address', dash(p.address)],
      ['Admitted', fmtDateTime(doc.admission.admissionDate)],
      ['Discharged', fmtDateTime(doc.admission.dischargeDate)],
      ['Length of Stay', doc.admission.lengthOfStayDays != null ? `${doc.admission.lengthOfStayDays} day(s)` : '—'],
      ['Ward / Bed', `${dash(doc.admission.ward)} / ${dash(doc.admission.bed)}`],
      ['Attending Doctor', `${doc.admission.attendingDoctor}${doc.admission.specialization ? ' (' + doc.admission.specialization + ')' : ''}`],
      ['Emergency Contact', doc.emergencyContact ? `${doc.emergencyContact.name} (${doc.emergencyContact.relationship}) · ${doc.emergencyContact.phone}` : '—'],
    ];

    const h = doc.hospital;
    const sh = h.show;
    const accent = /^#[0-9a-fA-F]{6}$/.test(h.accentColor) ? h.accentColor : '#0f766e';
    const showTagline = sh.tagline && !!h.tagline;
    const addressLine = sh.address
      ? [h.addressLine1, h.addressLine2, [h.city, h.state].filter(Boolean).join(', '), h.pincode, h.country].filter(Boolean).join(', ')
      : '';
    const contact = [
      sh.phone ? h.phone : null, sh.phone ? h.altPhone : null,
      sh.email ? h.email : null, sh.website ? h.website : null,
    ].filter(Boolean).join('  •  ');
    const reg = [
      sh.registrationNo && h.registrationNo ? `Reg. No: ${h.registrationNo}` : '',
      sh.gstin && h.gstin ? `GSTIN: ${h.gstin}` : '',
      sh.accreditation ? h.accreditation || '' : '',
    ].filter(Boolean).join('  •  ');
    const logo = h.showLogo && h.logoUrl ? resolveLogoUrl(h.logoUrl) : null;
    const leftLayout = h.headerStyle === 'left';

    const origin = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1')
      .replace(/\/api\/v1\/?$/, '');

      console.log(doc.meta.signatureUrl)
    return (
      <div id="discharge-doc-print" ref={ref} style={{ ['--brand' as string]: accent }} className="mx-auto max-w-[820px] bg-white p-8 text-[#1a2332] shadow-sm ring-1 ring-black/5 print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <style>{`
          @media print {
            body * { visibility: hidden !important; }
            #discharge-doc-print, #discharge-doc-print * { visibility: visible !important; }
            #discharge-doc-print { position: absolute; left: 0; top: 0; width: 100%; }
            .no-print { display: none !important; }
            @page { size: A4; margin: 13mm; }
          }
        `}</style>

        {/* Letterhead */}
        <header className={cn('flex gap-4', leftLayout ? 'items-center text-left' : 'flex-col items-center text-center')}>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className={cn('object-contain', leftLayout ? 'h-16 w-16' : 'h-14')} />
          )}
          <div className={leftLayout ? 'min-w-0 flex-1' : ''}>
            <h1 className="text-[20px] font-bold tracking-tight text-[#132029]">{h.name}</h1>
            {showTagline && <p className="text-[11px] italic" style={{ color: accent }}>{h.tagline}</p>}
            {addressLine && <p className="text-[11px] text-[#5b6472]">{addressLine}</p>}
            {contact && <p className="text-[11px] text-[#5b6472]">{contact}</p>}
            {reg && <p className="text-[10px] text-[#5b6472]">{reg}</p>}
          </div>
        </header>

        <div className="mt-3 flex items-center justify-center rounded py-1.5" style={{ backgroundColor: accent }}>
          <h2 className="text-[13px] font-bold uppercase tracking-[0.2em] text-white">Discharge Summary</h2>
        </div>
        {doc.meta.status !== 'published' && (
          <p className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-amber-600">
            {doc.meta.status} — preview
          </p>
        )}

        {/* Patient / admission info card */}
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-md border border-[#d3d8de] bg-[#f6f8fa] p-3">
          {info.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <span className="block text-[9px] font-bold uppercase tracking-wide text-[#6b7280]">{label}</span>
              <span className="block truncate text-[12px] font-medium text-[#1a2332]">{value}</span>
            </div>
          ))}
        </div>

        {/* The doctor's own notes on the header column, including "general"
            pins. This never reached the document at all. */}
        {doc.sections.headerNotes?.trim() && (
          <Section title="Summary">
            <Prose text={doc.sections.headerNotes} />
          </Section>
        )}

        {/* Chief Complaint — the doctor's pinned/AI section, plus the admission
            reason from the visit when present. */}
        {(doc.sections.chiefComplaint?.trim() || doc.admission.chiefComplaint || doc.admission.reason) && (
          <Section title="Chief Complaint">
            <Prose
              text={[doc.sections.chiefComplaint, doc.admission.chiefComplaint, doc.admission.reason]
                .filter(Boolean)
                .join('\n')}
            />
          </Section>
        )}

        {/* Examination */}
        {doc.sections.examination?.trim() && (
          <Section title="Examination">
            <Prose text={doc.sections.examination} />
          </Section>
        )}

        {/* Vitals — one dated row per pinned reading, all 9 vitals. */}
        {doc.vitals.length > 0 && (
          <Section title="Vital Signs">
            <Table
              head={['Date/Time', 'BP', 'Pulse', 'Temp', 'RR', 'SpO₂', 'Weight', 'Height', 'BMI', 'Sugar']}
              rows={doc.vitals.map((v) => vitalCells(v))}
            />
          </Section>
        )}

        {/* Allergies */}
        {doc.allergies.length > 0 && (
          <Section title="Allergies">
            <Table head={['Allergen', 'Reaction']} rows={doc.allergies.map((a) => [a.allergen, a.reaction])} />
          </Section>
        )}

        {/* Investigation — the doctor's pinned/AI narrative (labs table is below). */}
        {doc.sections.investigation?.trim() && (
          <Section title="Investigation">
            <Prose text={doc.sections.investigation} />
          </Section>
        )}

        {/* Diagnoses */}
        <Section title="Diagnosis">
          {doc.sections.diagnosesText && doc.sections.diagnosesText.trim() ? (
            <Prose text={doc.sections.diagnosesText} />
          ) : doc.diagnoses.length ? (
            <Table head={['Diagnosis', 'Type', 'ICD-10']} rows={doc.diagnoses.map((d) => [d.name, d.type, d.icdCode])} />
          ) : (
            <p className="italic text-[#6b7280]">No diagnoses recorded.</p>
          )}
        </Section>

        {/* Impression */}
        {doc.sections.impression?.trim() && (
          <Section title="Impression">
            <Prose text={doc.sections.impression} />
          </Section>
        )}

        {/* Procedures */}
        {doc.procedures.length > 0 && (
          <Section title="Procedures / Surgeries">
            <Table
              head={['Procedure', 'Type', 'Surgeon', 'Date', 'Status']}
              rows={doc.procedures.map((pr) => [pr.name, pr.type, pr.surgeon, fmtDate(pr.date), pr.status])}
            />
          </Section>
        )}

        {/* Hospital course */}
        {doc.sections.hospitalCourse && (
          <Section title="Hospital Course & Treatment">
            <HospitalCourse text={doc.sections.hospitalCourse} />
          </Section>
        )}

        {/* Lab Results — the grouped summary already lists each test's count and
            its abnormal values, so no separate "Significant / Abnormal" block. */}
        {doc.sections.labResults && (
          <Section title="Lab Results">
            <Prose text={doc.sections.labResults} />
          </Section>
        )}

        {/* Radiology / Imaging — the stored, doctor-reviewed text (not a live
            imaging re-query), so the printout equals what was signed. */}
        {doc.sections.radiologyText && (
          <Section title="Radiology / Imaging">
            <Prose text={doc.sections.radiologyText} />
          </Section>
        )}

        {/* Medications — the prescribed table AND anything the doctor typed.
            These used to be either/or, so a hand-written medication note
            vanished the moment the stay had any prescription. */}
        <Section title="Medications on Discharge">
          {doc.medications.length > 0 && (
            <Table
              head={['Medication', 'Dose', 'Frequency', 'Duration', 'Route', 'Instructions']}
              rows={doc.medications.map((m) => [m.drug, m.dosage, m.frequency, m.duration ?? 'ongoing', m.route, m.instructions])}
            />
          )}
          {doc.sections.medicationsText?.trim() && (
            <div className={doc.medications.length > 0 ? 'mt-2' : undefined}>
              <Prose text={doc.sections.medicationsText} />
            </div>
          )}
          {doc.medications.length === 0 && !doc.sections.medicationsText?.trim() && (
            <p className="italic text-[#6b7280]">No discharge medications prescribed.</p>
          )}
        </Section>

        {/* Discharge instructions */}
        {doc.sections.dischargeInstructions && (
          <Section title="Discharge Instructions / Advice">
            <Prose text={doc.sections.dischargeInstructions} />
          </Section>
        )}

        {/* Follow-up */}
        {(doc.sections.followUpDate || doc.sections.followUpInstructions) && (
          <Section title="Follow-up">
            {doc.sections.followUpDate && (
              <p className="mb-1 font-semibold">Next review: {fmtDate(doc.sections.followUpDate)}</p>
            )}
            <Prose text={doc.sections.followUpInstructions} />
          </Section>
        )}

        {/* Signature */}
        <div className="mt-10 flex justify-end break-inside-avoid">
          <div className="w-[260px] text-right">
            {doc.meta.signatureUrl && (
              <img
                src={`${origin}${doc.meta.signatureUrl}`}
                alt="Signature"
                className="ml-auto h-12 object-contain"
              />
            )}
            <div className="mb-1 border-t border-[#1a2332]" />
            
            <p className="text-[12px] font-bold">{signerLabel(doc.meta.signerName) ?? doc.admission.attendingDoctor}</p>
            {doc.admission.specialization && <p className="text-[11px] text-[#5b6472]">{doc.admission.specialization}</p>}
            {(doc.meta.attestation || doc.meta.signedAt) && (
              <p className="text-[10px] text-[#5b6472]">
                {doc.meta.attestation ?? `Electronically signed on ${fmtDateTime(doc.meta.signedAt)}`}
              </p>
            )}
          </div>
        </div>

        {sh.footer && (
          <p className="mt-6 border-t border-[#d3d8de] pt-2 text-center text-[9px] text-[#6b7280]">
            {h.footerText || 'This is a computer-generated discharge summary. In case of any emergency, contact the hospital immediately.'}
          </p>
        )}
      </div>
    );
  },
);
