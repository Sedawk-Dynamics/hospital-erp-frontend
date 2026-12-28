'use client';

import { useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { FileDown } from 'lucide-react';
import type { Patient } from '@/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { requestDataSchema, RequestDataType } from '@/lib/schema/request-data-schema';
import { useRequestHealthInformation, useConsentStatus } from '@/hooks/use-abdm';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';

const todayISO = () => new Date().toISOString().slice(0, 10);

interface RequestDataDialogProps {
    patient: Patient | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function RequestDataDialog({ patient, open, onOpenChange }: RequestDataDialogProps) {
    const requestInformation=useRequestHealthInformation();
    const { data: consent } = useConsentStatus(patient?.id ?? null, open);
    const consentId = consent?.artefactIds?.[0];

    const requestDataForm=useForm<RequestDataType>({resolver:zodResolver(requestDataSchema),defaultValues:{
        from:"",
        to:""
    }});
    const to=requestDataForm.watch('to');

    const patientName = useMemo(
        () => [patient?.firstName, patient?.lastName].filter(Boolean).join(' '),
        [patient],
    );

    const onSubmit=async(data:RequestDataType)=>{
        if (!consentId) {
            toast.error('No granted consent found for this patient.');
            return;
        }
        try {
            await requestInformation.mutateAsync({
                consentId,
                from: new Date(`${data.from}T00:00:00.000Z`).toISOString(),
                to: (() => {
                    const end = new Date(`${data.to}T23:59:59.999Z`);
                    const now = new Date();
                    return (end > now ? now : end).toISOString();
                })(),
            });
            toast.success('Records requested — they will arrive shortly.');
            onOpenChange(false);
        } catch (error) {
            toast.error(getApiErrorMessage(error, 'Failed to request the records'));
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FileDown className="size-4" />
                        Fetch Records
                    </DialogTitle>
                    <DialogDescription>
                        {patientName
                            ? `${patientName} · ${patient?.abhaAddress ?? ''}`
                            : 'Fetch the records this consent covers.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={requestDataForm.handleSubmit(onSubmit)} className="space-y-4">
                    {/* Date range */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="req-from">From</Label>
                            <Input
                                {...requestDataForm.register('from')}
                                id="req-from"
                                type="date"
                                max={to}
                                onChange={(e) => requestDataForm.setValue('from',e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="req-to">To</Label>
                            <Input
                            {...requestDataForm.register('to')}
                                id="req-to"
                                type="date"
                                max={todayISO()}
                                onChange={(e) => requestDataForm.setValue('to',e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="mt-2 flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={requestInformation.isPending}>
                            {requestInformation.isPending ? 'Requesting…' : 'Fetch Records'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
