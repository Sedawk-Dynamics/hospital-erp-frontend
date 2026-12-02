'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { mccdFormSchema, type MccdFormInput } from '@/lib/schema/mccd-form-schema';
import {
  useAddMccd,
  useUpdateMccd,
  useMccdCertificate,
  type MccdCertificateRecord,
} from '@/hooks/use-mccd';

const sectionHeading = 'border-b border-outline-variant/40 pb-1.5 text-sm font-semibold text-foreground';

const EMPTY_VALUES: MccdFormInput = {
  deceasedName: '',
  age: undefined,
  gender: '',
  uhid: '',
  ipdAdmissionNo: '',
  dateOfDeath: '',
  timeOfDeath: '',
  immediateCause: '',
  immediateCauseInterval: '',
  antecedentCause: '',
  antecedentCauseInterval: '',
  underlyingCause: '',
  underlyingCauseInterval: '',
  otherContributingConditions: '',
  mlcRegistered: false,
  policeIntimationSent: false,
  maternalDeath: false,
  certifyingPractitioner: '',
  doctorRegistrationNo: '',
  hospitalSeal: '',
};

const toFormValues = (r: MccdCertificateRecord): MccdFormInput => ({
  deceasedName: r.deceasedName ?? '',
  age: r.age ?? undefined,
  gender: r.gender ?? '',
  uhid: r.uhid ?? '',
  ipdAdmissionNo: r.ipdAdmissionNo ?? '',
  dateOfDeath: r.dateOfDeath ? r.dateOfDeath.slice(0, 10) : '',
  timeOfDeath: r.timeOfDeath ?? '',
  immediateCause: r.immediateCause ?? '',
  immediateCauseInterval: r.immediateCauseInterval ?? '',
  antecedentCause: r.antecedentCause ?? '',
  antecedentCauseInterval: r.antecedentCauseInterval ?? '',
  underlyingCause: r.underlyingCause ?? '',
  underlyingCauseInterval: r.underlyingCauseInterval ?? '',
  otherContributingConditions: r.otherContributingConditions ?? '',
  mlcRegistered: r.mlcRegistered ?? false,
  policeIntimationSent: r.policeIntimationSent ?? false,
  maternalDeath: r.maternalDeath ?? false,
  certifyingPractitioner: r.certifyingPractitioner ?? '',
  doctorRegistrationNo: r.doctorRegistrationNo ?? '',
  hospitalSeal: r.hospitalSeal ?? '',
});

export default function MccdFormDialog({
  open,
  onOpenChange,
  patientId,
  visitId
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId:string,
  visitId:string
}) {
  const { register, handleSubmit, reset } = useForm<MccdFormInput>({
    resolver: zodResolver(mccdFormSchema),
    defaultValues: EMPTY_VALUES,
  });
  const addMccd=useAddMccd();
  const updateMccd=useUpdateMccd();
  const fetchMccd=useMccdCertificate(patientId);
  const existingId = fetchMccd.data?.id;

  // Populate the form once the existing certificate loads (edit mode).
  useEffect(() => {
    if (fetchMccd.data) reset(toFormValues(fetchMccd.data));
  }, [fetchMccd.data, reset]);

  const onSubmit = async (data: MccdFormInput) => {
    try {
      if (existingId) {
        await updateMccd.mutateAsync({ id: existingId, data: { ...data, patientId, visitId } });
      } else {
        await addMccd.mutateAsync({ ...data, patientId, visitId });
      }
      toast.success('MCCD certificate saved');
      onOpenChange(false);
    } catch {
      toast.error('Could not save the MCCD certificate');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            MCCD — Form 4
          </DialogTitle>
          <DialogDescription>
            Medical Certificate of Cause of Death (statutory, RBD Act).
          </DialogDescription>
        </DialogHeader>

        <form id="mccd-form" onSubmit={handleSubmit(onSubmit)} className="space-y-3 py-4">
          {/* Deceased identifiers */}
          <section className="space-y-3">
            <h3 className={sectionHeading}>Deceased Identifiers</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="deceasedName">Deceased Name</Label>
                <Input id="deceasedName" {...register('deceasedName')} placeholder='Full Name' />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="age">Age</Label>
                <Input
                  id="age"
                  type="number"
                  min={0}
                  placeholder="Age"
                  {...register('age', { setValueAs: (v) => (v === '' ? undefined : Number(v)) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gender">Gender</Label>
                <Input id="gender" placeholder="Gender" {...register('gender')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="uhid">UHID</Label>
                <Input id="uhid" {...register('uhid')} placeholder='UHID'/>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ipdAdmissionNo">IPD Admission No.</Label>
                <Input id="ipdAdmissionNo" {...register('ipdAdmissionNo')}  placeholder='IPD No.'/>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dateOfDeath">Date of Death</Label>
                <Input id="dateOfDeath" type="date" {...register('dateOfDeath')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="timeOfDeath">Time of Death</Label>
                <Input id="timeOfDeath" type="time" {...register('timeOfDeath')} placeholder='HH:MM' />
              </div>
            </div>
          </section>

          {/* PART I */}
          <section className="space-y-3">
            <h3 className={sectionHeading}>
              Part I — Sequence of Events Leading Directly to Death
            </h3>
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
                <div className="space-y-1.5">
                  <Label htmlFor="immediateCause">(a) Immediate Cause</Label>
                  <Input id="immediateCause" {...register('immediateCause')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="immediateCauseInterval">Interval to Death</Label>
                  <Input id="immediateCauseInterval" {...register('immediateCauseInterval')} placeholder='e.g. Hours/Days' />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
                <div className="space-y-1.5">
                  <Label htmlFor="antecedentCause">(b) Antecedent Cause</Label>
                  <Input id="antecedentCause" {...register('antecedentCause')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="antecedentCauseInterval">Interval to Death</Label>
                  <Input id="antecedentCauseInterval" {...register('antecedentCauseInterval')} placeholder='e.g. Days/Months ' />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
                <div className="space-y-1.5">
                  <Label htmlFor="underlyingCause">(c) Underlying Cause</Label>
                  <Input id="underlyingCause" {...register('underlyingCause')} />
                </div> 
                <div className="space-y-1.5">
                  <Label htmlFor="underlyingCauseInterval">Interval to Death</Label>
                  <Input id="underlyingCauseInterval" {...register('underlyingCauseInterval')}  placeholder='e.g. Months/Years'/>
                </div>
              </div>
            </div>
          </section>

          {/* PART II */}
          <section className="space-y-3">
            <h3 className={sectionHeading}>
              Part II — Other Contributing Conditions
            </h3>
            <div className="space-y-1.5">
              <Label htmlFor="otherContributingConditions">
                Other significant conditions contributing to death
              </Label>
              <Textarea
                id="otherContributingConditions"
                rows={3}
                placeholder='Enter contributory comorbidities'
                className="border-2 border-input"
                {...register('otherContributingConditions')}
              />
            </div>
          </section>

          {/* Legal flags */}
          <section className="space-y-3">
            <h3 className={sectionHeading}>Legal Flags</h3>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" {...register('mlcRegistered')} />
                MLC Registered
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" {...register('policeIntimationSent')} />
                Police Intimation Sent
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" {...register('maternalDeath')} />
                Maternal Death (pregnancy / 42d postpartum)
              </label>
            </div>
          </section>

          {/* Certifier block */}
          <section className="space-y-3">
            <h3 className={sectionHeading}>Certifier</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="certifyingPractitioner">
                  Certifying Medical Practitioner 
                </Label>
                <Input id="certifyingPractitioner" {...register('certifyingPractitioner')} placeholder='Doctor name & degree' />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doctorRegistrationNo">SMC/NMC Registration No.</Label>
                <Input id="doctorRegistrationNo" {...register('doctorRegistrationNo')} placeholder='Registration No.' />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hospitalSeal">Hospital / Institution Seal</Label>
                <Input id="hospitalSeal" {...register('hospitalSeal')} placeholder='Hospital Name' />
              </div>
            </div>
          </section>
        </form>

        <DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t border-outline-variant/40 bg-background/95 px-6 py-3 backdrop-blur">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
           <Button type="submit" form="mccd-form">
            Save
          </Button>
          <Button
            type="submit"
            form="mccd-form"
            className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white hover:from-indigo-700 hover:to-blue-700"
          >
            Export MCCD Certificate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
