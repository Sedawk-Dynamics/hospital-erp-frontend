'use client';

import { useState, useCallback, useMemo } from 'react';
import { toInputDateStr, formatDate } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  Search,
  UserPlus,
  Plus,
  CalendarCheck,
  Clock,
  Users,
  Stethoscope,
  CircleCheckBig,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { FrontDeskRegisterDialog } from '@/components/hospital/frontdesk-register-dialog';
import { CreateAppointmentDialog } from '@/components/hospital/create-appointment-dialog';
import { AppointmentTable } from '@/components/hospital/appointment-table';
import {
  useOPAppointments,
  useAppointmentStats,
  useDoctorsList,
} from '@/hooks/use-hospital';
import type { Appointment, DoctorProfile } from '@/types';

// ============================================================
// Stat Card Component
// ============================================================

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}

function StatCard({ icon, label, value, color }: StatCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
        {icon}
      </div>
      <div>
        <p className="font-headline text-xl font-bold text-on-surface">{value}</p>
        <p className="font-label text-[11px] text-on-surface-variant">{label}</p>
      </div>
    </div>
  );
}

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pending_payment', label: 'Pending Payment' },
  { value: 'booked', label: 'Booked' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked In' },
  { value: 'in_consultation', label: 'In Consultation' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

// ============================================================
// Main Page Component
// ============================================================

export default function WalkInPage() {
  const queryClient = useQueryClient();

  // Filters. The list opens on everyone for the day: it used to open on
  // "Booked", which hid patients waiting to pay, checked in or with the doctor
  // and then said "No walk-in entries found" over a day that had patients.
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDoctor, setSelectedDoctor] = useState('all');
  const [selectedDate, setSelectedDate] = useState(toInputDateStr());
  const [page, setPage] = useState(1);

  // Dialogs. "Register Patient" and "New Walk In" open the same registration
  // form the OP board and the front-desk dashboard use.
  const [createPatientOpen, setCreatePatientOpen] = useState(false);
  const [walkInDialogOpen, setWalkInDialogOpen] = useState(false);
  const [bookAppointmentOpen, setBookAppointmentOpen] = useState(false);

  // Data
  const {
    data: appointmentsData,
    isLoading: appointmentsLoading,
    isError: appointmentsFailed,
    refetch: refetchAppointments,
  } = useOPAppointments({
    page,
    limit: 50,
    date: selectedDate,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    doctorId: selectedDoctor !== 'all' ? selectedDoctor : undefined,
    search: search || undefined,
  });

  const { data: stats } = useAppointmentStats(selectedDate);

  const { data: doctorsRaw } = useDoctorsList();

  const doctors = useMemo(
    () =>
      (doctorsRaw || []).map((d: DoctorProfile) => ({
        id: d.id || d.userId,
        name: `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim(),
        specialization: d.specialization,
      })),
    [doctorsRaw]
  );

  const appointments = appointmentsData?.data ?? [];
  const meta = appointmentsData?.meta;

  // Computed queue stats from appointments
  const queueStats = useMemo(() => {
    const total = stats?.all ?? 0;
    const waiting = (stats?.booked ?? 0) + (stats?.arrived ?? 0);
    const inConsultation = stats?.withDoctor ?? 0;
    const completed = stats?.completed ?? 0;
    return { total, waiting, inConsultation, completed };
  }, [stats]);

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);

  const handleStatusFilter = useCallback((value: string) => {
    setStatusFilter(value);
    setPage(1);
  }, []);

  const handleDoctorChange = useCallback((value: string | null) => {
    setSelectedDoctor(value ?? 'all');
    setPage(1);
  }, []);

  const handleDateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedDate(e.target.value);
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setStatusFilter('all');
    setSelectedDoctor('all');
    setSearch('');
    setPage(1);
  }, []);

  // An empty list says why it is empty and what to do about it: the filters
  // hiding the day's patients (with a way to clear them), or nobody yet (with
  // the button that registers the first one).
  const dayText =
    selectedDate === toInputDateStr() ? 'today' : `on ${formatDate(selectedDate)}`;
  const statusLabel = STATUS_FILTERS.find((f) => f.value === statusFilter)?.label;
  const doctorName = doctors.find((d) => d.id === selectedDoctor)?.name;
  const narrowed = statusFilter !== 'all' || selectedDoctor !== 'all' || !!search;
  const dayTotal = stats?.all ?? 0;

  const emptyMessage = narrowed ? (
    <div className="space-y-3">
      <p>
        No {statusFilter !== 'all' ? `“${statusLabel}” ` : ''}patients
        {doctorName ? ` for ${doctorName}` : ''}
        {search ? ` matching “${search}”` : ''} {dayText}.
      </p>
      {dayTotal > 0 && (
        <p className="text-xs">
          {dayTotal} {dayTotal === 1 ? 'patient is' : 'patients are'} on the list {dayText} — the
          filters above are hiding {dayTotal === 1 ? 'them' : 'them all'}.
        </p>
      )}
      <Button variant="outline" size="sm" onClick={clearFilters}>
        Show all patients {dayText}
      </Button>
    </div>
  ) : (
    <div className="space-y-3">
      <p>No patients {selectedDate === toInputDateStr() ? 'yet today' : dayText}.</p>
      <Button size="sm" onClick={() => setWalkInDialogOpen(true)}>
        <Plus className="h-4 w-4 mr-1.5" />
        New Walk In
      </Button>
    </div>
  );

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <h1 className="font-headline text-xl font-bold">Walk In</h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setCreatePatientOpen(true)}
            size="sm"
            className="rounded-xl font-label text-sm"
          >
            <UserPlus className="h-4 w-4 mr-1.5" />
            Register Patient
          </Button>
          <Button
            variant="outline"
            onClick={() => setBookAppointmentOpen(true)}
            size="sm"
            className="rounded-xl font-label text-sm"
          >
            <CalendarCheck className="h-4 w-4 mr-1.5" />
            Book Appointment
          </Button>
          {/* Emergency intake now lives inside Register Patient / New Walk In —
              pick the "Emergency" option on the patient step. */}
          <Button
            onClick={() => setWalkInDialogOpen(true)}
            className="bg-primary text-white font-label font-bold text-sm px-6 py-2.5 rounded-xl hover:shadow-lg transition-shadow"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Walk In
          </Button>
        </div>
      </div>

      {/* ── Dialogs ────────────────────────────────────────── */}
      <FrontDeskRegisterDialog
        open={createPatientOpen}
        onOpenChange={setCreatePatientOpen}
        initialMode="new"
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['hospital'] });
        }}
      />
      <FrontDeskRegisterDialog
        open={walkInDialogOpen}
        onOpenChange={setWalkInDialogOpen}
        initialMode="existing"
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['hospital'] });
        }}
      />
      <CreateAppointmentDialog
        open={bookAppointmentOpen}
        onOpenChange={setBookAppointmentOpen}
      />
      {/* ── Queue Stats Row ────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={<Users className="h-5 w-5 text-indigo-600" />}
          label="Total"
          value={queueStats.total}
          color="bg-indigo-100 dark:bg-indigo-900/30"
        />
        <StatCard
          icon={<Clock className="h-5 w-5 text-amber-600" />}
          label="Waiting"
          value={queueStats.waiting}
          color="bg-amber-100 dark:bg-amber-900/30"
        />
        <StatCard
          icon={<Stethoscope className="h-5 w-5 text-blue-600" />}
          label="In Consultation"
          value={queueStats.inConsultation}
          color="bg-blue-100 dark:bg-blue-900/30"
        />
        <StatCard
          icon={<CircleCheckBig className="h-5 w-5 text-green-600" />}
          label="Completed"
          value={queueStats.completed}
          color="bg-green-100 dark:bg-green-900/30"
        />
      </div>

      {/* ── Status Filters ───────────────────────────────── */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => handleStatusFilter(f.value)}
            className={cn(
              'rounded-lg px-3 py-1.5 font-label text-xs font-semibold whitespace-nowrap transition-colors',
              f.value === statusFilter
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* ── Filters Row ────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
        {/* Search */}
        <div className="relative min-w-[200px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/60" />
          <Input
            placeholder="Search patient..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="bg-surface-container-low border-none rounded-xl pl-10 pr-4 py-2.5 font-label text-sm focus:ring-2 focus:ring-primary/20 transition-all outline-none placeholder:text-on-surface-variant/60"
          />
        </div>

        {/* Doctor filter */}
        <Select value={selectedDoctor} onValueChange={handleDoctorChange}>
          <SelectTrigger className="w-[200px] bg-surface-container-low border-none rounded-xl font-label text-sm focus:ring-2 focus:ring-primary/20">
            <SelectValue placeholder="All Doctors">
              {(v: string) => (v === 'all' ? 'All Doctors' : (doctors.find((d) => d.id === v)?.name ?? 'All Doctors'))}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Doctors</SelectItem>
            {doctors.map((doc) => (
              <SelectItem key={doc.id} value={doc.id}>
                {doc.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Date picker */}
        <Input
          type="date"
          value={selectedDate}
          onChange={handleDateChange}
          className="w-[160px] bg-surface-container-low border-none rounded-xl font-label text-sm focus:ring-2 focus:ring-primary/20 transition-all outline-none"
        />
      </div>

      {/* ── Queue Table ────────────────────────────────────── */}
      {/* Same table the admin OP Home and the Front Desk queue render, so the
          patient / payment / status-progression flow is identical everywhere. */}
      <AppointmentTable
        appointments={appointments as unknown as Appointment[]}
        isLoading={appointmentsLoading}
        isError={appointmentsFailed}
        onRetry={() => void refetchAppointments()}
        page={page}
        totalPages={meta?.totalPages ?? 1}
        total={meta?.total ?? 0}
        onPageChange={setPage}
        showToken
        emptyMessage={emptyMessage}
        onChanged={() => {
          queryClient.invalidateQueries({ queryKey: ['hospital'] });
          queryClient.invalidateQueries({ queryKey: ['front-desk'] });
        }}
      />
    </div>
  );
}
