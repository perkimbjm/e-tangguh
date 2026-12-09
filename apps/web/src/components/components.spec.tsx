import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DataTable } from './DataTable';
import { FormField } from './FormField';

describe('FormField', () => {
  it('menghubungkan label dan galat secara aksesibel', () => {
    render(<FormField label="NIK" name="nik" error="Harus 16 digit" />);
    const input = screen.getByLabelText('NIK');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Galat: Harus 16 digit');
  });
});

describe('DataTable', () => {
  const columns = [{ key: 'n', header: 'Nama', render: (r: { n: string }) => r.n }];
  it('menampilkan pesan kosong', () => {
    render(<DataTable caption="Uji" columns={columns} rows={[]} rowKey={(r) => r.n} empty="Kosong" />);
    expect(screen.getByText('Kosong')).toBeInTheDocument();
  });
  it('menampilkan baris dengan header kolom', () => {
    render(<DataTable caption="Uji" columns={columns} rows={[{ n: 'A' }]} rowKey={(r) => r.n} />);
    expect(screen.getByRole('columnheader', { name: 'Nama' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'A' })).toBeInTheDocument();
  });
});
