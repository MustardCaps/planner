import { dateString } from '@planner/schema';
import { z } from 'zod';
import type { RaidItem } from './raidEdits';

const level = z.enum(['', 'High', 'Medium', 'Low']);

export interface RaidFormValues {
  type: string;
  description: string;
  probability: '' | 'High' | 'Medium' | 'Low';
  impact: '' | 'High' | 'Medium' | 'Low';
  mitigation: string;
  ownerAlias: string;
  trigger: string;
  due: string;
  status: string;
  escalated: boolean;
  relatedTaskIds: string[];
}

export const raidFormSchema = z.object({
  type: z.string().min(1),
  description: z.string().trim().min(1, 'Describe it in a sentence'),
  probability: level,
  impact: level,
  mitigation: z.string(),
  ownerAlias: z.string(),
  trigger: z.string(),
  due: z.string().refine((s) => s === '' || dateString.safeParse(s).success, 'Pick a date'),
  status: z.string().min(1),
  escalated: z.boolean(),
  relatedTaskIds: z.array(z.string()),
});

export const toFormValues = (
  item: RaidItem | null,
  defaults: { type: string; status: string },
): RaidFormValues => ({
  type: item?.type ?? defaults.type,
  description: item?.description ?? '',
  probability: item?.probability ?? '',
  impact: item?.impact ?? '',
  mitigation: item?.mitigation ?? '',
  ownerAlias: item?.ownerAlias ?? '',
  trigger: item?.trigger ?? '',
  due: item?.due ?? '',
  status: item?.status ?? defaults.status,
  escalated: item?.escalated ?? false,
  relatedTaskIds: item?.relatedTaskIds ?? [],
});

/** An issue has already happened, so only a Risk keeps a probability. */
export const toPatch = (v: RaidFormValues): Partial<RaidItem> => ({
  type: v.type,
  description: v.description.trim(),
  probability: v.type === 'Risk' && v.probability !== '' ? v.probability : null,
  impact: v.impact === '' ? null : v.impact,
  mitigation: v.mitigation,
  ownerAlias: v.ownerAlias === '' ? null : v.ownerAlias,
  trigger: v.trigger,
  due: v.due === '' ? null : v.due,
  status: v.status,
  escalated: v.escalated,
  relatedTaskIds: v.relatedTaskIds,
});
