import { blendingTemplate, productionTemplate } from './allocation.ts';
import { assignmentTemplate } from './assignment.ts';
import { generalTemplate } from './general.ts';
import { transportTemplate } from './transport.ts';
import type { Template } from './types.ts';

export * from './types.ts';
export { generalTemplate } from './general.ts';
export {
  productionTemplate,
  blendingTemplate,
  allocationModel,
  type AllocationParams,
  type AllocationLabels,
  type AllocationTemplate,
} from './allocation.ts';
export { transportTemplate, transportModel, transportBalance, type TransportParams } from './transport.ts';
export { assignmentTemplate, assignmentModel, type AssignmentParams } from './assignment.ts';

// Templates differ only in their parameter type; the registry holds them side by side.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTemplate = Template<any>;

/** Every template, in the order the picker lists them. */
export const templates: readonly AnyTemplate[] = Object.freeze([
  generalTemplate,
  productionTemplate,
  blendingTemplate,
  transportTemplate,
  assignmentTemplate,
]);

export function getTemplate(id: string): AnyTemplate | undefined {
  return templates.find(t => t.id === id);
}
