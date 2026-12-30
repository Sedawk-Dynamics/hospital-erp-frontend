'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FileText, Pill, Stethoscope, Activity, FlaskConical, ReceiptText, ShieldCheck, Loader2 } from 'lucide-react';
import { useDataRequestStatus, useReceivedRecords } from '@/hooks/use-abdm';

// ---- minimal FHIR helpers (bundles are untyped JSON) ----
type AnyObj = Record<string, any>;

const cc = (c?: AnyObj): string =>
  c?.text || c?.coding?.[0]?.display || c?.coding?.[0]?.code || '';

const refName = (byId: Map<string, AnyObj>, ref?: string): string => {
  const id = ref?.split('/')?.[1] ?? ref?.replace(/^urn:uuid:/, '');
  const r = id ? byId.get(id) : undefined;
  return r?.code?.text || cc(r?.code) || r?.name || '';
};

interface ParsedRecord {
  careContextReference: string;
  hiType: string;
  date: string;
  hospital: string;
  sections: {
    medications: string[];
    conditions: string[];
    vitals: string[];
    diagnostics: string[];
    invoice: string[];
  };
}

function parseBundle(careContextReference: string, bundle: AnyObj): ParsedRecord {
  const entries: AnyObj[] = Array.isArray(bundle?.entry) ? bundle.entry : [];
  const resources = entries.map((e) => e?.resource).filter(Boolean) as AnyObj[];

  // index by id for reference resolution (Organization, Medication, etc.)
  const byId = new Map<string, AnyObj>();
  resources.forEach((r) => r?.id && byId.set(r.id, r));

  const composition = resources.find((r) => r.resourceType === 'Composition');
  const organization = resources.find((r) => r.resourceType === 'Organization');

  const sections: ParsedRecord['sections'] = {
    medications: [], conditions: [], vitals: [], diagnostics: [], invoice: [],
  };

  for (const r of resources) {
    switch (r.resourceType) {
      case 'MedicationRequest': {
        const name = cc(r.medicationCodeableConcept) || refName(byId, r.medicationReference?.reference);
        const dose = r.dosageInstruction?.[0]?.text;
        if (name) sections.medications.push([name, dose].filter(Boolean).join(' — '));
        break;
      }
      case 'Condition': {
        const name = cc(r.code);
        if (name) sections.conditions.push(name);
        break;
      }
      case 'Observation': {
        const name = cc(r.code);
        const val =
          r.valueQuantity ? `${r.valueQuantity.value ?? ''} ${r.valueQuantity.unit ?? ''}`.trim()
          : r.valueString ? r.valueString
          : r.valueCodeableConcept ? cc(r.valueCodeableConcept)
          : '';
        const line = [name, val].filter(Boolean).join(': ');
        if (!line) break;
        const isVital = (r.category ?? []).some((c: AnyObj) =>
          (c.coding ?? []).some((cd: AnyObj) => cd.code === 'vital-signs'));
        (isVital ? sections.vitals : sections.diagnostics).push(line);
        break;
      }
      case 'DiagnosticReport': {
        const name = cc(r.code);
        const line = [name, r.conclusion].filter(Boolean).join(' — ');
        if (line) sections.diagnostics.push(line);
        break;
      }
      case 'Invoice': {
        const total = r.totalGross ?? r.totalNet;
        if (total?.value != null) sections.invoice.push(`Total ${total.value} ${total.currency ?? ''}`.trim());
        (r.lineItem ?? []).forEach((li: AnyObj) => {
          const amt = li.priceComponent?.[0]?.amount;
          const label = cc(li.chargeItemCodeableConcept) || 'Item';
          if (amt?.value != null) sections.invoice.push(`${label} ${amt.value} ${amt.currency ?? ''}`.trim());
        });
        break;
      }
    }
  }

  return {
    careContextReference,
    hiType: cc(composition?.type) || composition?.title || 'Health Record',
    date: (composition?.date || bundle?.timestamp || '').slice(0, 10),
    hospital: organization?.name || '',
    sections,
  };
}

const SECTION_META: Record<string, { label: string; icon: typeof Pill }> = {
  medications: { label: 'Medications', icon: Pill },
  conditions: { label: 'Diagnoses', icon: Stethoscope },
  vitals: { label: 'Vitals', icon: Activity },
  diagnostics: { label: 'Diagnostics', icon: FlaskConical },
  invoice: { label: 'Invoice', icon: ReceiptText },
};

export default function AbhaRecordsPanel({ patientId }: { patientId: string }) {
  const { data: transaction } = useDataRequestStatus(patientId);
  const transactionId = transaction?.transactionId;
  const { data: abhaRecords, isLoading } = useReceivedRecords(
    transactionId ?? '', patientId, !!transaction?.received,
  );

  const records: ParsedRecord[] = (abhaRecords?.bundles ?? [])
    .filter((b) => b.bundle)
    .map((b) => parseBundle(b.careContextReference ?? '—', b.bundle as AnyObj));

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-emerald-600" />
          <h3 className="text-sm font-semibold">Patient ABHA Records</h3>
          <Badge variant="secondary" className="text-[11px]">{records.length} care context(s)</Badge>
        </div>
        <span className="text-xs text-muted-foreground">Fetched from the patient&apos;s ABHA</span>
      </div>

      {isLoading && (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Decrypting records…
          </CardContent>
        </Card>
      )}

      {!isLoading && records.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No records fetched from ABHA yet.
          </CardContent>
        </Card>
      )}

      {/* one card per care context */}
      {records.map((rec) => (
        <Card key={rec.careContextReference}>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileText className="size-4 text-indigo-600" />
                {rec.hiType}
              </CardTitle>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {rec.hospital && <><span>{rec.hospital}</span><span>·</span></>}
                <span>{rec.date}</span>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">Ref: {rec.careContextReference}</p>
          </CardHeader>

          <CardContent className="space-y-4">
            {Object.entries(rec.sections).every(([, items]) => items.length === 0) && (
              <p className="text-xs text-muted-foreground">No structured entries in this bundle.</p>
            )}
            {Object.entries(rec.sections).map(([key, items]) => {
              const meta = SECTION_META[key];
              if (!meta || !items || items.length === 0) return null;
              const Icon = meta.icon;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Icon className="size-3.5" />
                    {meta.label}
                  </div>
                  <ul className="space-y-1 pl-5">
                    {items.map((it, i) => (
                      <li key={i} className="list-disc text-sm marker:text-muted-foreground/50">{it}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
