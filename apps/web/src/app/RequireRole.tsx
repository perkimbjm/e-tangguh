import type { Role } from '@etangguh/shared';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session';

/**
 * Menyembunyikan layar dari peran yang tidak berwenang. Ini kenyamanan antarmuka saja;
 * kontrol akses yang sah ditegakkan server (Prinsip II).
 */
export function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useSession();
  const location = useLocation();
  if (loading) return <p role="status">Memuat sesi…</p>;
  if (!user) return <Navigate to="/masuk" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <section aria-labelledby="no-access">
        <h1 id="no-access" className="text-xl font-semibold">
          Akses ditolak
        </h1>
        <p>Peran Anda tidak berwenang membuka halaman ini.</p>
      </section>
    );
  }
  return <>{children}</>;
}
