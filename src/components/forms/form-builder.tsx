'use client';

// Drag-free form builder. Field palette on the left, ordered field list in
// the middle, selected-field property panel on the right. Clicking a field
// type in the palette appends a new field to the canvas with sensible
// defaults; selecting a row reveals its property editor.
//
// Submit calls `onSave` with the full FormSchema + name/category. The parent
// page (super-admin or hospital admin) owns the actual mutation call.

import { useEffect, useMemo, useState } from 'react';
import { formStatus, FORM_STATUS_CLASS, type FormStatus } from './form-status';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  ChevronsDown,
  Circle,
  Clock,
  Copy,
  Eye,
  Hash,
  Layers,
  Ruler,
  ListChecks,
  Minus,
  Plus,
  Save,
  Send,
  Signature,
  Undo2,
  TextCursorInput,
  Timer,
  ToggleLeft,
  Trash2,
  Type,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumberInput } from '@/components/ui/number-input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  COMMON_FIELD_UNITS,
  DURATION_UNITS,
  FORM_CATEGORIES,
  PATIENT_AUTOFILL_FIELDS,
  type DurationUnit,
  type FormCategory,
  type FormField,
  type FormFieldType,
  type FormSchema,
  type PatientAutofillKey,
} from '@/hooks/use-forms';
import { FormRenderer } from './form-renderer';

// ─── helpers ───────────────────────────────────────────────────

function uid() {
  // Crypto.randomUUID isn't safe to call during SSR; the builder is 'use client'
  // so we're fine.
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `f-${Math.random().toString(36).slice(2, 11)}`;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || `field_${Math.random().toString(36).slice(2, 6)}`;
}

const FIELD_PALETTE: { type: FormFieldType; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { type: 'text', label: 'Text', Icon: Type },
  { type: 'textarea', label: 'Textarea', Icon: AlignLeft },
  { type: 'number', label: 'Number', Icon: Hash },
  // The measurement counterpart of Number. It exists as its own palette entry
  // because the unit was previously only a property of Number — invisible
  // unless you already knew to look for it, so every field built by hand came
  // out unitless while the seeded templates were full of mL and mmHg.
  { type: 'number_unit', label: 'Numeric + unit', Icon: Ruler },
  { type: 'date', label: 'Date', Icon: Calendar },
  { type: 'datetime', label: 'Date & time', Icon: CalendarClock },
  { type: 'time', label: 'Time only', Icon: Clock },
  { type: 'select', label: 'Dropdown', Icon: ChevronsDown },
  { type: 'multiselect', label: 'Multi-select', Icon: ListChecks },
  { type: 'radio', label: 'Radio', Icon: Circle },
  { type: 'checkbox', label: 'Checkbox', Icon: CheckSquare },
  { type: 'yesno', label: 'Yes / No', Icon: ToggleLeft },
  { type: 'text_duration', label: 'Text + duration', Icon: Timer },
  { type: 'number_date', label: 'Number + date', Icon: CalendarRange },
  { type: 'signature', label: 'Signature', Icon: Signature },
  { type: 'section', label: 'Section', Icon: Layers },
  { type: 'divider', label: 'Divider', Icon: Minus },
];

/** One datalist shared by every unit input in the builder. */
const UNIT_DATALIST_ID = 'form-builder-common-units';

function defaultFieldFor(type: FormFieldType, existingKeys: Set<string>): FormField {
  const baseKey = type === 'section' ? 'section' : type === 'divider' ? 'divider' : type;
  let key = baseKey;
  let n = 1;
  while (existingKeys.has(key)) {
    n += 1;
    key = `${baseKey}_${n}`;
  }
  const base = {
    id: uid(),
    key,
    label: type === 'section' ? 'Section heading' : type === 'divider' ? 'Divider' : 'Untitled',
    required: false,
    width: 'full' as const,
  };
  switch (type) {
    case 'select':
    case 'radio':
      return { ...base, type, options: [{ value: 'option_1', label: 'Option 1' }] };
    case 'multiselect':
      return { ...base, type, options: [{ value: 'option_1', label: 'Option 1' }] };
    case 'number':
      return { ...base, type, step: 1 };
    // Seeded with the commonest clinical unit rather than blank: the unit is
    // required, so an empty one is a save error waiting to happen, and a
    // wrong-but-present default is one click to correct.
    case 'number_unit':
      return { ...base, type, step: 1, unit: 'kg' };
    case 'number_date':
      return { ...base, type, step: 1, dateLabel: 'on' };
    case 'yesno':
      return { ...base, type, yesLabel: 'Yes', noLabel: 'No' };
    case 'text_duration':
      return { ...base, type, defaultDurationUnit: 'days' as const };
    case 'textarea':
      return { ...base, type, rows: 3 };
    // A signature box is there to be signed.
    case 'signature':
      return { ...base, type, label: 'Signature', required: true };
    default:
      return { ...base, type };
  }
}

// ─── builder ───────────────────────────────────────────────────

export interface FormBuilderInitial {
  name?: string;
  description?: string;
  category?: FormCategory;
  schema?: FormSchema;
  isPublished?: boolean;
}

interface FormBuilderProps {
  initial?: FormBuilderInitial;
  isSaving?: boolean;
  onSave: (payload: {
    name: string;
    description?: string | null;
    category: FormCategory;
    schema: FormSchema;
    isPublished: boolean;
  }) => void | Promise<void>;
  // Distinguishes "Publish" semantics: super-admin templates default to draft;
  // hospital forms default to published.
  publishLabelMode?: 'template' | 'hospital';
  /**
   * Gap 304 — hospital forms keep a draft separate from the version nurses
   * see. When given, the publish checkbox is replaced by the server-derived
   * status and explicit Save draft / Publish / Discard actions. `initial`
   * should then carry the draft schema when one exists.
   */
  publication?: FormPublicationControls;
}

export interface FormPublicationControls {
  /** Status from the API — the same one the forms list shows. */
  status: FormStatus;
  /** Version nurses currently fill; null until first published. */
  publishedVersion: number | null;
  hasUnpublishedChanges: boolean;
  /** Save the current editor state and publish it in one step. */
  onPublish: (payload: FormBuilderSavePayload) => void | Promise<void>;
  onDiscardDraft?: () => void | Promise<void>;
  isPublishing?: boolean;
  isDiscarding?: boolean;
  /** Archived forms are read-only. */
  disabled?: boolean;
}

export type FormBuilderSavePayload = Parameters<FormBuilderProps['onSave']>[0];

export function FormBuilder({
  initial,
  onSave,
  isSaving = false,
  publishLabelMode = 'hospital',
  publication,
}: FormBuilderProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState<FormCategory>(initial?.category ?? 'other');
  const [isPublished, setIsPublished] = useState<boolean>(
    initial?.isPublished ?? (publishLabelMode === 'hospital'),
  );
  const [fields, setFields] = useState<FormField[]>(initial?.schema?.fields ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Re-hydrate when parent swaps the initial payload (loading async).
  useEffect(() => {
    if (initial) {
      setName(initial.name ?? '');
      setDescription(initial.description ?? '');
      setCategory(initial.category ?? 'other');
      setIsPublished(initial.isPublished ?? (publishLabelMode === 'hospital'));
      setFields(initial.schema?.fields ?? []);
    }
  }, [initial, publishLabelMode]);

  // Gap 304: live status comes from the saved record (`initial`); local edits
  // are "pending" until saved.
  const savedPublished = initial?.isPublished ?? false;
  const hasUnsavedEdits =
    !!initial &&
    (name !== (initial.name ?? '') ||
      description !== (initial.description ?? '') ||
      category !== (initial.category ?? 'other') ||
      isPublished !== (initial.isPublished ?? (publishLabelMode === 'hospital')) ||
      JSON.stringify(fields) !== JSON.stringify(initial.schema?.fields ?? []));
  const liveStatus = formStatus({ isPublished: savedPublished }, hasUnsavedEdits);

  const selected = useMemo(() => fields.find((f) => f.id === selectedId) ?? null, [fields, selectedId]);
  const usedKeys = useMemo(() => new Set(fields.map((f) => f.key)), [fields]);

  function addField(type: FormFieldType) {
    const f = defaultFieldFor(type, usedKeys);
    setFields((prev) => [...prev, f]);
    setSelectedId(f.id);
  }

  function updateField(id: string, patch: Partial<FormField>) {
    setFields((prev) => prev.map((f) => (f.id === id ? ({ ...f, ...patch } as FormField) : f)));
  }

  function deleteField(id: string) {
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  function duplicateField(id: string) {
    const idx = fields.findIndex((f) => f.id === id);
    if (idx < 0) return;
    const orig = fields[idx];
    const clone: FormField = { ...orig, id: uid(), key: defaultFieldFor(orig.type, usedKeys).key };
    setFields((prev) => [...prev.slice(0, idx + 1), clone, ...prev.slice(idx + 1)]);
    setSelectedId(clone.id);
  }

  function moveField(id: string, direction: -1 | 1) {
    setFields((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  function buildPayload(): FormBuilderSavePayload | null {
    if (!name.trim()) {
      // Defer toast wiring to parent; just bail.
      alert('Please give the form a name');
      return null;
    }
    return {
      name: name.trim(),
      description: description.trim() || null,
      category,
      schema: { fields, version: initial?.schema?.version ?? 1 },
      isPublished,
    };
  }

  function handleSave() {
    const payload = buildPayload();
    if (payload) onSave(payload);
  }

  function handlePublish() {
    const payload = buildPayload();
    if (payload && publication) publication.onPublish(payload);
  }

  // Only the field schema is versioned. Nothing to publish when the live
  // version already matches the editor's fields.
  const fieldsDirty =
    !!initial && JSON.stringify(fields) !== JSON.stringify(initial.schema?.fields ?? []);
  const canPublish =
    !!publication &&
    !publication.disabled &&
    (publication.publishedVersion == null || publication.hasUnpublishedChanges || fieldsDirty);
  const busy = isSaving || !!publication?.isPublishing || !!publication?.isDiscarding;

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <Label className="text-xs font-medium">Name *</Label>
            <Input
              className="mt-1"
              placeholder="e.g. Admission Assessment"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <Label className="text-xs font-medium">Category</Label>
            <Select value={category} onValueChange={(v) => setCategory((v as FormCategory) ?? 'other')}>
              <SelectTrigger className="mt-1 w-full">
                <SelectValue placeholder="Select…">
                  {(val) => FORM_CATEGORIES.find((c) => c.value === val)?.label ?? val}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {FORM_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {publication ? (
            <div className="md:col-span-3 flex flex-col" data-testid="form-publication">
              <Label className="text-xs font-medium">Status</Label>
              <span className="mt-2 text-sm" data-testid="form-live-status">
                <span className={FORM_STATUS_CLASS[publication.status.tone]}>{publication.status.label}</span>
              </span>
              <span className="mt-0.5 text-[11px] text-muted-foreground">
                {publication.publishedVersion != null
                  ? `Nurses see v${publication.publishedVersion}`
                  : 'Not visible to nurses until published'}
                {hasUnsavedEdits && ' · unsaved edits'}
              </span>
            </div>
          ) : (
          <div className="md:col-span-3 flex flex-col">
            <Label className="text-xs font-medium">Status</Label>
            <label className="mt-3 inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>{publishLabelMode === 'template' ? 'Publish to hospitals' : 'Publish (visible to nurses)'}</span>
            </label>
            {initial && (
              <span className="mt-1 text-[11px] text-muted-foreground" data-testid="form-live-status">
                Live status: <span className={FORM_STATUS_CLASS[liveStatus.tone]}>{liveStatus.label}</span>
              </span>
            )}
          </div>
          )}
          <div className="md:col-span-12">
            <Label className="text-xs font-medium">Description</Label>
            <Textarea
              className="mt-1"
              rows={2}
              placeholder="Optional. What is this form used for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        {publication ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {publication.hasUnpublishedChanges && publication.onDiscardDraft && (
              <Button
                variant="ghost"
                onClick={() => publication.onDiscardDraft?.()}
                disabled={busy || publication.disabled}
                className="gap-1.5"
              >
                <Undo2 className="h-4 w-4" />
                {publication.isDiscarding ? 'Discarding…' : 'Discard unpublished changes'}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleSave}
              disabled={busy || publication.disabled}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving…' : 'Save draft'}
            </Button>
            <Button onClick={handlePublish} disabled={busy || !canPublish} className="gap-1.5">
              <Send className="h-4 w-4" />
              {publication.isPublishing
                ? 'Publishing…'
                : publication.publishedVersion != null
                  ? `Publish as v${publication.publishedVersion + 1}`
                  : 'Publish'}
            </Button>
            <p className="basis-full text-right text-[11px] text-muted-foreground">
              Field changes reach nurses only when published. Name, category and description apply on save.
            </p>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={isSaving} className="gap-1.5">
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      {/* Builder + Preview tabs */}
      <Tabs defaultValue="build">
        <TabsList variant="line" className="w-full justify-start">
          <TabsTrigger value="build" className="gap-1.5">
            <TextCursorInput className="h-3.5 w-3.5" />
            Build
          </TabsTrigger>
          <TabsTrigger value="preview" className="gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            Preview
          </TabsTrigger>
        </TabsList>

        <TabsContent value="build" className="mt-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Palette */}
            <aside className="lg:col-span-3 rounded-xl bg-surface-container-lowest p-3 shadow-sanctuary">
              <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-2">
                Field types
              </p>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                {FIELD_PALETTE.map(({ type, label, Icon }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addField(type)}
                    className="flex items-center gap-2 rounded-md border bg-surface-container-low px-2.5 py-2 text-xs hover:bg-surface-container transition-colors text-left"
                  >
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    {label}
                  </button>
                ))}
              </div>
            </aside>

            {/* Field list */}
            <section className="lg:col-span-5 rounded-xl bg-surface-container-lowest p-3 shadow-sanctuary">
              <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-2">
                Fields ({fields.length})
              </p>
              {fields.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  Click a field type from the left to add it.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {fields.map((f, i) => {
                    const isSel = f.id === selectedId;
                    return (
                      <li
                        key={f.id}
                        className={cn(
                          'rounded-md border bg-surface-container-low px-2.5 py-2 text-xs flex items-center gap-2',
                          isSel ? 'border-primary ring-1 ring-primary/40' : 'border-border',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(f.id)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <p className="font-semibold truncate">
                            {f.label || <span className="italic text-muted-foreground">untitled</span>}{' '}
                            {f.required && <span className="text-destructive">*</span>}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {f.type}
                            {f.type !== 'section' && f.type !== 'divider' && ` · ${f.key}`}
                          </p>
                        </button>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveField(f.id, -1)}
                            disabled={i === 0}
                            className="p-1 rounded hover:bg-surface-container disabled:opacity-30"
                            aria-label="Move up"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveField(f.id, 1)}
                            disabled={i === fields.length - 1}
                            className="p-1 rounded hover:bg-surface-container disabled:opacity-30"
                            aria-label="Move down"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateField(f.id)}
                            className="p-1 rounded hover:bg-surface-container"
                            aria-label="Duplicate"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteField(f.id)}
                            className="p-1 rounded hover:bg-destructive/10 text-destructive"
                            aria-label="Delete"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Property panel */}
            <aside className="lg:col-span-4 rounded-xl bg-surface-container-lowest p-3 shadow-sanctuary">
              <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-2">
                Field properties
              </p>
              {!selected ? (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  Select a field to edit its properties.
                </p>
              ) : (
                <PropertyEditor
                  field={selected}
                  onChange={(patch) => updateField(selected.id, patch)}
                  usedKeys={usedKeys}
                />
              )}
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="preview" className="mt-3">
          <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
            {fields.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Add at least one field to preview.
              </p>
            ) : (
              <FormRenderer
                schema={{ fields, version: initial?.schema?.version ?? 1 }}
                onSubmit={() => {
                  alert('Preview submit — values not saved.');
                }}
                submitLabel="Preview submit"
              />
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ─── property editor (right pane) ──────────────────────────────

function PropertyEditor({
  field,
  onChange,
  usedKeys,
}: {
  field: FormField;
  onChange: (patch: Partial<FormField>) => void;
  usedKeys: Set<string>;
}) {
  const isLayout = field.type === 'section' || field.type === 'divider';

  return (
    <div className="space-y-3">
      <div>
        <Label className="text-xs font-medium">Label</Label>
        <Input
          className="mt-1"
          value={field.label}
          onChange={(e) => {
            const newLabel = e.target.value;
            // Auto-derive key from label if user hasn't customised it yet (key
            // still matches old slug). Saves a click for the common case.
            const oldSlug = slugify(field.label);
            const shouldSync = field.key === oldSlug;
            const next: Partial<FormField> = { label: newLabel };
            if (shouldSync && !isLayout) {
              const desired = slugify(newLabel);
              let candidate = desired;
              let n = 1;
              while (usedKeys.has(candidate) && candidate !== field.key) {
                n += 1;
                candidate = `${desired}_${n}`;
              }
              next.key = candidate;
            }
            onChange(next);
          }}
        />
      </div>

      {!isLayout && (
        <div>
          <Label className="text-xs font-medium">Field key</Label>
          <Input
            className="mt-1 font-mono text-xs"
            value={field.key}
            onChange={(e) => onChange({ key: slugify(e.target.value) })}
          />
          <p className="text-[10px] text-muted-foreground mt-1">
            Used as the data key. snake_case, must be unique.
          </p>
        </div>
      )}

      <div>
        <Label className="text-xs font-medium">
          {field.type === 'section' ? 'Text under the heading' : 'Help text'}
        </Label>
        <Textarea
          className="mt-1"
          rows={field.type === 'section' ? 8 : 2}
          maxLength={5000}
          value={field.helpText ?? ''}
          onChange={(e) => onChange({ helpText: e.target.value || null })}
        />
      </div>

      {!isLayout && (
        <>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={!!field.required}
              onChange={(e) => onChange({ required: e.target.checked })}
            />
            Required
          </label>

          <div>
            <Label className="text-xs font-medium">Width</Label>
            <Select
              value={(field.width ?? 'full') as string}
              onValueChange={(v) => onChange({ width: ((v as 'full' | 'half' | 'third') ?? 'full') })}
            >
              <SelectTrigger className="mt-1 w-full">
                <SelectValue placeholder="Width">{(val) => val ?? 'full'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="full">Full</SelectItem>
                <SelectItem value="half">Half</SelectItem>
                <SelectItem value="third">Third</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </>
      )}

      {(field.type === 'text' || field.type === 'textarea' || field.type === 'select' || field.type === 'number' || field.type === 'number_unit' || field.type === 'text_duration' || field.type === 'number_date') && (
        <div>
          <Label className="text-xs font-medium">Placeholder</Label>
          <Input
            className="mt-1"
            value={field.placeholder ?? ''}
            onChange={(e) => onChange({ placeholder: e.target.value || null })}
          />
        </div>
      )}

      {(field.type === 'number' || field.type === 'number_unit' || field.type === 'number_date') && (
        <div className="grid grid-cols-3 gap-2">
          <div>
            <Label className="text-[10px] font-medium">Min</Label>
            <Input
              type="number"
              className="mt-1"
              value={field.min ?? ''}
              onChange={(e) => onChange({ min: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
          <div>
            <Label className="text-[10px] font-medium">Max</Label>
            <Input
              type="number"
              className="mt-1"
              value={field.max ?? ''}
              onChange={(e) => onChange({ max: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
          <div>
            <Label className="text-[10px] font-medium">Step</Label>
            <Input
              type="number"
              className="mt-1"
              value={field.step ?? ''}
              onChange={(e) => onChange({ step: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
        </div>
      )}

      {field.type === 'textarea' && (
        <div>
          <Label className="text-xs font-medium">Rows</Label>
          <NumberInput
            className="mt-1"
            min={2}
            max={20}
            value={field.rows ?? 3}
            onValueChange={(v) => onChange({ rows: v })}
          />
        </div>
      )}

      {/* The unit shown beside the label — "Weight (kg)". Required on a
          `number_unit` field (a measurement with no unit is an authoring
          mistake) and optional on the other two, where the templates already
          on file rely on it. The datalist suggests the common clinical units
          without restricting to them: an unusual unit still has to be
          typeable, but suggesting them is what stops kg / Kg / kgs drifting
          apart across forms. */}
      {(field.type === 'number' || field.type === 'number_unit' || field.type === 'number_date') && (
        <div>
          <Label className="text-xs font-medium">
            Unit
            {field.type === 'number_unit' && <span className="ml-0.5 text-destructive">*</span>}
          </Label>
          <Input
            className="mt-1"
            list={UNIT_DATALIST_ID}
            placeholder="kg, mmHg, mL…"
            maxLength={20}
            value={field.unit ?? ''}
            onChange={(e) => onChange({ unit: e.target.value || null })}
          />
          <datalist id={UNIT_DATALIST_ID}>
            {COMMON_FIELD_UNITS.flatMap((g) =>
              g.units.map((u) => <option key={`${g.group}-${u}`} value={u} label={g.group} />),
            )}
          </datalist>
          {field.type === 'number_unit' && !field.unit?.trim() && (
            <p className="text-[10px] text-destructive mt-1">
              Pick or type a unit — a measurement field cannot be saved without one.
            </p>
          )}
        </div>
      )}

      {field.type === 'number_date' && (
        <div>
          <Label className="text-xs font-medium">Date label</Label>
          <Input
            className="mt-1"
            placeholder="on, taken on, last dose…"
            maxLength={60}
            value={field.dateLabel ?? ''}
            onChange={(e) => onChange({ dateLabel: e.target.value || null })}
          />
        </div>
      )}

      {field.type === 'yesno' && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-[10px] font-medium">Yes label</Label>
            <Input
              className="mt-1"
              maxLength={30}
              value={field.yesLabel ?? 'Yes'}
              onChange={(e) => onChange({ yesLabel: e.target.value })}
            />
          </div>
          <div>
            <Label className="text-[10px] font-medium">No label</Label>
            <Input
              className="mt-1"
              maxLength={30}
              value={field.noLabel ?? 'No'}
              onChange={(e) => onChange({ noLabel: e.target.value })}
            />
          </div>
        </div>
      )}

      {field.type === 'text_duration' && (
        <div>
          <Label className="text-xs font-medium">Default duration unit</Label>
          <Select
            value={field.defaultDurationUnit ?? 'days'}
            onValueChange={(v) => onChange({ defaultDurationUnit: (v as DurationUnit) ?? 'days' })}
          >
            <SelectTrigger className="mt-1 w-full">
              <SelectValue>{(val) => (val ? String(val) : 'days')}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {DURATION_UNITS.map((u) => (
                <SelectItem key={u} value={u}>
                  {u}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Prefill from the patient the form is opened under. Layout-only types
          have nothing to prefill, so the picker is hidden for them. */}
      {field.type !== 'section' && field.type !== 'divider' && field.type !== 'signature' && (
        <div>
          <Label className="text-xs font-medium">Prefill from patient</Label>
          <Select
            value={field.autofill ?? null}
            onValueChange={(v) => onChange({ autofill: (v as PatientAutofillKey) ?? null })}
          >
            <SelectTrigger className="mt-1 w-full">
              <SelectValue placeholder="Do not prefill">
                {(val) =>
                  val
                    ? (PATIENT_AUTOFILL_FIELDS.find((f) => f.key === val)?.label ?? String(val))
                    : 'Do not prefill'
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PATIENT_AUTOFILL_FIELDS.map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {field.autofill && (
            <p className="mt-1 text-[10px] text-muted-foreground">
              Filled in when the form opens; the nurse can still change it.
            </p>
          )}
        </div>
      )}

      {(field.type === 'select' || field.type === 'multiselect' || field.type === 'radio') && (
        <OptionsEditor
          options={field.options ?? []}
          onChange={(options) => onChange({ options })}
        />
      )}
    </div>
  );
}

function OptionsEditor({
  options,
  onChange,
}: {
  options: { value: string; label: string }[];
  onChange: (next: { value: string; label: string }[]) => void;
}) {
  function update(i: number, patch: Partial<{ value: string; label: string }>) {
    const next = options.map((o, idx) => (idx === i ? { ...o, ...patch } : o));
    onChange(next);
  }
  function add() {
    const n = options.length + 1;
    onChange([...options, { value: `option_${n}`, label: `Option ${n}` }]);
  }
  function remove(i: number) {
    onChange(options.filter((_, idx) => idx !== i));
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">Options</Label>
      <div className="space-y-1.5">
        {options.map((o, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Input
              className="text-xs"
              placeholder="Label"
              value={o.label}
              onChange={(e) => {
                const newLabel = e.target.value;
                // Auto-sync value from label slug if user hasn't customised
                const oldSlug = slugify(o.label);
                const sync = o.value === oldSlug;
                update(i, { label: newLabel, ...(sync ? { value: slugify(newLabel) } : {}) });
              }}
            />
            <Input
              className="text-xs font-mono w-24"
              placeholder="value"
              value={o.value}
              onChange={(e) => update(i, { value: slugify(e.target.value) })}
            />
            <button
              type="button"
              onClick={() => remove(i)}
              className="p-1 rounded hover:bg-destructive/10 text-destructive"
              aria-label="Remove option"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <Plus className="h-3 w-3" /> Add option
      </button>
    </div>
  );
}
