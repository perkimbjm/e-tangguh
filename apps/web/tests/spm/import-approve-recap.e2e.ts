import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  E2E_KECAMATAN,
  E2E_KELURAHAN,
  E2E_USERS,
} from '../../../../tools/spm-fixtures/src/e2e-constants';

const FIXTURES = path.resolve(import.meta.dirname, '../../../../tools/spm-fixtures');

/** Lembar kerja 5.A.1 sintetis dibuat lewat CLI pembangkit (exceljs tidak dimuat di proses uji). */
function syntheticSheet(rows: number, year: number): Buffer {
  const out = path.join(os.tmpdir(), `e2e-5a1-${process.pid}-${Date.now()}.xlsx`);
  execFileSync(
    'npx',
    [
      'tsx',
      'src/gen-resident-sheet.ts',
      '--rows',
      String(rows),
      '--errors',
      '0',
      '--kelurahan',
      E2E_KELURAHAN,
      '--kecamatan',
      E2E_KECAMATAN,
      '--year',
      String(year),
      '--seed',
      String(Date.now() % 100000),
      '--out',
      out,
    ],
    { cwd: FIXTURES, stdio: 'ignore', env: { ...process.env, INIT_CWD: '' } },
  );
  return readFileSync(out);
}

/**
 * Alur utama SPM (T125): pendata mengimpor Form 5.A.1 → operator menyetujui → rekap menghitung.
 * Prasyarat: API + web berjalan dan basis data disiapkan dengan `spm-fixtures e2e-seed`
 * (lihat docs/spm/panduan-operator.md bagian "Uji ujung-ke-ujung"). Data sepenuhnya sintetis.
 */
const YEAR = Number(process.env.E2E_YEAR ?? 2040);
const PASSWORD = process.env.E2E_PASSWORD ?? '';
const ROWS = 12;

test.skip(!PASSWORD, 'E2E_PASSWORD belum diisi; uji ujung-ke-ujung SPM dilewati');
test.describe.configure({ mode: 'serial' });

async function login(page: Page, email: string) {
  await page.goto('/masuk');
  await page.getByLabel('Email atau nomor ponsel').fill(email);
  await page.getByLabel('Kata sandi').fill(PASSWORD);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page).not.toHaveURL(/\/masuk/);
  await page
    .getByRole('combobox', { name: 'Tahun anggaran', exact: true })
    .selectOption(String(YEAR));
}

async function expectAccessible(page: Page, name: string) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} elemen`);
  expect(summary, `pelanggaran aksesibilitas pada layar ${name}`).toEqual([]);
}

test('pendata mengimpor, operator menyetujui, rekap menghitung', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'alur data dijalankan sekali (proyek desktop)');
  test.setTimeout(120_000);
  const sheet = syntheticSheet(ROWS, YEAR);

  await login(page, E2E_USERS.pendata_kelurahan);
  await page.goto('/spm/impor');
  await expectAccessible(page, 'impor');
  await page.getByLabel('Berkas .xlsx').setInputFiles({
    name: 'form-5a1-sintetis.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: sheet,
  });
  await page.getByRole('button', { name: 'Unggah dan validasi' }).click();
  await expect(page.getByRole('heading', { name: /Pratinjau impor Form 5\.A\.1/ })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Konfirmasi impor' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Ya|Konfirmasi/ })
    .click();
  await expect(
    page.getByRole('heading', { name: /Pratinjau impor Form 5\.A\.1 — Dikonfirmasi/ }),
  ).toBeVisible({ timeout: 30_000 });
  await page.goto('/spm/warga');
  await expectAccessible(page, 'warga');

  await page.context().clearCookies();
  await login(page, E2E_USERS.operator_bpbd);
  await page.goto('/spm/persetujuan');
  await page.getByLabel('Kelurahan').selectOption({ label: E2E_KELURAHAN });
  await page.getByRole('button', { name: 'Setujui semua di kelurahan ini' }).click();
  await expect(page.getByText('Tidak ada data yang menunggu')).toBeVisible({ timeout: 15_000 });

  await page.goto('/spm/rekap');
  await expect(page.getByRole('table')).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page, 'rekap');
  // Dicek lewat API dengan sesi peramban yang sama: seluruh baris impor kini berstatus disetujui.
  const res = await page.request.get(`/api/v1/spm/${YEAR}/residents?status=disetujui&limit=100`);
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { items: unknown[] };
  expect(body.items.length).toBeGreaterThanOrEqual(ROWS);
});

test('layar masuk lolos pemindaian aksesibilitas', async ({ page }) => {
  await page.goto('/masuk');
  await expectAccessible(page, 'masuk');
});
