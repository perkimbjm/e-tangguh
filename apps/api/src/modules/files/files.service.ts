import type { SessionUser } from '@etangguh/shared';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import FileType from 'file-type';
import { createHash, randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { Errors } from '../../common/errors/api-exception';
import { FieldCipher } from '../../crypto/field-cipher';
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

/** Jenis berkas yang WAJIB disimpan terenkripsi (Prinsip I). */
export const ENCRYPTED_KINDS: readonly FileKind[] = ['impor', 'arsip', 'dokumen'];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Peran yang boleh mengunduh berkas milik orang lain. */
const READ_ANY: SessionUser['role'][] = ['admin_bpbd', 'super_admin'];

@Injectable()
export class FilesService {
  constructor(
    private readonly dbs: DbService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly cipher: FieldCipher,
  ) {}

  /** Menyimpan berkas setelah memeriksa tipe dari isi (bukan nama atau header klien). */
  async store(
    owner: SessionUser,
    kind: FileKind,
    data: Buffer,
    opts: { maxBytes?: number; encrypt?: boolean } = {},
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
    const encrypt = opts.encrypt === true || ENCRYPTED_KINDS.includes(kind);
    await this.storage.put(storageKey, encrypt ? this.cipher.encryptBytes(data) : data);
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
          isEncrypted: encrypt,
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
    return { row, stream: await this.stream(row) };
  }

  /**
   * Membuka berkas tanpa pemeriksaan pemilik. Hanya untuk berkas sistem (mis. arsip finalisasi)
   * yang otorisasinya sudah ditegakkan pemanggil lewat `@Roles`.
   */
  async openSystem(id: string): Promise<{ row: FileRow; stream: Readable }> {
    const [row] = await this.dbs.db.select().from(files).where(eq(files.id, id)).limit(1);
    if (!row) throw Errors.notFound('Berkas tidak ditemukan');
    return { row, stream: await this.stream(row) };
  }

  /** Isi berkas sistem sebagai Buffer (didekripsi bila perlu). Otorisasi oleh pemanggil. */
  async readSystem(id: string): Promise<Buffer> {
    const { stream } = await this.openSystem(id);
    const chunks: Buffer[] = [];
    for await (const c of stream) chunks.push(c as Buffer);
    return Buffer.concat(chunks);
  }

  /** Menghapus berkas dari penyimpanan dan metadatanya. Otorisasi oleh pemanggil. */
  async delete(id: string): Promise<void> {
    const [row] = await this.dbs.db.delete(files).where(eq(files.id, id)).returning({ key: files.storageKey });
    if (row) await this.storage.remove(row.key);
  }

  private async stream(row: FileRow): Promise<Readable> {
    const src = await this.storage.read(row.storageKey);
    if (!row.isEncrypted) return src;
    // Berkas terenkripsi dibatasi 10 MB (impor) atau seukuran arsip; didekripsi utuh di memori
    // karena tag GCM baru dapat diverifikasi setelah seluruh isi terbaca.
    const chunks: Buffer[] = [];
    for await (const c of src) chunks.push(c as Buffer);
    return Readable.from([this.cipher.decryptBytes(Buffer.concat(chunks))]);
  }
}
