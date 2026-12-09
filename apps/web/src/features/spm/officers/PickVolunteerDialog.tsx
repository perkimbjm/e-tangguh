import { Drawer } from '../residents/Drawer';

/**
 * Pemilihan dari basis data relawan terverifikasi (fitur 001). Modul relawan belum tersambung di
 * repositori ini, sehingga dialog hanya menjelaskan keadaannya; server menjawab 501 untuk jalur ini.
 */
export function PickVolunteerDialog({ onClose }: { onClose: () => void }) {
  return (
    <Drawer title="Pilih dari basis data relawan" onClose={onClose}>
      <p role="note">
        Belum tersedia: modul relawan terverifikasi belum tersambung. Tambahkan petugas secara
        manual; data diri dan sertifikasi relawan dapat diisi pada formulir petugas.
      </p>
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded border border-slate-500 px-4"
        >
          Tutup
        </button>
      </div>
    </Drawer>
  );
}
