import { ROLE_LABELS } from '@etangguh/shared';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { FiscalYearSwitcher } from '../components/FiscalYearSwitcher';
import { useToast } from '../components/Toast';
import { FiscalYearProvider } from '../lib/fiscal-year';
import { useSession } from '../lib/session';

const SPM_ROLES = ['pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin'];
const BPBD_ROLES = ['operator_bpbd', 'admin_bpbd', 'super_admin'];
const navCls = ({ isActive }: { isActive: boolean }) => (isActive ? 'underline' : '');

export function AppLayout() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const spm = !!user && SPM_ROLES.includes(user.role);

  const onLogout = async () => {
    try {
      await logout();
    } catch {
      toast('galat', 'Gagal keluar, sesi lokal tetap dihapus');
    }
    navigate('/masuk', { replace: true });
  };

  return (
    <FiscalYearProvider enabled={spm}>
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-white focus:p-2"
      >
        Langsung ke konten
      </a>
      <header className="bg-blue-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="text-lg font-semibold">e-Tangguh</span>
          <nav aria-label="Navigasi utama" className="flex flex-wrap gap-4">
            <NavLink to="/" end className={navCls}>
              Beranda
            </NavLink>
            {spm && (
              <>
                <NavLink to="/spm/warga" className={navCls}>
                  Data warga
                </NavLink>
                <NavLink to="/spm/impor" className={navCls}>
                  Impor
                </NavLink>
                {BPBD_ROLES.includes(user!.role) && (
                  <NavLink to="/spm/persetujuan" className={navCls}>
                    Persetujuan
                  </NavLink>
                )}
                {BPBD_ROLES.includes(user!.role) && (
                  <NavLink to="/spm/petugas" className={navCls}>
                    Petugas
                  </NavLink>
                )}
                {BPBD_ROLES.includes(user!.role) && (
                  <NavLink to="/spm/kejadian" className={navCls}>
                    Kejadian
                  </NavLink>
                )}
                {BPBD_ROLES.includes(user!.role) && (
                  <>
                    <NavLink to="/spm/peralatan" className={navCls}>
                      Peralatan
                    </NavLink>
                    <NavLink to="/spm/logistik" className={navCls}>
                      Logistik
                    </NavLink>
                  </>
                )}
                {BPBD_ROLES.includes(user!.role) && (
                  <NavLink to="/spm/tahun-anggaran" className={navCls}>
                    Tahun anggaran
                  </NavLink>
                )}
                <NavLink to="/spm/rekap" className={navCls}>
                  Rekap
                </NavLink>
                {BPBD_ROLES.includes(user!.role) && (
                  <NavLink to="/spm/ekspor" className={navCls}>
                    Ekspor
                  </NavLink>
                )}
                <NavLink to="/spm/kelengkapan" className={navCls}>
                  Kelengkapan
                </NavLink>
                <NavLink to="/spm/kawasan" className={navCls}>
                  Kawasan rawan
                </NavLink>
              </>
            )}
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            {spm && <FiscalYearSwitcher />}
            {user && (
              <span className="text-sm">
                {user.email ?? user.phone} ({ROLE_LABELS[user.role]})
              </span>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="min-h-11 rounded border border-white px-3"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>
      <main id="konten" className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </FiscalYearProvider>
  );
}
