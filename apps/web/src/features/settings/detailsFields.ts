import { dateString } from '@planner/schema';
import { z } from 'zod';
import type { ProjectDetails } from '@/features/workplan/planEdits';

export interface DetailsFormValues {
  name: string;
  description: string;
  idPrefix: string;
  startDate: string;
  targetLaunch: string;
  launchMilestoneId: string;
}

export const detailsSchema = z.object({
  name: z.string().trim().min(1, 'Give the project a name').max(200),
  description: z.string(),
  idPrefix: z
    .string()
    .trim()
    .min(1, 'Enter a short prefix, like CP')
    .max(8, 'At most 8 characters')
    .regex(/^[A-Za-z0-9]+$/, 'Letters and numbers only'),
  startDate: z.string().refine((s) => dateString.safeParse(s).success, 'Pick the start date'),
  targetLaunch: z
    .string()
    .refine((s) => s === '' || dateString.safeParse(s).success, 'Pick a date'),
  launchMilestoneId: z.string(),
});

export const toValues = (p: ProjectDetails): DetailsFormValues => ({
  name: p.name,
  description: p.description,
  idPrefix: p.idPrefix,
  startDate: p.startDate,
  targetLaunch: p.targetLaunch ?? '',
  launchMilestoneId: p.launchMilestoneId ?? '',
});

export const toDetails = (v: DetailsFormValues): ProjectDetails => ({
  name: v.name.trim(),
  description: v.description,
  idPrefix: v.idPrefix.trim().toUpperCase(),
  startDate: v.startDate,
  targetLaunch: v.targetLaunch === '' ? null : v.targetLaunch,
  launchMilestoneId: v.launchMilestoneId === '' ? null : v.launchMilestoneId,
});
