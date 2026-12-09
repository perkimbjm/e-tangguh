import { expect, test } from '@playwright/test';

// Uji asap: halaman masuk dapat dibuka. Membutuhkan web (vite) berjalan di E2E_BASE_URL.
test('halaman masuk tampil', async ({ page }) => {
  await page.goto('/masuk');
  await expect(page.getByRole('heading', { name: 'Masuk e-Tangguh' })).toBeVisible();
  await expect(page.getByLabel('Email atau nomor ponsel')).toBeVisible();
});
