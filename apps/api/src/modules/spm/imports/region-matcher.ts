import type { RegionChoice } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { RegionsRepository, normalizeRegionName } from '../../regions/regions.repository';

export const AUTO_MATCH = 0.9;
export const CHOICE_MATCH = 0.5;

export type RegionResolution =
  | { status: 'ok'; kelurahanId: string }
  | { status: 'choice' }
  | { status: 'unknown' };

export function spellingKey(text: string): string {
  return normalizeRegionName(text);
}

/**
 * Pemadan nama kelurahan berbasis trigram: skor ≥ 0,9 otomatis; 0,5-0,9 ditawarkan untuk
 * dipilih; di bawahnya `WILAYAH_TIDAK_DIKENAL`. Pilihan operator berlaku untuk semua baris
 * berejaan sama.
 */
@Injectable()
export class RegionMatcher {
  constructor(private readonly regions: RegionsRepository) {}

  async resolve(
    spellings: Map<string, number>,
    previous: RegionChoice[],
  ): Promise<{ map: Map<string, RegionResolution>; choices: RegionChoice[] }> {
    const prev = new Map(previous.map((c) => [c.spelling, c]));
    const map = new Map<string, RegionResolution>();
    const choices: RegionChoice[] = [];
    for (const [spelling, rows] of spellings) {
      const earlier = prev.get(spelling);
      if (earlier) {
        choices.push({ ...earlier, rows });
        map.set(spelling, earlier.chosenId ? { status: 'ok', kelurahanId: earlier.chosenId } : { status: 'choice' });
        continue;
      }
      const candidates = await this.regions.matchByName(spelling, 'kelurahan', 5);
      const best = candidates[0];
      if (best && (best.score >= AUTO_MATCH || normalizeRegionName(best.name) === spelling)) {
        map.set(spelling, { status: 'ok', kelurahanId: best.id });
      } else if (best && best.score >= CHOICE_MATCH) {
        map.set(spelling, { status: 'choice' });
        choices.push({
          spelling,
          rows,
          chosenId: null,
          candidates: candidates
            .filter((c) => c.score >= CHOICE_MATCH)
            .map((c) => ({ id: c.id, name: c.name, score: Math.round(c.score * 100) / 100 })),
        });
      } else {
        map.set(spelling, { status: 'unknown' });
      }
    }
    return { map, choices };
  }
}
