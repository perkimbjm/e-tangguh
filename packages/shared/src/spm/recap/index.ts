import { recap5A3 } from './recap-5a3';
import { recap5A4 } from './recap-5a4';
import { recap5A6 } from './recap-5a6';
import type { RecapContext, RecapFormCode, RecapLayout } from './types';

export * from './types';
export { decodeCellKey, encodeCellKey } from './cell-key';
export { rowKeys } from './rows';
export { recap5A3, recap5A4, recap5A6 };

export const RECAP_BUILDERS: Record<RecapFormCode, (ctx: RecapContext) => RecapLayout> = {
  '5.A.3': recap5A3,
  '5.A.4': recap5A4,
  '5.A.6': recap5A6,
};
