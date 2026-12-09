import { EMERGENCY_LABEL, type EventDto, HAZARDS } from '@etangguh/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { type Column, DataTable } from '../../../components/DataTable';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { formatWita, useEvents } from './api';
import { EventForm } from './EventForm';

const hazardName = (code: string) => HAZARDS.find((h) => h.code === code)?.name ?? code;

/** Daftar kejadian bencana per tahun (Form 5.A.12). */
export function EventsPage() {
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const q = useEvents(fy);
  const [adding, setAdding] = useState(false);
  const canEdit = selected?.status !== 'final';
  const columns: Column<EventDto>[] = [
    {
      key: 'n',
      header: 'Kejadian',
      render: (e) => (
        <Link className="text-blue-800 underline" to={`/spm/kejadian/${e.id}`}>
          {e.name}
        </Link>
      ),
    },
    { key: 'j', header: 'Jenis', render: (e) => hazardName(e.hazardType) },
    { key: 'w', header: 'Waktu kejadian (WITA)', render: (e) => formatWita(e.occurredAt) },
    { key: 'l', header: 'Lokasi', render: (e) => e.locationText },
    { key: 's', header: 'Status darurat', render: (e) => EMERGENCY_LABEL[e.emergencyStatus] },
    { key: 'a', header: 'Terdampak', numeric: true, render: (e) => e.affectedCount },
    { key: 'o', header: 'Petugas aktif', numeric: true, render: (e) => e.officerCount },
  ];
  return (
    <section aria-labelledby="judul-kejadian" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="judul-kejadian" className="text-2xl font-semibold">
          Kejadian bencana {fy ? `TA ${fy}` : ''}
        </h1>
        {canEdit && (
          <button
            type="button"
            className="min-h-11 rounded bg-blue-800 px-4 text-white"
            onClick={() => setAdding(true)}
          >
            Catat kejadian
          </button>
        )}
      </div>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<EventDto>
        caption="Daftar kejadian bencana"
        loading={q.isPending && !!fy}
        rows={q.data ?? []}
        rowKey={(e) => e.id}
        empty="Belum ada kejadian pada tahun ini (Form 5.A.12 diekspor dengan keterangan nihil)"
        columns={columns}
      />
      {adding && fy && <EventForm fy={fy} onClose={() => setAdding(false)} />}
    </section>
  );
}
