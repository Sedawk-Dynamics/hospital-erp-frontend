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

const todayISO = () => new Date().toISOString().slice(0, 10);
const yearAgoISO = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
};

interface RequestDataDialogProps {
    patient: Patient | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function RequestDataDialog({ patient, open, onOpenChange }: RequestDataDialogProps) {
    const requestDataForm=useForm<RequestDataType>({resolver:zodResolver(requestDataSchema),defaultValues:{
        from:"",
        to:""
    }});

    const from = requestDataForm.watch('from');
    const to=requestDataForm.watch('to');

    const patientName = useMemo(
        () => [patient?.firstName, patient?.lastName].filter(Boolean).join(' '),
        [patient],
    );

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

                <div className="space-y-4">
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
                        <Button type="button">Fetch Records</Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
