import type {
  AffectedCreateInput,
  AffectedDto,
  AffectedUpdateInput,
  EventDto,
  EventInput,
  EventOfficerDto,
  EventOfficerInput,
  EventUpdateInput,
} from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

/** Waktu masukan `datetime-local` dianggap WITA (UTC+8). */
export const toIsoWita = (local: string) => (local ? `${local}:00+08:00` : '');

/** ISO → nilai `datetime-local` dalam WITA. */
export function toLocalWita(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return d.toISOString().slice(0, 16);
}

export const formatWita = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));

export function useEvents(fy: number | undefined) {
  return useQuery({
    queryKey: ['spm', fy, 'events'],
    queryFn: () => api<EventDto[]>(`/spm/${fy}/events`),
    enabled: !!fy,
  });
}

export function useEvent(fy: number | undefined, id: string | undefined) {
  return useQuery({
    queryKey: ['spm', fy, 'events', id],
    queryFn: () => api<EventDto>(`/spm/${fy}/events/${id}`),
    enabled: !!fy && !!id,
  });
}

export function useAffected(fy: number | undefined, id: string) {
  return useQuery({
    queryKey: ['spm', fy, 'events', id, 'affected'],
    queryFn: () => api<AffectedDto[]>(`/spm/${fy}/events/${id}/affected`),
    enabled: !!fy,
  });
}

export function useEventOfficers(fy: number | undefined, id: string) {
  return useQuery({
    queryKey: ['spm', fy, 'events', id, 'officers'],
    queryFn: () => api<EventOfficerDto[]>(`/spm/${fy}/events/${id}/officers`),
    enabled: !!fy,
  });
}

export function useEventActions(fy: number | undefined) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['spm', fy, 'events'] });
  const save = useMutation({
    mutationFn: (v: { id?: string; input: EventInput | EventUpdateInput }) =>
      v.id
        ? api<EventDto>(`/spm/${fy}/events/${v.id}`, { method: 'PATCH', body: v.input })
        : api<EventDto>(`/spm/${fy}/events`, { method: 'POST', body: v.input }),
    onSuccess,
  });
  const addAffected = useMutation({
    mutationFn: (v: { eventId: string; input: AffectedCreateInput }) =>
      api<AffectedDto>(`/spm/${fy}/events/${v.eventId}/affected`, {
        method: 'POST',
        body: v.input,
      }),
    onSuccess,
  });
  const updateAffected = useMutation({
    mutationFn: (v: { eventId: string; personId: string; input: AffectedUpdateInput }) =>
      api<AffectedDto>(`/spm/${fy}/events/${v.eventId}/affected/${v.personId}`, {
        method: 'PATCH',
        body: v.input,
      }),
    onSuccess,
  });
  const putOfficer = useMutation({
    mutationFn: (v: { eventId: string; officerId: string; input: EventOfficerInput }) =>
      api<EventOfficerDto>(`/spm/${fy}/events/${v.eventId}/officers/${v.officerId}`, {
        method: 'PUT',
        body: v.input,
      }),
    onSuccess,
  });
  const removeOfficer = useMutation({
    mutationFn: (v: { eventId: string; officerId: string }) =>
      api(`/spm/${fy}/events/${v.eventId}/officers/${v.officerId}`, { method: 'DELETE' }),
    onSuccess,
  });
  return { save, addAffected, updateAffected, putOfficer, removeOfficer };
}
