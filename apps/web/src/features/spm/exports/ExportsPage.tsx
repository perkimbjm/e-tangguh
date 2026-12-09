import { EXPORT_FORMS } from '@etangguh/shared';
import { useState } from 'react';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useSession } from '../../../lib/session';
import { useKelurahanList } from '../regions';
import { ExportButton } from './ExportButton';

const TITLES: Record<(typeof EXPORT_FORMS)[number], string> = {
  '5.A.1': 'Daftar warga di kawasan rawan bencana',
  '5.A.2': 'Kerawanan tempat tinggal warga',
  '5.A.3': 'Rekap kelompok warga menurut kelompok kerawanan',
  '5.A.4': 'Rekap aparatur dan warga di kawasan rawan',
  '5.A.5': 'Daftar petugas operasi penanggulangan bencana',
  '5.A.6': 'Rekap warga dan petugas per jenis bencana',
  '5.A.7': 'Ketersediaan peralatan pendukung operasi tanggap darurat',
  '5.A.8': 'Ketersediaan stok logistik pengungsian',
  '5.A.9': 'Daftar warga negara yang menjadi korban bencana (satu lembar per kejadian)',
  '5.A.10': 'Status korban bencana (satu lembar per kejadian)',
  '5.A.11': 'Petugas aktif pada kejadian bencana (satu lembar per kejadian)',
  '5.A.12': 'Daftar kejadian bencana',
};
const DETAIL = ['5.A.1', '5.A.2'];

export function ExportsPage() {
  const { selected } = useFiscalYear();
  const { user } = useSession();
  const kel = useKelurahanList();
  const [kelurahanId, setKelurahanId] = useState('');
  const fy = selected?.year;
  const pendata = user?.role === 'pendata_kelurahan';
  const forms = EXPORT_FORMS.filter((f) => !pendata || DETAIL.includes(f));
  const url = (code: string, format: 'xlsx' | 'pdf') =>
    `/api/v1/spm/${fy}/forms/${code}/export?format=${format}${kelurahanId && !pendata ? `&kelurahan=${kelurahanId}` : ''}`;

  return (
    <section aria-labelledby="judul-ekspor" className="flex flex-col gap-4">
      <h1 id="judul-ekspor" className="text-2xl font-semibold">
        Ekspor formulir {fy ? `TA ${fy}` : ''}
      </h1>
      <p className="text-sm">
        Berkas memuat data pribadi (NIK, KK, alamat) pada Form 5.A.1 dan 5.A.2. Simpan di perangkat dinas, jangan dibagikan lewat grup pesan umum.
        Setiap unduhan tercatat di log audit.
      </p>
      {!pendata && (
        <label className="flex max-w-sm flex-col gap-1 text-sm">
          Batasi ke kelurahan (opsional)
          <select className="min-h-11 rounded border border-slate-400 px-3" value={kelurahanId} onChange={(e) => setKelurahanId(e.target.value)}>
            <option value="">Seluruh kota</option>
            {(kel.data ?? []).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {fy && (
        <ul className="flex flex-col gap-3">
          {forms.map((f) => (
            <li key={f} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 p-3">
              <span>
                <strong>Form {f}</strong> — {TITLES[f]}
              </span>
              <span className="flex gap-2">
                <ExportButton href={url(f, 'xlsx')} label={`Unduh XLSX Form ${f}`} />
                <ExportButton href={url(f, 'pdf')} label={`Unduh PDF Form ${f}`} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {fy && !pendata && <ExportButton href={`/api/v1/spm/${fy}/forms/export-all`} label="Unduh paket seluruh formulir (ZIP)" />}
      <p className="text-sm text-slate-700">Form per kejadian (5.A.9-5.A.11) juga dapat diunduh per kejadian dari halaman rincian kejadian.</p>
    </section>
  );
}
