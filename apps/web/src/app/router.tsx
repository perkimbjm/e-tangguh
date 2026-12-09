import type { Role } from '@etangguh/shared';
import { type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { HomePage } from '../features/home/HomePage';
import { AppLayout } from './AppLayout';
import { RequireRole } from './RequireRole';

const SPM: Role[] = ['pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin'];
/** Ekspor formulir hanya untuk peran BPBD (pendata kelurahan tidak dapat mengekspor). */
const SPM_BPBD: Role[] = ['operator_bpbd', 'admin_bpbd', 'super_admin'];
const BPBD: Role[] = ['operator_bpbd', 'admin_bpbd', 'super_admin'];

/** Layar SPM dimuat terpisah agar bundel awal tetap kecil. */
function page(load: () => Promise<{ default: ComponentType }>, roles: Role[]): ReactNode {
  const Page = lazy(load);
  return (
    <RequireRole roles={roles}>
      <Suspense fallback={<p role="status">Memuat halaman…</p>}>
        <Page />
      </Suspense>
    </RequireRole>
  );
}

const named = <K extends string>(p: Promise<Record<K, ComponentType>>, k: K) =>
  p.then((m) => ({ default: m[k] }));

export const router = createBrowserRouter([
  { path: '/masuk', element: <LoginPage /> },
  {
    path: '/',
    element: (
      <RequireRole>
        <AppLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'spm/warga',
        element: page(
          () => named(import('../features/spm/residents/ResidentsPage'), 'ResidentsPage'),
          SPM,
        ),
      },
      {
        path: 'spm/impor',
        element: page(() => named(import('../features/spm/imports/ImportPage'), 'ImportPage'), SPM),
      },
      {
        path: 'spm/persetujuan',
        element: page(
          () => named(import('../features/spm/residents/ApprovalQueuePage'), 'ApprovalQueuePage'),
          BPBD,
        ),
      },
      {
        path: 'spm/kelengkapan',
        element: page(
          () => named(import('../features/spm/residents/CompletenessPage'), 'CompletenessPage'),
          SPM,
        ),
      },
      {
        path: 'spm/petugas',
        element: page(
          () => named(import('../features/spm/officers/OfficersPage'), 'OfficersPage'),
          BPBD,
        ),
      },
      {
        path: 'spm/kejadian',
        element: page(() => named(import('../features/spm/events/EventsPage'), 'EventsPage'), BPBD),
      },
      {
        path: 'spm/kejadian/:id',
        element: page(
          () => named(import('../features/spm/events/EventDetailPage'), 'EventDetailPage'),
          BPBD,
        ),
      },
      {
        path: 'spm/peralatan',
        element: page(
          () => named(import('../features/spm/inventory/EquipmentPage'), 'EquipmentPage'),
          BPBD,
        ),
      },
      {
        path: 'spm/logistik',
        element: page(
          () => named(import('../features/spm/inventory/LogisticsPage'), 'LogisticsPage'),
          BPBD,
        ),
      },
      {
        path: 'spm/tahun-anggaran',
        element: page(
          () => named(import('../features/spm/fiscal-years/FiscalYearsPage'), 'FiscalYearsPage'),
          BPBD,
        ),
      },
      {
        path: 'spm/rekap',
        element: page(() => named(import('../features/spm/recap/RecapPage'), 'RecapPage'), SPM),
      },
      {
        path: 'spm/ekspor',
        element: page(
          () => named(import('../features/spm/exports/ExportsPage'), 'ExportsPage'),
          SPM_BPBD,
        ),
      },
      {
        path: 'spm/kawasan',
        element: page(
          () => named(import('../features/spm/hazard-zones/HazardZonesPage'), 'HazardZonesPage'),
          SPM,
        ),
      },
    ],
  },
  { path: '*', element: <p className="p-6">Halaman tidak ditemukan.</p> },
]);
