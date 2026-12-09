import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';

export interface VerifiedVolunteer {
  personId: string;
  /** Sertifikasi dari bukti (evidences) yang sudah diverifikasi. */
  certifications: string | null;
}

/**
 * Sumber relawan terverifikasi (fitur 001, modul relawan). Antarmuka ini sengaja dipisah agar
 * modul relawan dapat menyambungkan implementasi nyata tanpa mengubah modul petugas.
 */
export abstract class VolunteerSource {
  abstract getVerified(volunteerId: string): Promise<VerifiedVolunteer>;
}

/** Implementasi sementara: modul relawan belum tersedia di repositori ini. */
@Injectable()
export class UnavailableVolunteerSource extends VolunteerSource {
  getVerified(_volunteerId: string): Promise<VerifiedVolunteer> {
    return Promise.reject(
      Errors.notImplemented(
        'Pemilihan dari basis data relawan belum tersedia: modul relawan (fitur 001) belum tersambung. Tambahkan petugas secara manual.',
      ),
    );
  }
}
