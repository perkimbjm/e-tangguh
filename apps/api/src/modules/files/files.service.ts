import type { SessionUser } from '@etangguh/shared';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import FileType from 'file-type';
import { createHash, randomBytes } from 'node:crypto';
import type { Readable } from 'node:stream';
import { Errors } from '../../common/errors/api-exception';
import { DbService } from '../../db/db.module';
import { type FileRow, files } from '../../db/schema';
import { FILE_STORAGE, type FileStorage } from './storage.interface';

export const FILE_KINDS = ['foto', 'bukti', 'izin_wali', 'impor', 'arsip', 'dokumen'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const PDF = ['application/pdf'];
const XLSX = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

const ALLOWED: Record<FileKind, string[]> = {
  foto: IMG,
  bukti: [...IMG, ...PDF],
  izin_wali: [...IMG, ...PDF],
  impor: XLSX,
  arsip: ['application/zip'],
  dokumen: [...IMG, ...PDF],
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Peran yang boleh mengunduh berkas milik orang lain. */
const READ_ANY: SessionUser['role'][] = ['admin_bpbd', 'super_admin'];

@Injectable()
export class FilesService {
  constructor(
    private readonly dbs: DbService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** Menyimpan berkas setelah memeriksa tipe dari isi (bukan nama atau header klien). */
  async store(
    owner: SessionUser,
    kind: FileKind,
    data: Buffer,
    opts: { maxBytes?: number } = {},
  ): Promise<FileRow> {
    const max = opts.maxBytes ?? MAX_FILE_BYTES;
    if (data.length === 0) throw Errors.validation({ file: 'Berkas kosong' });
    if (data.length > max) {
      throw Errors.validation({ file: `Berkas melebihi ${Math.round(max / 1024 / 1024)} MB` });
    }
    const detected = await FileType.fromBuffer(data);
    if (!detected || !ALLOWED[kind].includes(detected.mime)) {
      throw Errors.validation({ file: 'Tipe berkas tidak diizinkan untuk jenis ini' });
    }
    const id = randomBytes(16).toString('hex');
    const storageKey = `${id.slice(0, 2)}/${id.slice(2, 4)}/${id}`;
    await this.storage.put(storageKey, data);
    try {
      const [row] = await this.dbs.db
        .insert(files)
        .values({
          ownerUserId: owner.id,
          createdBy: owner.id,
          kind,
          mime: detected.mime,
          size: data.length,
          storageKey,
          sha256: createHash('sha256').update(data).digest(),
        })
        .returning();
      return row!;
    } catch (err) {
      await this.storage.remove(storageKey);
      throw err;
    }
  }

  /** Mengembalikan metadata dan aliran berkas hanya setelah otorisasi. */
  async open(user: SessionUser, id: string): Promise<{ row: FileRow; stream: Readable }> {
    const [row] = await this.dbs.db.select().from(files).where(eq(files.id, id)).limit(1);
    // Berkas milik orang lain dilaporkan "tidak ditemukan" agar keberadaannya tidak bocor.
    if (!row || (row.ownerUserId !== user.id && !READ_ANY.includes(user.role))) {
      throw Errors.notFound('Berkas tidak ditemukan');
    }
    return { row, stream: await this.storage.read(row.storageKey) };
  }

  /**
   * Membuka berkas tanpa pemeriksaan pemilik. Hanya untuk berkas sistem (mis. arsip finalisasi)
   * yang otorisasinya sudah ditegakkan pemanggil lewat `@Roles`.
   */
  async openSystem(id: string): Promise<{ row: FileRow; stream: Readable }> {
    const [row] = await this.dbs.db.select().from(files).where(eq(files.id, id)).limit(1);
    if (!row) throw Errors.notFound('Berkas tidak ditemukan');
    return { row, stream: await this.storage.read(row.storageKey) };
  }
}
