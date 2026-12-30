import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { otKeys } from '@/hooks/use-ot';

/** One weekday of a room's working hours. `day` 0 = Sunday; times are "HH:mm". */
export interface RoomDayHours {
  day: number;
  open: boolean;
  start: string;
  end: string;
}

export interface OtRoomBlock {
  id: string;
  startDate: string;
  endDate: string;
  /** Null times block the whole day. */
  startTime: string | null;
  endTime: string | null;
  reason: string;
}

export interface OtRoomBooking {
  id: string;
  status: 'scheduled' | 'in_progress' | 'completed';
  urgency: 'elective' | 'urgent' | 'emergency';
  procedureName: string;
  patientName: string | null;
  surgeonName: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
}

export interface OtRoomCalendarData {
  room: { id: string; name: string; status: string };
  /** Null = no hours set, so the room can be booked at any time. */
  weeklyHours: RoomDayHours[] | null;
  blocks: OtRoomBlock[];
  bookings: OtRoomBooking[];
}

// Under the requests key, so booking or moving a surgery refreshes the calendar.
const calendarKey = [...otKeys.requests.all, 'calendar'] as const;

export function useOtRoomCalendar(otId: string | null | undefined, from: string, to: string) {
  return useQuery({
    queryKey: [...calendarKey, otId, from, to],
    queryFn: async () => {
      const response = await apiGet<OtRoomCalendarData>(`/compliance/operating-theaters/${otId}/calendar`, {
        params: { from, to },
      });
      return response.data;
    },
    enabled: !!otId && !!from && !!to,
  });
}

export function useSetOtRoomHours() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ otId, weeklyHours }: { otId: string; weeklyHours: RoomDayHours[] | null }) =>
      apiPut(`/compliance/operating-theaters/${otId}/hours`, { weeklyHours }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: calendarKey }),
  });
}

export interface CreateOtBlockInput {
  otId: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  reason: string;
}

export function useCreateOtBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ otId, ...data }: CreateOtBlockInput) =>
      apiPost(`/compliance/operating-theaters/${otId}/blocks`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: calendarKey }),
  });
}

export function useRemoveOtBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ otId, blockId }: { otId: string; blockId: string }) =>
      apiDelete(`/compliance/operating-theaters/${otId}/blocks/${blockId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: calendarKey }),
  });
}
