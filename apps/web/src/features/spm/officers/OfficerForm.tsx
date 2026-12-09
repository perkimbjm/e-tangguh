import {
  EMPLOYMENT_LABEL,
  EMPLOYMENT_STATUSES,
  type EmploymentStatus,
  fromMask,
  type HazardCode,
  OFFICER_POSITIONS,
  type OfficerDto,
  type OfficerPosition,
  POSITION_LABEL,
  type PostType,
} from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useKelurahanList } from '../regions';
import { Drawer } from '../residents/Drawer';
import { HazardCheckboxes } from '../residents/HazardCheckboxes';
import { useOfficerActions } from './api';

const FLAGS = [
  ['isTrcPdb', 'TRC PDB'],
  ['isTrcKlb', 'TRC KLB'],
  ['isPpe', 'PPE'],
  ['isOps', 'Petugas operasi'],
] as const;
type FlagKey = (typeof FLAGS)[number][0];

const selectCls = 'min-h-11 rounded border border-slate-400 px-3';

/** Tambah/ubah petugas. Data diri hanya diisi saat menambah; NIK yang sudah tercatat memakai orang yang sama. */
export function OfficerForm({
  fy,
  officer,
  onClose,
}: {
  fy: number;
  officer?: OfficerDto;
  onClose: () => void;
}) {
  const kel = useKelurahanList();
  const toast = useToast();
  const { create, update } = useOfficerActions(fy);
  const [identity, setIdentity] = useState({
    nik: '',
    noNikReason: '',
    kk: '',
    fullName: '',
    gender: 'L' as 'L' | 'P',
    birthPlace: '',
    birthDate: '',
  });
  const [position, setPosition] = useState<OfficerPosition>(officer?.position ?? 'relawan');
  const [employment, setEmployment] = useState<EmploymentStatus | ''>(
    officer?.position === 'lainnya' ? officer.employmentStatus : '',
  );
  const [duty, setDuty] = useState(officer?.dutyKelurahanId ?? '');
  const [certifications, setCert] = useState(officer?.certifications ?? '');
  const [flags, setFlags] = useState<Record<FlagKey, boolean>>({
    isTrcPdb: officer?.isTrcPdb ?? false,
    isTrcKlb: officer?.isTrcKlb ?? false,
    isPpe: officer?.isPpe ?? false,
    isOps: officer?.isOps ?? false,
  });
  const [postType, setPostType] = useState<PostType | ''>(officer?.postType ?? '');
  const [postKel, setPostKel] = useState(officer?.postKelurahanId ?? '');
  const [hazards, setHazards] = useState<HazardCode[]>(officer ? fromMask(officer.hazardMask) : []);
  const [note, setNote] = useState(officer?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof identity) => (e: { target: { value: string } }) =>
    setIdentity((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    const assignment = {
      position,
      employmentStatus: position === 'lainnya' ? employment || null : null,
      dutyKelurahanId: duty || null,
      certifications: certifications || null,
      ...flags,
      postType: postType || null,
      postKelurahanId: postType ? postKel || null : null,
      hazards,
      note: note || null,
    };
    try {
      if (officer)
        await update.mutateAsync({
          id: officer.id,
          input: { rowVersion: officer.rowVersion, ...assignment },
        });
      else
        await create.mutateAsync({
          ...assignment,
          nik: identity.nik || null,
          noNikReason: identity.nik ? null : identity.noNikReason || null,
          kk: identity.kk || null,
          fullName: identity.fullName,
          gender: identity.gender,
          birthPlace: identity.birthPlace || null,
          birthDate: identity.birthDate || null,
        });
      toast('sukses', 'Petugas disimpan');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        toast('galat', err.message);
      }
    }
  };

  const kelOptions = (kel.data ?? []).map((k) => (
    <option key={k.id} value={k.id}>
      {k.name}
    </option>
  ));

  return (
    <Drawer
      title={officer ? `Ubah petugas: ${officer.fullName}` : 'Tambah petugas'}
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        {!officer && (
          <fieldset className="flex flex-col gap-3 rounded border border-slate-300 p-3">
            <legend className="px-1 text-sm font-medium">Data diri</legend>
            <FormField
              label="NIK"
              inputMode="numeric"
              hint="16 digit; bila sudah tercatat sebagai warga, data diri warga yang dipakai"
              value={identity.nik}
              error={errors.nik}
              onChange={set('nik')}
            />
            {!identity.nik && (
              <FormField
                label="Alasan tanpa NIK"
                required
                value={identity.noNikReason}
                error={errors.noNikReason}
                onChange={set('noNikReason')}
              />
            )}
            <FormField
              label="No. KK"
              inputMode="numeric"
              value={identity.kk}
              error={errors.kk}
              onChange={set('kk')}
            />
            <FormField
              label="Nama lengkap"
              required
              value={identity.fullName}
              error={errors.fullName}
              onChange={set('fullName')}
            />
            <label className="flex flex-col gap-1 text-sm">
              Jenis kelamin *
              <select className={selectCls} value={identity.gender} onChange={set('gender')}>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Tempat lahir"
                value={identity.birthPlace}
                onChange={set('birthPlace')}
              />
              <FormField
                label="Tanggal lahir"
                type="date"
                value={identity.birthDate}
                error={errors.birthDate}
                onChange={set('birthDate')}
              />
            </div>
          </fieldset>
        )}
        <label className="flex flex-col gap-1 text-sm">
          Jabatan *
          <select
            className={selectCls}
            value={position}
            onChange={(e) => setPosition(e.target.value as OfficerPosition)}
          >
            {OFFICER_POSITIONS.map((p) => (
              <option key={p} value={p}>
                {POSITION_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        {position === 'lainnya' && (
          <label className="flex flex-col gap-1 text-sm">
            Status kepegawaian *
            <select
              className={selectCls}
              value={employment}
              onChange={(e) => setEmployment(e.target.value as EmploymentStatus)}
            >
              <option value="">Pilih</option>
              {EMPLOYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EMPLOYMENT_LABEL[s]}
                </option>
              ))}
            </select>
            {errors.employmentStatus && (
              <span className="text-red-800">Galat: {errors.employmentStatus}</span>
            )}
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm">
          Kelurahan wilayah tugas {position === 'lainnya' ? '' : '*'}
          <select className={selectCls} value={duty} onChange={(e) => setDuty(e.target.value)}>
            <option value="">Pilih</option>
            {kelOptions}
          </select>
          {errors.dutyKelurahanId && (
            <span className="text-red-800">Galat: {errors.dutyKelurahanId}</span>
          )}
        </label>
        <FormField
          label="Sertifikasi"
          value={certifications}
          onChange={(e) => setCert(e.target.value)}
        />
        <fieldset className="rounded border border-slate-300 p-3">
          <legend className="px-1 text-sm font-medium">Penanda tugas</legend>
          {FLAGS.map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={flags[k]}
                onChange={(e) => setFlags((f) => ({ ...f, [k]: e.target.checked }))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Pos
            <select
              className={selectCls}
              value={postType}
              onChange={(e) => setPostType(e.target.value as PostType | '')}
            >
              <option value="">Tidak ada</option>
              <option value="posko">Posko</option>
              <option value="pos_lapangan">Pos lapangan</option>
            </select>
          </label>
          {postType && (
            <label className="flex flex-col gap-1 text-sm">
              Kelurahan pos *
              <select
                className={selectCls}
                value={postKel}
                onChange={(e) => setPostKel(e.target.value)}
              >
                <option value="">Pilih</option>
                {kelOptions}
              </select>
              {errors.postKelurahanId && (
                <span className="text-red-800">Galat: {errors.postKelurahanId}</span>
              )}
            </label>
          )}
        </div>
        <HazardCheckboxes
          legend="Jenis bencana yang ditangani (untuk Form 5.A.6)"
          value={hazards}
          onChange={setHazards}
        />
        <FormField label="Keterangan" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded border border-slate-500 px-4"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={create.isPending || update.isPending}
            className="min-h-11 rounded bg-blue-800 px-4 text-white"
          >
            Simpan
          </button>
        </div>
      </form>
    </Drawer>
  );
}
