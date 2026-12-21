'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ClipboardSignature, Delete, Plus, Stethoscope, Trash, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { specialtyLabel } from '@/lib/constants/specialities/doctor-specialties';
import {
  SPECIALTY_FIELDS,
  SPECIALTY_CATEGORY_LABELS,
  type SpecialtyField,
} from '@/lib/constants/specialities';
import { SPECIALTY_COMPUTE, TABLE_CELL_COMPUTE, FIELD_ALERT } from '@/lib/constants/specialities/compute';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSaveSpecialityData, useSpecialityData } from '@/hooks/use-speciality';
import { toast } from 'sonner';

interface SpecialityInputsProps {
  speciality: string;
  visitId: string | undefined;
}

export function SpecialityInputs({ speciality, visitId }: SpecialityInputsProps) {
  const [open, setOpen] = useState(true);
  const [activeCat, setActiveCat] = useState('');
  const specialityData = useSpecialityData(visitId);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const setValue = (key: string, v: unknown) =>
    setValues((prev) => ({ ...prev, [key]: v }));
  const categories = SPECIALTY_FIELDS[speciality];
  const categoryLabels = SPECIALTY_CATEGORY_LABELS[speciality] ?? {};
  const categoryKeys = categories ? Object.keys(categories) : [];
  const active = activeCat || categoryKeys[0];
  const activeGroups = categories?.[active] ?? [];

  // High suicide-risk flag (psychiatry): C-SSRS = High Risk, OR PHQ-9 Q9 ≥ 2.
  // Derived during render so it tracks `values` with no extra state/effect.
  const highSuicideRisk =
    String(values.cssrs ?? '').includes('High Risk') ||
    Number(String(values.phqSelfHarm ?? '').trim().charAt(0)) >= 2;

  const save = useSaveSpecialityData();
  const handleSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!visitId) return; // no visit yet — nothing to attach to
    try {
      save.mutate({ visitId, speciality, data: values }, { onSuccess: () => toast.success('Speciality Data Added') });
    } catch (error) {
      toast.error('error in adding the speciality data');
    }
  };

  const fetchData = specialityData?.data?.data as Record<string, unknown> | undefined;
  const specialityDataFetched = useRef(false);

  useEffect(() => {
    if (!specialityDataFetched.current && fetchData) {
      setValues(fetchData);
      specialityDataFetched.current = true;
    }
  }, [fetchData]);


  useEffect(() => {
    const specialityCalculated = SPECIALTY_COMPUTE[speciality];
    const update: Record<string, unknown> = {};

    for (const a of Object.keys(specialityCalculated ?? {})) {
      update[a] = specialityCalculated[a](values);
    }
    // Compare by unwrapped value, not reference: a compute may return a fresh
    // { value, unit } object each run, which would never === the stored one and
    // would loop setValues forever.
    const unwrapVal = (x: unknown) =>
      x && typeof x === 'object' && 'value' in x ? (x as { value: unknown }).value : x;
    const changed = Object.keys(update).some((a) => unwrapVal(values[a]) !== unwrapVal(update[a]));
    if (changed) setValues((prev) => ({ ...prev, ...update }));
  }, [values, speciality])

  return (
    <div className="overflow-hidden rounded-xl border border-emerald-200 bg-primary/5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-emerald-100/20"
      >
        <Stethoscope className="h-4 w-4 text-emerald-600" />
        <div className="flex-1">
          <h3 className="text-sm font-medium leading-tight">
            Speciality Consultation
            <span className="ml-2 font-normal text-muted-foreground">· {specialtyLabel(speciality)}</span>
          </h3>
        </div>
        <ChevronDown
          className={cn(
            'h-4 w-4 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
        />
      </div>

      {open && (
        <div className="border-t border-emerald-200 px-4 py-4">
          {categoryKeys.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No specialty inputs configured yet.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Categories — pick one to add its inputs
              </p>
              <div
                className="grid gap-2"
                style={{ gridTemplateColumns: `repeat(${categoryKeys.length}, minmax(0, 1fr))` }}
              >
                {categoryKeys.map((catKey) => {
                  const isActive = catKey === active;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => setActiveCat(catKey)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors',
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card text-muted-foreground hover:bg-muted/50',
                      )}
                    >
                      {categoryLabels[catKey] ?? catKey}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {highSuicideRisk && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-lg border-2 border-destructive bg-destructive/10 px-4 py-3"
            >
              <X className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-destructive">High Suicide Risk Flagged</p>
                <p className="text-xs leading-relaxed text-destructive/90">
                  Initiate continuous 1:1 observation, remove ligature/means, alert Nominated
                  Representative &amp; Consultant Psychiatrist immediately (note: Suicide
                  decriminalized under MHCA 2017 Sec 115).
                </p>
              </div>
            </div>
          )}

          {activeGroups.map((group, gi) => {
            // Plain checkboxes (no nested fields) get their own grid: one column per checkbox.
            const plainCheckboxes = group.inputs.filter(
              (f) => f.type === 'checkbox' && !(f.fields && f.fields.length > 0),
            );
            const otherInputs = group.inputs.filter((f) => !plainCheckboxes.includes(f));
            return (
              <div key={gi} className="mt-5 space-y-3">
                {group.heading && (
                  <h4 className="border-b border-emerald-200 pb-1.5 text-xs font-bold uppercase tracking-wide text-black">
                    {group.heading}
                  </h4>
                )}
                {otherInputs.length > 0 && (
                  <div
                    className="grid grid-cols-1 gap-3 sm:grid-cols-(--sp-cols)"
                    style={{
                      ['--sp-cols' as string]: `repeat(${Math.min(otherInputs.length, 4)}, minmax(0, 1fr))`,
                    }}
                  >
                    {otherInputs.map((field) => (
                      <SpecialtyFieldInput
                        key={field.key}
                        field={field}
                        values={values}
                        setValue={setValue}
                      />
                    ))}
                  </div>
                )}
                {plainCheckboxes.length > 0 && (
                  <div
                    className="grid gap-3"
                    style={{
                      gridTemplateColumns: `repeat(${plainCheckboxes.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {plainCheckboxes.map((field) => (
                      <SpecialtyFieldInput
                        key={field.key}
                        field={field}
                        values={values}
                        setValue={setValue}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {categoryKeys.length > 0 && (
            <div className="mt-6 flex justify-end border-t border-emerald-200 pt-4">
              <Button
                type="button"
                size="sm"
                className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={!visitId || save.isPending}
                onClick={handleSave}
              >
                {save.isPending ? 'Saving…' : 'Save specialty details'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}






type FieldProps = {
  field: SpecialtyField;
  values: Record<string, unknown>;
  setValue: (key: string, v: unknown) => void;
};

function SpecialtyFieldInput({ field, values, setValue }: FieldProps) {
  const value = values[field.key];

  // Conditional visibility: hide the field unless the source field matches.
  // Works for a `select` source (string) or a `multiselect` source (array).
  if (field.visibleWhen) {
    const src = values[field.visibleWhen.field];
    const wanted = Array.isArray(field.visibleWhen.equals)
      ? field.visibleWhen.equals
      : [field.visibleWhen.equals];
    const srcValues = Array.isArray(src) ? src : [src];
    if (!wanted.some((w) => srcValues.includes(w))) return null;
  }

  // 1. Checkbox — inline label + (optional) nested fields.
  // Only checkboxes WITH nested fields span the full row; plain ones sit in the grid.
  if (field.type === 'checkbox') {
    const hasNested = Boolean(field.fields && field.fields.length > 0);
    const cbAlert = FIELD_ALERT[field.key]?.(
      field.unit ? (value as { value?: unknown } | undefined)?.value : value,
      values,
    );
    return (
      <div
        className={cn(
          'space-y-2',
          hasNested && 'col-span-full rounded-lg border bg-card p-3',
        )}
      >
        <label className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={Boolean(value)}
            onChange={(e) => setValue(field.key, field.unit ? { value: e.target.checked, unit: field.unit } : e.target.checked)} />
          {field.label}
        </label>
        {field.description && (
          <p className="ml-6 text-[11px] leading-snug text-muted-foreground/80">
            {field.description}
          </p>
        )}
        {field.fields && field.fields.length > 0 && Boolean(value) && (
          <div className="ml-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {field.fields.map((sub) => (
              <SpecialtyFieldInput key={sub.key} field={sub} values={values} setValue={setValue} />
            ))}
          </div>
        )}
        {cbAlert && (
          <p
            className={cn(
              'mt-0.5 rounded-md border px-2 py-1 text-[11px] font-medium leading-snug',
              cbAlert.tone === 'green' && 'border-emerald-300 bg-emerald-50 text-emerald-700',
              cbAlert.tone === 'amber' && 'border-amber-300 bg-amber-50 text-amber-700',
              cbAlert.tone === 'red' && 'border-destructive bg-destructive/10 text-destructive',
              cbAlert.tone === 'muted' && 'border-border bg-muted text-muted-foreground',
              cbAlert.tone === 'blue' && 'border-blue-300 bg-blue-50 text-blue-700',
            )}
          >
            {cbAlert.text}
          </p>
        )}
      </div>
    );
  }

  // 2. Table — a log of rows; each row = one value per column. User adds rows.
  if (field.type === 'table') {
    const cols = field.columns ?? [];
    const fixedRows = field.rows ?? [];
    const isFixedRows = fixedRows.length > 0;
    const rowList = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
    const rows = isFixedRows
      ? fixedRows.map((_, index) => rowList[index] ?? {})
      : rowList.length > 0
        ? rowList
        : [{}];

    const updateCell = (ri: number, colKey: string, v: unknown) => {
      const next = rows.map((r, i) => (i === ri ? { ...r, [colKey]: v } : r));
      setValue(field.key, next);
    };
    const addRow = () => setValue(field.key, [...rows, {}]);
    const removeRow = (ri: number) =>
      setValue(field.key, rows.filter((_, i) => i !== ri));

    return (
      <div className="col-span-full space-y-2">
        <Label className="text-xs text-muted-foreground">{field.label}</Label>

        {rows.map((row, ri) => (
          <div key={ri} className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-2">
            {isFixedRows && (
              <div className="grid min-w-40 flex-1 gap-1">
                <div className="flex min-h-8 items-center rounded-md border bg-muted px-2 py-1 text-xs">
                  {fixedRows[ri]}
                </div>
              </div>
            )}
            {cols.map((c) => {
              // Per-column conditional visibility, evaluated against THIS row's cells.
              if (c.visibleWhen) {
                const src = row[c.visibleWhen.field];
                const wanted = Array.isArray(c.visibleWhen.equals)
                  ? c.visibleWhen.equals
                  : [c.visibleWhen.equals];
                if (!wanted.includes(src as string)) return null;
              }
              return (
                <div key={c.key} className="grid min-w-40 flex-1 gap-1">
                  <Label className="text-[11px] text-muted-foreground">{c.label}</Label>
                  {c.auto && TABLE_CELL_COMPUTE[c.key] ? (
                    (() => {
                      const { text, tone } = TABLE_CELL_COMPUTE[c.key](row, values);
                      return (
                        <div
                          className={cn(
                            'flex min-h-8 items-center rounded-md border px-2 py-1 text-xs font-medium leading-snug',
                            tone === 'green' && 'border-emerald-300 bg-emerald-50 text-emerald-700',
                            tone === 'amber' && 'border-amber-300 bg-amber-50 text-amber-700',
                            tone === 'red' && 'border-destructive bg-destructive/10 text-destructive',
                            tone === 'muted' && 'border-border bg-muted text-muted-foreground',
                            tone === 'blue' && 'border-blue-300 bg-blue-50 text-blue-700',
                          )}
                        >
                          {text}
                        </div>
                      );
                    })()
                  ) : c.type === 'select' ? (
                    <Select
                      value={(row[c.key] as string) || undefined}
                      onValueChange={(v) => updateCell(ri, c.key, v)}
                    >
                      <SelectTrigger className="h-8 w-full">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {(c.options ?? []).map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : c.type === 'checkbox' ? (
                    <label className="flex items-center h-8 ">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={Boolean(row[c.key])}
                        onChange={(e) => updateCell(ri, c.key, e.target.checked)}
                      />
                    </label>
                  ) : c.type === 'multiselect' ? (
                    <div className="flex flex-wrap gap-2 py-1">
                      {(c.options ?? []).map((o) => {
                        const selected = Array.isArray(row[c.key]) ? (row[c.key] as string[]) : [];
                        return (
                          <label key={o} className="cursor-pointer">
                            <input
                              type="checkbox"
                              className="peer sr-only"
                              checked={selected.includes(o)}
                              onChange={(e) =>
                                updateCell(
                                  ri,
                                  c.key,
                                  e.target.checked
                                    ? [...selected, o]
                                    : selected.filter((x) => x !== o),
                                )
                              }
                            />
                            <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-primary/10 peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground">
                              {o}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ) : c.type === 'textarea' ? (
                    <Textarea
                      rows={3}
                      value={(row[c.key] as string) ?? ''}
                      onChange={(e) => updateCell(ri, c.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      type={c.type === 'number' ? 'number' : c.type === 'datetime' ? 'datetime-local' : 'text'}
                      className="h-8"
                      value={
                        ((c.unit && row[c.key] && typeof row[c.key] === 'object'
                          ? (row[c.key] as { value?: string | number }).value
                          : (row[c.key] as string | number)) ?? '')
                      }
                      onChange={(e) =>
                        updateCell(ri, c.key, c.unit ? { value: e.target.value, unit: c.unit } : e.target.value)
                      }
                    />
                  )}
                </div>
              );
            })}
            {!isFixedRows && rows.length > 1 && (
              <button
                type="button"
                onClick={() => removeRow(ri)}
                className="mb-1.5 text-muted-foreground transition-colors hover:text-destructive"
                aria-label="Remove row"
              >
                <Trash className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        {!isFixedRows && (
          <Button type="button" variant="outline" size="sm" onClick={addRow} className="gap-1">
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        )}
      </div>
    );
  }

  const control =
    field.type === 'textarea' ? (
      <Textarea
        rows={3}
        readOnly={field.auto}
        className={cn('bg-background', field.auto && 'bg-muted cursor-not-allowed')}
        value={(value as string) ?? ''}
        onChange={(e) => setValue(field.key, e.target.value)}
      />
    ) : field.type === 'select' ? (
      <Select value={(value as string) || undefined} onValueChange={(v) => setValue(field.key, v)}>
        <SelectTrigger className="h-8 w-full bg-background">
          <SelectValue placeholder="Select" />
        </SelectTrigger>
        <SelectContent className="w-auto min-w-[var(--anchor-width)] max-w-[480px]">
          {(field.options ?? []).map((o) => (
            <SelectItem key={o} value={o} className="whitespace-normal">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : field.type === 'multiselect' ? (
      <div className="flex flex-wrap gap-2">
        {(field.options ?? []).map((o) => {
          const selected = Array.isArray(value) ? (value as string[]) : [];
          return (
            <label key={o} className="cursor-pointer">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={selected.includes(o)}
                onChange={(e) =>
                  setValue(
                    field.key,
                    e.target.checked ? [...selected, o] : selected.filter((x) => x !== o),
                  )
                }
              />
              <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-primary/10 peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground">
                {o}
              </span>
            </label>
          );
        })}
      </div>
    ) : (
      <Input
        type={
          field.type === 'number' ? 'number' : field.type === 'datetime' ? 'datetime-local' : 'text'
        }
        readOnly={field.auto}
        min={field.type === 'number' ? field.min : undefined}
        max={field.type === 'number' ? field.max : undefined}
        className={cn('h-8 bg-background', field.auto && 'bg-muted cursor-not-allowed')}
        value={
          (field.unit
            ? (value as { value?: string | number } | undefined)?.value
            : (value as string | number)) ?? ''
        }
        onChange={(e) => {
          let val = e.target.value;
          // Clamp numbers to the field's min/max so out-of-range values can't be entered.
          if (field.type === 'number' && val !== '') {
            const num = Number(val);
            if (!Number.isNaN(num)) {
              if (field.max !== undefined && num > field.max) val = String(field.max);
              if (field.min !== undefined && num < field.min) val = String(field.min);
            }
          }
          setValue(field.key, field.unit ? { value: val, unit: field.unit } : val);
        }}
      />
    );

  const alert = FIELD_ALERT[field.key]?.(
    field.unit ? (value as { value?: unknown } | undefined)?.value : value,
    values,
  );

  return (
    <div
      className={cn(
        'grid gap-1',
        (field.type === 'multiselect' ||
          field.type === 'textarea' ||
          field.type === 'skeleton') &&
        'col-span-full',
      )}
    >
      <Label className="text-xs text-muted-foreground">
        {field.label}
        {field.unit ? ` (${field.unit})` : ''}
      </Label>
      {field.description && (
        <p className="text-[11px] leading-snug text-muted-foreground/80">{field.description}</p>
      )}
      {control}
      {alert && (
        <p
          className={cn(
            'mt-0.5 rounded-md border px-2 py-1 text-[11px] font-medium leading-snug',
            alert.tone === 'green' && 'border-emerald-300 bg-emerald-50 text-emerald-700',
            alert.tone === 'amber' && 'border-amber-300 bg-amber-50 text-amber-700',
            alert.tone === 'red' && 'border-destructive bg-destructive/10 text-destructive',
            alert.tone === 'muted' && 'border-border bg-muted text-muted-foreground',
            alert.tone === 'blue' && 'border-blue-300 bg-blue-50 text-blue-700',
          )}
        >
          {alert.text}
        </p>
      )}
    </div>
  );
}





