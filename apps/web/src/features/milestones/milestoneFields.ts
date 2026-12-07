import { dateString } from '@planner/schema';
import { z } from 'zod';
import type { Milestone } from '@/features/workplan/planEdits';

export interface MilestoneFormValues {
  name: string;
  acceptance: string;
  notes: string;
  ownerAlias: string;
  target: string;
  confidence: '' | 'High' | 'Medium' | 'Low';
}

export const milestoneFormSchema = z.object({
  name: z.string().trim().min(1, 'Give the milestone a name'),
  acceptance: z.string(),
  notes: z.string(),
  ownerAlias: z.string(),
  target: z.string().refine((s) => s === '' || dateString.safeParse(s).success, 'Pick a date'),
  confidence: z.enum(['', 'High', 'Medium', 'Low']),
});

export const toFormValues = (m: Milestone | null): MilestoneFormValues => ({
  name: m?.name ?? '',
  acceptance: m?.acceptance ?? '',
  notes: m?.notes ?? '',
  ownerAlias: m?.ownerAlias ?? '',
  target: m?.target ?? '',
  confidence: m?.confidence ?? '',
});

export const toPatch = (v: MilestoneFormValues): Partial<Milestone> => ({
  name: v.name.trim(),
  acceptance: v.acceptance,
  notes: v.notes,
  ownerAlias: v.ownerAlias === '' ? null : v.ownerAlias,
  target: v.target === '' ? null : v.target,
  confidence: v.confidence === '' ? null : v.confidence,
});
