import { EMERGENCY_LABEL, HAZARDS } from '@etangguh/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { ExportButton } from '../exports/ExportButton';
import { AffectedTable } from './AffectedTable';
import { formatWita, useEvent } from './api';
import { EventForm } from './EventForm';
import { EventOfficersTable } from './EventOfficersTable';

/** Rincian satu kejadian: data kejadian, warga terdampak, petugas aktif, dan ekspor per kejadian. */
export function EventDetailPage() {
  const { id = '' } = useParams();
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const q = useEvent(fy, id);
  const [editing, setEditing] = useState(false);
  const canEdit = selected?.status !== 'final';
  const e = q.data;
  return (
    <section aria-labelledby="judul-rincian-kejadian" className="flex flex-col gap-6">
      <Link to="/spm/kejadian" className="text-blue-800 underline">
        ← Daftar kejadian
      </Link>
      {q.isPending && <p role="status">Memuat…</p>}
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      {e && fy && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 id="judul-rincian-kejadian" className="text-2xl font-semibold">
                {e.name}
              </h1>
              <p className="text-sm">
                {HAZARDS.find((h) => h.code === e.hazardType)?.name} · {formatWita(e.occurredAt)}{' '}
                WITA · laporan {formatWita(e.reportedAt)} · {e.locationText}
                {e.kelurahanName ? ` (${e.kelurahanName})` : ''}
              </p>
              <p className="text-sm">Status darurat: {EMERGENCY_LABEL[e.emergencyStatus]}</p>
            </div>
            {canEdit && (
              <button
                type="button"
                className="min-h-11 rounded border border-blue-800 px-4 text-blue-800"
                onClick={() => setEditing(true)}
              >
                Ubah kejadian
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {['5.A.9', '5.A.10', '5.A.11'].map((f) => (
              <ExportButton
                key={f}
                href={`/api/v1/spm/${fy}/forms/${f}/export?format=xlsx&event=${e.id}`}
                label={`Unduh Form ${f} kejadian ini`}
              />
            ))}
          </div>
          <AffectedTable fy={fy} eventId={e.id} canEdit={canEdit} />
          <EventOfficersTable fy={fy} eventId={e.id} canEdit={canEdit} />
          {editing && <EventForm fy={fy} event={e} onClose={() => setEditing(false)} />}
        </>
      )}
    </section>
  );
}
