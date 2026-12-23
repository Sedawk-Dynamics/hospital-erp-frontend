'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  CheckCircle2,
  IndianRupee,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import {
  useMyHospitals,
  usePreviewCopyMasters,
  useRunCopyMasters,
  type CopyFieldChange,
  type CopyItem,
  type CopyPreview,
  type CopyResult,
  type CopySection,
  type MasterKind,
} from '@/hooks/use-hospitals';
import { useEnterHospital } from '@/hooks/use-enter-hospital';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

// Copy masters (gap #002, Group Settings): copy services, tariffs, rooms and
// roles from one of the owner's hospitals to another. Every add and overwrite
// is shown first; the copy then runs exactly that, and nothing is deleted.

const MASTERS: Array<{ value: MasterKind; label: string; icon: typeof Stethoscope; body: string }> = [
  {
    value: 'services',
    label: 'Services',
    icon: Stethoscope,
    body: 'Adds the services the target does not have yet, with their prices and GST.',
  },
  {
    value: 'tariffs',
    label: 'Tariffs',
    icon: IndianRupee,
    body: 'Overwrites the price and GST of services both hospitals have, to match the source.',
  },
  {
    value: 'rooms',
    label: 'Rooms',
    icon: BedDouble,
    body: 'Adds floors, wards and beds. Overwrites ward type and daily charge; beds already there are not touched.',
  },
  {
    value: 'roles',
    label: 'Roles',
    icon: ShieldCheck,
    body: "Adds the hospital's own roles with their permissions. Standard roles are already in every hospital.",
  },
];

const SECTION_TITLE: Record<MasterKind, string> = {
  services: 'Services',
  tariffs: 'Tariffs (price and GST)',
  rooms: 'Rooms (floors, wards, beds)',
  roles: 'Roles',
};

const MONEY_FIELDS = new Set([
  'basePrice', 'dailyCharge', 'otTheatreCharge', 'otSurgeonCharge', 'otAnaesthesiaCharge', 'otAssistantCharge',
]);

const SHOW_FIRST = 30;

function formatValue(c: CopyFieldChange, v: CopyFieldChange['from']) {
  if (v === null || v === '') return 'blank';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (MONEY_FIELDS.has(c.field)) return formatINR(v);
  if (c.field === 'gstRatePercent') return `${v}%`;
  return String(v);
}

function apiError(err: unknown, fallback: string) {
  const data = (err as {
    response?: { data?: { message?: string; code?: string; errors?: Array<{ message?: string }> } };
  })?.response?.data;
  return { message: data?.errors?.[0]?.message || data?.message || fallback, code: data?.code };
}

function emptySectionText(master: MasterKind, preview: CopyPreview) {
  const src = preview.source.name;
  switch (master) {
    case 'services':
      return `${src} has no active services to copy.`;
    case 'tariffs':
      return 'No service is in both hospitals yet, so there are no prices to overwrite.';
    case 'rooms':
      return `${src} has no active floors or wards to copy.`;
    case 'roles':
      return `${src} has no roles of its own to copy. Standard roles are already in every hospital.`;
  }
}

function countLine(s: CopySection) {
  const parts = [
    s.counts.add && `${s.counts.add} to add`,
    s.counts.overwrite && `${s.counts.overwrite} to overwrite`,
    s.counts.same && `${s.counts.same} already the same`,
    s.counts.skip && `${s.counts.skip} skipped`,
  ].filter(Boolean);
  return parts.join(' · ');
}

const BADGE: Record<CopyItem['action'], { label: string; className: string }> = {
  add: { label: 'Add', className: 'bg-primary/10 text-primary' },
  overwrite: { label: 'Overwrite', className: 'bg-amber-100 text-amber-900' },
  skip: { label: 'Skipped', className: 'bg-surface-container-high text-on-surface-variant' },
  same: { label: 'Note', className: 'bg-surface-container-high text-on-surface-variant' },
};

function ItemRow({ item }: { item: CopyItem }) {
  const badge = BADGE[item.action];
  return (
    <li className="px-5 py-3 border-b border-surface-container last:border-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={cn('text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full', badge.className)}>
          {badge.label}
        </span>
        <span className="font-bold">
          {item.type === 'beds' ? `Beds in ${item.name}` : item.name}
          {item.type === 'floor' && ' (floor)'}
          {item.type === 'ward' && ' (ward)'}
        </span>
        {item.detail && <span className="text-on-surface-variant">{item.detail}</span>}
      </div>
      {item.changes && item.changes.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 pl-1">
          {item.changes.map((c) => (
            <li key={c.field} className="text-xs">
              <span className="text-on-surface-variant">{c.label}: </span>
              {c.from === null && c.field === 'permissions' ? (
                <span className="font-semibold">{formatValue(c, c.to)}</span>
              ) : (
                <>
                  <span className="line-through text-on-surface-variant">{formatValue(c, c.from)}</span>
                  {' → '}
                  <span className="font-semibold">{formatValue(c, c.to)}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {item.note && <p className="mt-1 text-xs text-on-surface-variant">{item.note}</p>}
    </li>
  );
}

function SectionCard({ section, preview }: { section: CopySection; preview: CopyPreview }) {
  const [showAll, setShowAll] = useState(false);
  const total = section.counts.add + section.counts.overwrite + section.counts.same + section.counts.skip;
  const changes = section.counts.add + section.counts.overwrite;
  const items = showAll ? section.items : section.items.slice(0, SHOW_FIRST);

  return (
    <section aria-label={SECTION_TITLE[section.master]} className="bg-surface-container-lowest rounded-xl shadow-sanctuary">
      <div className="px-5 py-4 border-b border-surface-container">
        <h3 className="font-headline font-bold">{SECTION_TITLE[section.master]}</h3>
        <p className="font-label text-sm text-on-surface-variant">
          {total === 0
            ? emptySectionText(section.master, preview)
            : changes === 0
              ? `Nothing to change: ${preview.target.name} already matches. ${countLine(section)}.`
              : countLine(section)}
        </p>
        {section.master === 'services' && section.counts.add > 0 && (
          <p className="mt-1 font-label text-xs text-on-surface-variant">
            New services arrive with their GST not yet approved in {preview.target.name}.
          </p>
        )}
      </div>
      {section.items.length > 0 && (
        <ul className="font-label text-sm">
          {items.map((item, i) => (
            <ItemRow key={`${item.type}-${item.action}-${item.name}-${i}`} item={item} />
          ))}
        </ul>
      )}
      {section.items.length > SHOW_FIRST && (
        <div className="px-5 py-3 border-t border-surface-container">
          <button
            onClick={() => setShowAll((v) => !v)}
            className="font-label text-sm font-bold text-primary hover:underline"
          >
            {showAll ? 'Show fewer' : `Show all ${section.items.length}`}
          </button>
        </div>
      )}
    </section>
  );
}

function ResultCard({ result, onAgain, onOpen, opening }: {
  result: CopyResult;
  onAgain: () => void;
  onOpen: () => void;
  opening: boolean;
}) {
  return (
    <div role="status" className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-6 animate-fade-in-up">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="h-6 w-6 text-primary shrink-0" />
        <div className="flex-1">
          <h2 className="font-headline text-lg font-bold">Masters copied to {result.target.name}</h2>
          <ul className="mt-2 space-y-0.5 font-label text-sm">
            {result.sections.map((s) => (
              <li key={s.master}>
                <span className="font-semibold">{SECTION_TITLE[s.master]}:</span>{' '}
                {s.counts.add + s.counts.overwrite === 0
                  ? 'nothing changed'
                  : [s.counts.add && `${s.counts.add} added`, s.counts.overwrite && `${s.counts.overwrite} overwritten`]
                      .filter(Boolean)
                      .join(', ')}
              </li>
            ))}
          </ul>
          <p className="mt-3 font-label text-xs text-on-surface-variant">
            Copied from {result.source.name}. Recorded in the audit log of both hospitals. Nothing was deleted.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={onOpen}
              disabled={opening}
              className="inline-flex items-center gap-1.5 bg-primary text-on-primary font-label font-bold text-sm px-5 py-2 rounded-xl disabled:opacity-60"
            >
              {opening ? 'Opening…' : `Open ${result.target.name}`}
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={onAgain}
              className="font-label font-bold text-sm px-5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container"
            >
              Copy more
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CopyMastersPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { data: hospitals, isLoading, isError, refetch } = useMyHospitals();
  const previewMutation = usePreviewCopyMasters();
  const runMutation = useRunCopyMasters();
  const { enter, enteringId } = useEnterHospital();

  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [masters, setMasters] = useState<MasterKind[]>([]);
  const [preview, setPreview] = useState<CopyPreview | null>(null);
  const [result, setResult] = useState<CopyResult | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const roleSlug = user?.role?.slug || user?.roles?.[0];
  const roleName = user?.role?.name || '';
  const isOwner = roleSlug === 'admin' || roleName === 'admin';

  // Copying is the group owner's; staff go to their hospital list.
  useEffect(() => {
    if (user && !isOwner) router.replace('/select-hospital');
  }, [user, isOwner, router]);

  const nameOf = (id: string) => hospitals?.find((h) => h.id === id)?.name ?? '';

  // Any change to the choice makes the preview stale.
  const changed = () => {
    setPreview(null);
    setError(null);
  };

  const toggleMaster = (m: MasterKind) => {
    changed();
    setMasters((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  };

  const request = () => ({ sourceTenantId: sourceId, targetTenantId: targetId, masters });

  const runPreview = async () => {
    setError(null);
    setPreview(null);
    if (!sourceId) return setError({ message: 'Choose the hospital to copy from.' });
    if (!targetId) return setError({ message: 'Choose the hospital to copy into.' });
    if (sourceId === targetId) {
      return setError({ message: 'The source and target are the same hospital. Choose a different hospital to copy into.' });
    }
    if (masters.length === 0) return setError({ message: 'Choose at least one master to copy.' });
    try {
      setPreview(await previewMutation.mutateAsync(request()));
    } catch (err) {
      setError(apiError(err, 'Could not prepare the preview. Please try again.'));
    }
  };

  const runCopy = async () => {
    if (!preview) return;
    setError(null);
    try {
      const done = await runMutation.mutateAsync({ ...request(), fingerprint: preview.fingerprint });
      setResult(done);
      setPreview(null);
      toast.success(`Masters copied to ${done.target.name}`);
    } catch (err) {
      const e = apiError(err, 'The copy did not go through. Nothing was copied; please try again.');
      // A preview that no longer matches cannot be run; preview again.
      if (e.code === 'PREVIEW_OUT_OF_DATE') setPreview(null);
      setError(e);
    }
  };

  const startAgain = () => {
    setResult(null);
    setPreview(null);
    setError(null);
    setMasters([]);
  };

  const owned = hospitals ?? [];
  const changes = preview ? preview.totals.add + preview.totals.overwrite : 0;
  const selectClass =
    'w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-label text-sm focus:outline-none focus:ring-2 focus:ring-primary/40';

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 animate-fade-in-up">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/owner-home')}
            aria-label="Back"
            className="p-2 rounded-lg hover:bg-surface-container-low transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-on-surface-variant" />
          </button>
          <h1 className="font-headline text-2xl font-extrabold">Copy masters</h1>
        </div>
        <p className="mt-1 font-label text-sm text-on-surface-variant">
          Copy services, tariffs, rooms and roles from one of your hospitals to another. You see every change before
          anything is copied, and nothing is deleted.
        </p>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16" aria-label="Loading your hospitals">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      )}

      {isError && !isLoading && (
        <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-10 text-center">
          <p className="font-label text-sm text-on-surface-variant mb-4">Could not load your hospitals.</p>
          <button
            onClick={() => refetch()}
            className="bg-primary text-on-primary font-label font-bold text-sm px-5 py-2 rounded-xl"
          >
            Try again
          </button>
        </div>
      )}

      {hospitals && owned.length < 2 && (
        <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-12 text-center">
          <Building2 className="mx-auto h-8 w-8 text-on-surface-variant mb-3" />
          <p className="font-label text-sm text-on-surface-variant">
            Copying needs two hospitals. Add another hospital first, then come back to copy your masters into it.
          </p>
          <Link
            href="/select-hospital"
            className="mt-4 inline-flex items-center gap-1.5 font-label text-sm font-bold text-primary hover:underline"
          >
            Go to My Hospitals
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {result && (
        <ResultCard
          result={result}
          onAgain={startAgain}
          onOpen={() => enter(result.target.id, '/hospital/dashboard')}
          opening={enteringId === result.target.id}
        />
      )}

      {hospitals && owned.length >= 2 && !result && (
        <div className="space-y-6">
          {/* 1. Hospitals */}
          <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-6">
            <h2 className="font-headline font-bold mb-4">1. Hospitals</h2>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
              <div>
                <label htmlFor="copy-source" className="block font-label text-sm font-semibold mb-1.5">
                  Copy from
                </label>
                <select
                  id="copy-source"
                  value={sourceId}
                  onChange={(e) => {
                    changed();
                    setSourceId(e.target.value);
                  }}
                  className={selectClass}
                >
                  <option value="">Choose a hospital</option>
                  {owned.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                      {h.hospitalCode ? ` (${h.hospitalCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <ArrowRight className="hidden md:block h-5 w-5 mb-3 text-on-surface-variant" aria-hidden />
              <div>
                <label htmlFor="copy-target" className="block font-label text-sm font-semibold mb-1.5">
                  Copy into
                </label>
                <select
                  id="copy-target"
                  value={targetId}
                  onChange={(e) => {
                    changed();
                    setTargetId(e.target.value);
                  }}
                  className={selectClass}
                >
                  <option value="">Choose a hospital</option>
                  {owned.map((h) => (
                    <option key={h.id} value={h.id} disabled={!h.isActive || h.id === sourceId}>
                      {h.name}
                      {h.hospitalCode ? ` (${h.hospitalCode})` : ''}
                      {!h.isActive ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 2. Masters */}
          <fieldset className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-6">
            <legend className="sr-only">What to copy</legend>
            <h2 className="font-headline font-bold mb-4">2. What to copy</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {MASTERS.map(({ value, label, icon: Icon, body }) => {
                const on = masters.includes(value);
                return (
                  <label
                    key={value}
                    className={cn(
                      'flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors',
                      on ? 'border-primary bg-primary/5' : 'border-outline-variant hover:bg-surface-container-low',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleMaster(value)}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <span className="flex-1">
                      <span className="flex items-center gap-2 font-label text-sm font-bold">
                        <Icon className="h-4 w-4 text-primary" />
                        {label}
                      </span>
                      <span className="block mt-0.5 font-label text-xs text-on-surface-variant">{body}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* 3. Preview */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={runPreview}
              disabled={previewMutation.isPending || runMutation.isPending}
              className="inline-flex items-center gap-2 bg-primary text-on-primary font-label font-bold text-sm px-5 py-2.5 rounded-xl disabled:opacity-60"
            >
              {previewMutation.isPending ? 'Preparing preview…' : preview ? 'Preview again' : 'Preview changes'}
            </button>
            {!preview && !error && !previewMutation.isPending && (
              <p className="font-label text-sm text-on-surface-variant">
                Choose the hospitals and what to copy, then preview the changes. Nothing is copied yet.
              </p>
            )}
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl bg-error-container text-on-error-container px-4 py-3 font-label text-sm">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error.message}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-4 animate-fade-in-up">
              <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-5">
                <h2 className="font-headline font-bold">
                  3. Preview: {preview.source.name} → {preview.target.name}
                </h2>
                <p className="mt-1 font-label text-sm text-on-surface-variant">
                  {changes === 0
                    ? `Nothing to copy: ${preview.target.name} already has everything you chose from ${preview.source.name}.`
                    : `${preview.totals.add} to add and ${preview.totals.overwrite} to overwrite in ${preview.target.name}. Nothing is deleted.`}
                </p>
              </div>

              {preview.sections.map((s) => (
                <SectionCard key={s.master} section={s} preview={preview} />
              ))}

              {changes > 0 && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-low p-4">
                  <button
                    onClick={runCopy}
                    disabled={runMutation.isPending}
                    className="inline-flex items-center gap-2 bg-primary text-on-primary font-label font-bold text-sm px-5 py-2.5 rounded-xl disabled:opacity-60"
                  >
                    {runMutation.isPending ? 'Copying…' : `Copy to ${preview.target.name}`}
                  </button>
                  <p className="font-label text-xs text-on-surface-variant">
                    Copies exactly this preview into {nameOf(targetId) || preview.target.name} and records it in the audit
                    log of both hospitals.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
