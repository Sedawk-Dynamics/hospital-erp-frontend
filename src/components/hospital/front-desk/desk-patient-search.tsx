'use client';

import { useEffect, useId, useState, type RefObject } from 'react';
import { Loader2, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/use-debounce';
import {
  useGlobalPatientSearch,
  useProvisionLocalPatient,
  type GlobalPatientMatch,
} from '@/hooks/use-hospital';
import { patientPickerSubtitle } from '@/components/hospital/patient-picker-label';
import { PatientMatchBadge, PatientPhoto } from '@/components/hospital/patient-match-badge';
import { patientFacts } from '@/lib/patient-match';
import type { DeskPatient } from '@/hooks/use-front-desk';

// The one search box at the top of the desk. Searches every hospital on the
// ERP, as the booking screens do: a patient known elsewhere gets a record here
// (a new MRN, the same person) when the desk picks them.
//
// Arrow keys move through the matches, Enter picks one, Escape closes the list.

export function DeskPatientSearch({
  inputRef,
  onSelect,
  onRegisterNew,
  autoFocus = false,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  onSelect: (patient: DeskPatient) => void;
  /** Offered when nobody matches. */
  onRegisterNew?: () => void;
  autoFocus?: boolean;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const debounced = useDebounce(query.trim(), 250);
  const { data: matches = [], isFetching } = useGlobalPatientSearch(debounced);
  const provision = useProvisionLocalPatient();

  const searching = query.trim().length >= 2;
  const settled = searching && debounced === query.trim() && !isFetching;

  useEffect(() => {
    setActive(0);
  }, [debounced]);

  const pick = async (m: GlobalPatientMatch) => {
    let patient: DeskPatient = {
      id: m.localPatientId ?? '',
      firstName: m.firstName,
      lastName: m.lastName,
      mrn: m.mrn,
      phone: m.phone,
      gender: m.gender,
      dateOfBirth: m.dateOfBirth,
    };
    if (!m.localPatientId) {
      try {
        const p = await provision.mutateAsync(m.sourcePatientId);
        if (!p?.id) throw new Error('no id');
        patient = { ...patient, id: p.id, mrn: p.mrn ?? patient.mrn };
        toast.success(`Added ${m.firstName} to this hospital (MRN ${p.mrn ?? '—'})`);
      } catch {
        toast.error('Could not add this patient to your hospital');
        return;
      }
    }
    setQuery('');
    setOpen(false);
    onSelect(patient);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
      } else if (query) {
        e.preventDefault();
        setQuery('');
      }
      return;
    }
    if (!matches.length || !searching) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % matches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i - 1 + matches.length) % matches.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const m = matches[active] ?? matches[0];
      if (m) void pick(m);
    }
  };

  const showList = open && searching;

  return (
    <div className="relative min-w-0 flex-1">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
      <Input
        ref={inputRef}
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => query && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        placeholder="Search patient by name, phone, MRN or ABHA"
        aria-label="Search patient"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className="h-11 pl-9 pr-24 text-base"
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
        {isFetching || provision.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-on-surface-variant" />
        ) : (
          <kbd className="rounded border border-outline-variant px-1.5 py-0.5 font-label text-[10px] text-on-surface-variant">
            /
          </kbd>
        )}
      </span>

      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label="Matching patients"
          className="absolute z-40 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg"
        >
          {matches.map((m, i) => (
            <button
              key={m.sourcePatientId}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              disabled={provision.isPending}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => void pick(m)}
              className={cn(
                'flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors disabled:opacity-50',
                i === active ? 'bg-accent' : 'hover:bg-accent',
              )}
            >
              <PatientPhoto patient={m} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-medium">{[m.firstName, m.lastName].filter(Boolean).join(' ')}</span>
                  <PatientMatchBadge matchedBy={m.matchedBy} oldMrn={m.matchedOldMrn} />
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {patientPickerSubtitle(m, matches)}
                </span>
                {/* Age, gender and last visit tell two people of one name apart. */}
                <span className="block truncate text-xs text-muted-foreground">
                  {patientFacts(m, { phone: false, lastVisit: m.isLocal })}
                </span>
              </span>
              {!m.isLocal && (
                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                  Add here
                </span>
              )}
            </button>
          ))}

          {settled && matches.length === 0 && (
            <div className="flex items-center justify-between gap-3 px-3 py-3">
              <div className="text-sm text-muted-foreground">
                <p>No patient matches “{query.trim()}”.</p>
                <p className="text-xs">Check the spelling, or try the phone number, MRN or ABHA number.</p>
              </div>
              {onRegisterNew && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setOpen(false);
                    onRegisterNew();
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Register new patient
                </Button>
              )}
            </div>
          )}

          {!settled && matches.length === 0 && (
            <p className="px-3 py-3 text-sm text-muted-foreground">Searching…</p>
          )}
        </div>
      )}
    </div>
  );
}
