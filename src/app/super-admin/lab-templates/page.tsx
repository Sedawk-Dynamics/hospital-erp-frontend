'use client';

// Super-admin Lab Test Templates — platform-wide catalog of structured
// lab reports (CBC, Lipid Profile, LFT, ...). Each hospital admin can
// clone them into their own LabTestCatalog with a single click.
//
// Mirrors the Form Templates page (see /super-admin/form-templates).

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Beaker,
  Eye,
  Loader2,
  MoreVertical,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useLabTemplates,
  useCreateLabTemplate,
  useDeleteLabTemplate,
  type LabTestTemplate,
} from '@/hooks/use-lab-templates';
import { LabReportPreviewDialog } from '@/components/laboratory/lab-report-preview';
import { useLabTest, useLabTests } from '@/hooks/use-lab';
import { useLoincLabTests } from '@/hooks/use-loinc';
import { useDebounce } from '@/hooks/use-debounce';

export default function SuperAdminLabTemplatesPage() {
  const router = useRouter();
  const { data, isLoading } = useLabTemplates({ limit: 100 });
  const createTpl = useCreateLabTemplate();
  const deleteTpl = useDeleteLabTemplate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openNew, setOpenNew] = useState(false);
  const [newForm, setNewForm] = useState({ name: '', code: '' });
  const [confirmDelete, setConfirmDelete] = useState<LabTestTemplate | null>(null);
  const [previewTpl, setPreviewTpl] = useState<LabTestTemplate | null>(null);

  const templates = data?.data ?? [];

  // Debounce the search box so we only call the backend 300ms after typing
  // stops. Empty search → plain paginated list; otherwise the server searches
  // the FULL master table (not just the current page).
  const debouncedSearch = useDebounce(search, 300);

  const { data: loincResult } = useLoincLabTests(page, 50, debouncedSearch);
  const LoincData = loincResult?.data ?? [];
  const totalPages = loincResult?.meta?.totalPages ?? 1;

  /* async function handleCreate() {
    if (!newForm.name.trim()) {
      toast.error('Name is required');
      return;
    }
    try {
      const tpl = await createTpl.mutateAsync({
        name: newForm.name.trim(),
        code: newForm.code.trim() || null,
        parameters: [],
        isPublished: false,
      });
      toast.success('Template created');
      setOpenNew(false);
      setNewForm({ name: '', code: '' });
      if (tpl?.id) router.push(`/super-admin/lab-templates/${tpl.id}`);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to create';
      toast.error(msg);
    }
  } */

  /* async function handleDelete(tpl: LabTestTemplate) {
    try {
      await deleteTpl.mutateAsync(tpl.id);
      toast.success('Template deleted');
      setConfirmDelete(null);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to delete';
      toast.error(msg);
    }
  } */

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-xl font-bold flex items-center gap-2">
            <Beaker className="h-5 w-5 text-primary" />
            Lab Test Templates
          </h1>
          <p className="font-label text-sm text-on-surface-variant">
            Platform-wide lab report definitions. Hospitals clone these one-by-one or all-at-once into their own catalog.
          </p>
        </div>
        <Button onClick={() => setOpenNew(true)} className="gap-1.5">
          <Plus className="h-4 w-4" />
          New template
        </Button>
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-4">
        <div className="flex items-center justify-between mb-3 gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder='Search by name, code, alias or tag ("FBC", "hemoglobin"…)'
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8 h-8 text-xs"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {LoincData.length} shown
          </p>
        </div>

        {isLoading ? (
          <div className="py-12 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
          </div>
        ) : LoincData.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            {search.trim()
              ? 'No lab tests match your search.'
              : 'No lab tests found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr className="border-b">
                  <th className="text-left py-2 px-2">Test</th>
                  <th className="text-left py-2 px-2">Units</th>
                  <th className="text-left py-2 px-2">Loinc Code</th>
                  <th className="text-left py-2 px-2">Class</th>
                  <th className="text-left py-2 px-2">System</th>
                  <th className="text-left py-2 px-2">Status</th>
                  <th className="text-left py-2 px-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {(LoincData ?? []).map((t) => (
                  <tr key={t.loincNum} className="border-b hover:bg-surface-container-low transition-colors">
                    <td className="py-2 px-2">
                      <span className="font-semibold text-foreground">{t.consumerName ?? t.displayName ?? '—'}</span>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {t.longCommonName ?? '—'}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {t.shortName ?? '—'}
                      </p>
                      <p className="text-[10px] text-muted-foreground/80 mt-0.5">
                        {[
                          ['Component', t.component],
                        ]
                          .filter(([, value]) => Boolean(value))
                          .map(([label, value]) => `${label}: ${value}`)
                          .join(' · ') || '—'}
                      </p>
                    </td>
                    <td className="py-2 px-2 text-xs text-muted-foreground">
                      {t.exampleUcumUnits ?? t.exampleUnits ?? '—'}
                    </td>
                    <td className="py-2 px-2">
                      <span className="inline-block font-mono text-[11px] font-medium text-primary bg-primary/10 rounded px-2 py-0.5">
                        {t.loincNum}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-xs text-muted-foreground">{t.class ?? '—'}</td>
                    <td className="py-2 px-2 text-xs text-muted-foreground">{t.system ?? '—'}</td>
                    <td className="py-2 px-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          t.status === 'ACTIVE'
                            ? 'bg-primary/10 text-primary'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {t.status ?? '—'}
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={()=>router.push(`/super-admin/lab-templates/${t.loincNum}`)}
                        aria-label="View lab test"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between border-t px-2 py-3">
              <p className="text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* New template dialog */}
      <Dialog open={openNew} onOpenChange={setOpenNew}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New lab test template</DialogTitle>
            <DialogDescription>
              Give the test a name to start. Add parameters on the next screen.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              placeholder="Test name (e.g. Complete Blood Count)"
              value={newForm.name}
              onChange={(e) => setNewForm((p) => ({ ...p, name: e.target.value }))}
              autoFocus
            />
            <Input
              placeholder="Code (e.g. CBC)"
              value={newForm.code}
              onChange={(e) => setNewForm((p) => ({ ...p, code: e.target.value }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenNew(false)} disabled={createTpl.isPending}>
              Cancel
            </Button>
            <Button  disabled={createTpl.isPending}>
              {createTpl.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview */}
      <LabReportPreviewDialog
        open={!!previewTpl}
        onOpenChange={(open) => !open && setPreviewTpl(null)}
        source={
          previewTpl
            ? {
                name: previewTpl.name,
                code: previewTpl.code,
                sampleType: previewTpl.sampleType,
                specimen: previewTpl.specimen,
                instructions: previewTpl.instructions,
                description: previewTpl.description,
                interpretation: previewTpl.interpretation,
                turnaroundHours: previewTpl.turnaroundHours ?? null,
                parameters: previewTpl.parameters ?? [],
              }
            : null
        }
      />

      {/* Delete confirmation */}
      <Dialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete template?</DialogTitle>
            <DialogDescription>
              {confirmDelete?._count?.catalogs
                ? `This template has been cloned by ${confirmDelete._count.catalogs} hospital(s) and cannot be deleted. Unlink the clones first or unpublish instead.`
                : `"${confirmDelete?.name}" will be permanently deleted.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!!confirmDelete?._count?.catalogs || deleteTpl.isPending}
              
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
