import { z } from 'zod';

export const REGION_LEVELS = ['kecamatan', 'kelurahan'] as const;
export type RegionLevel = (typeof REGION_LEVELS)[number];

export const regionQuerySchema = z.object({
  level: z.enum(REGION_LEVELS).optional(),
  parentId: z.string().uuid().optional(),
});

export interface RegionDto {
  id: string;
  code: string;
  name: string;
  level: RegionLevel;
  parentId: string | null;
}

export interface RegionMatch extends RegionDto {
  score: number;
}
