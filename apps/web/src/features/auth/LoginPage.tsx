import { loginSchema } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FormField } from '../../components/FormField';
import { ApiError } from '../../lib/api-client';
import { useSession } from '../../lib/session';

export function LoginPage() {
  const { user, login } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (user) return <Navigate to={from} replace />;

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = loginSchema.safeParse(data);
    if (!parsed.success) {
      const f: Record<string, string> = {};
      for (const i of parsed.error.issues) f[String(i.path[0])] ??= i.message;
      setFields(f);
      return;
    }
    setFields({});
    setMessage(null);
    setBusy(true);
    try {
      await login(parsed.data);
      navigate(from, { replace: true });
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Terjadi galat. Coba lagi.');
      if (err instanceof ApiError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-2xl font-semibold">Masuk e-Tangguh</h1>
        <p className="text-sm text-slate-700">BPBD Kota Banjarmasin</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {message && (
          <p role="alert" className="rounded border border-red-800 bg-red-50 p-3 text-red-900">
            {message}
          </p>
        )}
        <FormField label="Email atau nomor ponsel" name="identifier" autoComplete="username" required error={fields.identifier} />
        <FormField
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={fields.password}
        />
        <button type="submit" disabled={busy} className="min-h-11 rounded bg-blue-800 px-4 font-medium text-white disabled:opacity-60">
          {busy ? 'Memproses…' : 'Masuk'}
        </button>
      </form>
    </main>
  );
}
