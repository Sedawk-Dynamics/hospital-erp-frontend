'use client';

// Shared parameter-grid editor used by:
//   • super-admin Lab Templates builder (full edit)
//   • hospital admin Lab Test edit dialog (full edit when admin role)
//
// Each row in the grid is one ParameterSpec — the schema mirrors
// backend lab.validation.parameterSpecSchema. Validation is light here
// (server re-validates on save); the UI just keeps the shape consistent
// so e.g. a select param always has at least one option.

import { useState } from 'react';
import { GripVertical, Plus, Trash2, ChevronUp, ChevronDown, X as XIcon, Search, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/use-debounce';
import type {
  LabParameterSpec,
  LabParameterInputType,
  LabParameterOption,
} from '@/hooks/use-lab-templates';
import { LabUnitPicker } from './lab-unit-picker';
import { LabUnitGroupPicker } from './lab-unit-group-picker';
import { useLabUnitGroups, findUnitGroupForSymbol } from '@/hooks/use-lab-units';
import { useLoincLabTest, useLoincLabTests } from '@/hooks/use-loinc';

interface LabParameterBuilderProps {
  value: LabParameterSpec[];
  onChange: (next: LabParameterSpec[]) => void;
}

function nextParamId(list: LabParameterSpec[]): string {
  let max = 0;
  for (const p of list) {
    // Take the number at the end of the id, e.g. "p3" -> 3.
    const num = parseInt((p.id ?? '').replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > max) {
      max = num;
    }
  }
  return `p${max + 1}`;
}

function blankParam(id: string = 'p1'): LabParameterSpec {
  return {
    id,
    name: '',
    code: null,
    unit: null,
    unitGroupCode: null,
    refLow: null,
    refHigh: null,
    refRangeText: null,
    decimals: 2,
    group: null,
    inputType: 'number',
    options: null,
    notes: null,
  };
}

// ─────────────────────────────────────────────────────────────
// LOINC parameter search (UI only for now).
// Text input → debounced → dropdown of matching LOINC code + name.
// Data wiring (the actual fetch + onSelect) is added in a later step;
// this renders the shell: input, loading row, empty state, result rows.
// ─────────────────────────────────────────────────────────────
function LoincParameterSearch({
  className,
  value,
  onSelect,
}: {
  className?: string;
  value?: string | null;
  onSelect?: (r: { loincNum: string; name: string }) => void;
}) {
  const [query, setQuery] = useState(value ?? '');
  const [open, setOpen] = useState(false);
  const debounced = useDebounce(query, 300);

  // Placeholder until the fetch is wired. Shape: { loincNum, name }.
  const {data:loincData}=useLoincLabTests(1,10,debounced);
  const results=loincData?.data ?? [];
  const isLoading = false;
  const showDropdown = open && debounced.trim().length > 0;

  return (
    <div className={cn('relative', className)}>
      <div className="relative">
        <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-7 pl-7 text-xs"
          placeholder="LOINC code or name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          // Delay close so a click on a result registers before blur.
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-lg border bg-popover shadow-md">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching…
            </div>
          ) : results.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No LOINC matches.
            </div>
          ) : (
            results?.map((r) => (
              <button
                key={r.loincNum}
                type="button"
                className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-surface-container-low"
                onClick={() => {
                  onSelect?.({
                    loincNum: r.loincNum,
                    name: r.displayName ?? r.longCommonName ?? r.loincNum,
                  });
                  setQuery(r.loincNum);
                  setOpen(false);
                }}
              >
                <span className="font-mono text-[11px] font-medium text-primary bg-primary/10 rounded px-1.5 py-0.5">
                  {r.loincNum}
                </span>
                <span className="text-xs text-foreground">{r.displayName}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function LabParameterBuilder({ value, onChange }: LabParameterBuilderProps) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const unitGroupsQuery = useLabUnitGroups();

  const update = (idx: number, patch: Partial<LabParameterSpec>) => {
    onChange(value.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  // When the user picks a unit before picking a group, auto-fill the group
  // so the next-time dropdown filter shows the right set. The unit picker
  // already allows custom units that don't map to any group; we just leave
  // unitGroupCode unset for those.
  const updateUnit = (idx: number, next: string | null) => {
    const patch: Partial<LabParameterSpec> = { unit: next };
    const current = value[idx];
    if (next && !current.unitGroupCode) {
      const hit = findUnitGroupForSymbol(unitGroupsQuery.data, next);
      if (hit) patch.unitGroupCode = hit.group.code;
    }
    if (!next && current.unitGroupCode) {
      // Don't clear the group automatically — the user might want to swap
      // units within the same group.
    }
    update(idx, patch);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  };

  const remove = (idx: number) => {
    const next = value.filter((_, i) => i !== idx);
    onChange(next.length ? next : [blankParam('p1')]);
    if (expandedIdx === idx) setExpandedIdx(null);
  };

  const add = () => {
    onChange([...value, blankParam(nextParamId(value))]);
    setExpandedIdx(value.length);
  };

  const setInputType = (idx: number, t: LabParameterInputType) => {
    const patch: Partial<LabParameterSpec> = { inputType: t };
    if (t === 'select' && !value[idx].options?.length) {
      patch.options = [{ value: '', label: '' }];
    }
    if (t === 'number' && value[idx].decimals == null) {
      patch.decimals = 2;
    }
    update(idx, patch);
  };

  const setOptions = (idx: number, options: LabParameterOption[]) => {
    update(idx, { options });
  };

  return (
    <div className="rounded-lg border bg-card">
      <div className="grid grid-cols-12 gap-1 px-3 py-2 bg-surface-container-low border-b text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
        <div className="col-span-1"></div>
        <div className="col-span-1">Parameter name</div>
        <div className="col-span-3">Loinc Code</div>
        <div className="col-span-2">Unit group</div>
        <div className="col-span-1">Unit</div>
        <div className="col-span-2">Reference range</div>
        <div className="col-span-1">Type</div>
        <div className="col-span-1 text-right">Actions</div>
      </div>

      {value.length === 0 ? (
        <div className="px-3 py-8 text-center text-sm text-muted-foreground">
          No parameters yet. Add one to start building this report.
        </div>
      ) : (
        value.map((p, idx) => {
          const expanded = expandedIdx === idx;
          return (
            <div key={p.id} className={cn('border-b last:border-b-0', expanded && 'bg-surface-container-lowest')}>
              <div className="grid grid-cols-12 gap-1 px-3 py-2 items-center">
                <div className="col-span-1 flex items-center gap-0.5 text-muted-foreground">
                  <span className="text-[10px] font-mono tabular-nums">{idx + 1}.</span>
                  <GripVertical className="h-3.5 w-3.5" />
                </div>
                <Input
                  className="col-span-1 h-7 text-xs"
                  placeholder="e.g. Hemoglobin"
                  value={p.name}
                  onChange={(e) => update(idx, { name: e.target.value })}
                />
                <LoincParameterSearch
                  className="col-span-3"
                  value={p.loincCode}
                  onSelect={(r) =>
                    update(idx, {
                      loincCode: r.loincNum,
                      loincDisplayName: r.name,
                      name: p.name || r.name,
                    })
                  }
                />
                <LabUnitGroupPicker
                  className="col-span-2"
                  value={p.unitGroupCode}
                  onChange={(code) => update(idx, { unitGroupCode: code })}
                />
                <LabUnitPicker
                  className="col-span-1"
                  value={p.unit}
                  unitGroupCode={p.unitGroupCode}
                  onChange={(next) => updateUnit(idx, next)}
                />
                <div className="col-span-2 flex items-center gap-1">
                  {p.inputType === 'number' ? (
                    <>
                      <Input
                        className="h-7 text-xs"
                        placeholder="Low"
                        type="number"
                        step="any"
                        value={p.refLow ?? ''}
                        onChange={(e) => update(idx, { refLow: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                      <span className="text-muted-foreground text-xs">–</span>
                      <Input
                        className="h-7 text-xs"
                        placeholder="High"
                        type="number"
                        step="any"
                        value={p.refHigh ?? ''}
                        onChange={(e) => update(idx, { refHigh: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                    </>
                  ) : (
                    <Input
                      className="h-7 text-xs"
                      placeholder='e.g. "Negative", "<1:80"'
                      value={p.refRangeText ?? ''}
                      onChange={(e) => update(idx, { refRangeText: e.target.value || null })}
                    />
                  )}
                </div>
                <select
                  className="col-span-1 h-7 rounded-lg border border-input bg-transparent px-1 text-xs"
                  value={p.inputType}
                  onChange={(e) => setInputType(idx, e.target.value as LabParameterInputType)}
                  title="Input type"
                >
                  <option value="number">Number</option>
                  <option value="text">Text</option>
                  <option value="select">Select</option>
                </select>
                <div className="col-span-1 flex items-center justify-end gap-0.5">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    className="h-6 w-6 text-muted-foreground"
                    title="Move up"
                  >
                    <ChevronUp className="h-3 w-3" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => move(idx, 1)}
                    disabled={idx === value.length - 1}
                    className="h-6 w-6 text-muted-foreground"
                    title="Move down"
                  >
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setExpandedIdx(expanded ? null : idx)}
                    className="h-6 w-6 text-muted-foreground"
                    title={expanded ? 'Collapse' : 'More'}
                  >
                    <span className="text-[10px] font-bold">{expanded ? '−' : '⋯'}</span>
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => remove(idx)}
                    className="h-6 w-6 text-destructive hover:text-destructive"
                    title="Remove parameter"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>

              {expanded && (
                <div className="px-3 pb-3 pt-1 grid grid-cols-12 gap-2 text-xs">
                  <div className="col-span-3">
                    <label className="text-[10px] uppercase font-semibold text-muted-foreground">Section</label>
                    <Input
                      className="h-7 text-xs"
                      placeholder="e.g. RBC Indices"
                      value={p.group ?? ''}
                      onChange={(e) => update(idx, { group: e.target.value || null })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[10px] uppercase font-semibold text-muted-foreground">Code</label>
                    <Input
                      className="h-7 text-xs"
                      placeholder="HGB"
                      value={p.code ?? ''}
                      onChange={(e) => update(idx, { code: e.target.value || null })}
                    />
                  </div>
                  {p.inputType === 'number' && (
                    <div className="col-span-1">
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">Decimals</label>
                      <Input
                        className="h-7 text-xs"
                        type="number"
                        min={0}
                        max={4}
                        value={p.decimals ?? 2}
                        onChange={(e) => update(idx, { decimals: Number(e.target.value) || 0 })}
                      />
                    </div>
                  )}
                  <div className="col-span-6">
                    <label className="text-[10px] uppercase font-semibold text-muted-foreground">Notes / footnote (printed below the parameter on the report)</label>
                    <Input
                      className="h-7 text-xs"
                      placeholder="e.g. Male 13.0-17.0, Female 12.0-15.5"
                      value={p.notes ?? ''}
                      onChange={(e) => update(idx, { notes: e.target.value || null })}
                    />
                  </div>

                  {p.inputType === 'select' && (
                    <div className="col-span-12">
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">Allowed options</label>
                      <div className="space-y-1">
                        {(p.options ?? []).map((o, oi) => (
                          <div key={oi} className="grid grid-cols-12 gap-1">
                            <Input
                              className="col-span-3 h-7 text-xs"
                              placeholder="value (snake_case)"
                              value={o.value}
                              onChange={(e) => {
                                const next = [...(p.options ?? [])];
                                next[oi] = { ...o, value: e.target.value };
                                setOptions(idx, next);
                              }}
                            />
                            <Input
                              className="col-span-8 h-7 text-xs"
                              placeholder='display label (e.g. "Non-reactive")'
                              value={o.label}
                              onChange={(e) => {
                                const next = [...(p.options ?? [])];
                                next[oi] = { ...o, label: e.target.value };
                                setOptions(idx, next);
                              }}
                            />
                            <Button
                              size="icon"
                              variant="ghost"
                              className="col-span-1 h-7 w-7 text-muted-foreground"
                              onClick={() => setOptions(idx, (p.options ?? []).filter((_, i) => i !== oi))}
                              title="Remove option"
                            >
                              <XIcon className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="gap-1 text-xs h-7"
                          onClick={() => setOptions(idx, [...(p.options ?? []), { value: '', label: '' }])}
                        >
                          <Plus className="h-3 w-3" />
                          Add option
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      <div className="px-3 py-2 border-t bg-surface-container-low">
        <Button size="sm" variant="ghost" onClick={add} className="gap-1 text-xs">
          <Plus className="h-3 w-3" />
          Add parameter
        </Button>
      </div>
    </div>
  );
}

export { blankParam as createBlankLabParameter };
