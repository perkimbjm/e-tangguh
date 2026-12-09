import { form5A1 } from './form-5a1';
import { form5A2 } from './form-5a2';
import type { FormDefinition } from './types';

export * from './types';
export { form5A1, form5A2 };

export const FORM_DEFINITIONS: Record<string, FormDefinition> = {
  [form5A1.formCode]: form5A1,
  [form5A2.formCode]: form5A2,
};
