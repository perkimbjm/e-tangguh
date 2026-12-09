import { Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/api-exception';
import { BlindIndex } from '../../crypto/blind-index';
import { FieldCipher } from '../../crypto/field-cipher';
import type { FamilyRow, PersonRow } from '../../db/schema';
import { normalizeId16 } from './nik';
import { PersonsRepository } from './persons.repository';

export interface PersonIdentity {
  fullName: string;
  gender: 'L' | 'P';
  birthPlace?: string | null;
  birthDate?: string | null;
}

/**
 * Satu orang tercatat satu kali (Prinsip III). Data diri yang sudah ada tidak ditimpa diam-diam;
 * perubahan identitas melalui alur pembetulan/penggabungan.
 */
@Injectable()
export class PersonsService {
  constructor(
    private readonly repo: PersonsRepository,
    private readonly cipher: FieldCipher,
    private readonly blind: BlindIndex,
  ) {}

  nikHash(nik: string): Buffer {
    const n = normalizeId16(nik);
    if (!n) throw Errors.validation({ nik: 'NIK harus 16 digit angka' });
    return this.blind.hash('nik', n);
  }

  /** Mencari lewat `nik_hash`; membuat orang baru bila belum ada. */
  async findOrCreateByNik(
    nik: string,
    identity: PersonIdentity,
    actorId: string,
  ): Promise<{ person: PersonRow; created: boolean }> {
    const normalized = normalizeId16(nik);
    if (!normalized) throw Errors.validation({ nik: 'NIK harus 16 digit angka' });
    const hash = this.blind.hash('nik', normalized);
    const existing = await this.repo.findByNikHash(hash);
    if (existing) return { person: existing, created: false };
    const inserted = await this.repo.insertIfAbsent({
      nikEnc: this.cipher.encrypt(normalized),
      nikHash: hash,
      nikLast4: normalized.slice(-4),
      noNikReason: null,
      ...this.identityValues(identity),
      createdBy: actorId,
    });
    if (inserted) return { person: inserted, created: true };
    // Disisipkan bersamaan oleh permintaan lain.
    return { person: (await this.repo.findByNikHash(hash))!, created: false };
  }

  /** Membuat orang tanpa NIK (alasan wajib) dan mengembalikan kandidat catatan ganda. */
  async createWithoutNik(
    identity: PersonIdentity,
    noNikReason: string,
    actorId: string,
    familyId?: string | null,
  ): Promise<{ person: PersonRow; candidates: PersonRow[] }> {
    const reason = noNikReason.trim();
    if (!reason) throw Errors.validation({ noNikReason: 'Alasan NIK belum ada wajib diisi' });
    const values = this.identityValues(identity);
    const candidates = await this.repo.findDuplicateCandidates({
      fullName: values.fullName,
      birthDate: values.birthDate,
      familyId,
    });
    const person = await this.repo.insertIfAbsent({
      ...values,
      noNikReason: reason,
      createdBy: actorId,
    });
    return { person: person!, candidates };
  }

  /** Mencari keluarga lewat `kk_hash`; membuat bila belum ada. */
  async findOrCreateFamily(
    kk: string,
    actorId: string,
    headPersonId?: string | null,
  ): Promise<{ family: FamilyRow; created: boolean }> {
    const normalized = normalizeId16(kk);
    if (!normalized) throw Errors.validation({ kk: 'Nomor KK harus 16 digit angka' });
    const hash = this.blind.hash('kk', normalized);
    const existing = await this.repo.findFamilyByHash(hash);
    if (existing) {
      if (headPersonId && !existing.headPersonId) {
        await this.repo.setFamilyHead(existing.id, headPersonId);
        return { family: { ...existing, headPersonId }, created: false };
      }
      return { family: existing, created: false };
    }
    const inserted = await this.repo.insertFamilyIfAbsent({
      kkEnc: this.cipher.encrypt(normalized),
      kkHash: hash,
      kkLast4: normalized.slice(-4),
      headPersonId: headPersonId ?? null,
      createdBy: actorId,
    });
    if (inserted) return { family: inserted, created: true };
    return { family: (await this.repo.findFamilyByHash(hash))!, created: false };
  }

  /** Mendekripsi NIK untuk layar rincian berwenang. Pemanggil wajib mencatat audit. */
  revealNik(person: PersonRow): string | null {
    return this.cipher.decryptNullable(person.nikEnc);
  }

  private identityValues(identity: PersonIdentity) {
    const fullName = identity.fullName.trim().replace(/\s+/g, ' ');
    if (!fullName) throw Errors.validation({ fullName: 'Nama lengkap wajib diisi' });
    const birthDate = identity.birthDate ?? null;
    if (birthDate && birthDate > new Date().toISOString().slice(0, 10)) {
      throw Errors.validation({ birthDate: 'Tanggal lahir tidak boleh di masa depan' });
    }
    return {
      fullName,
      gender: identity.gender,
      birthPlace: identity.birthPlace?.trim() || null,
      birthDate,
    };
  }
}
