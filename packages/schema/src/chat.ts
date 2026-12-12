import { z } from 'zod';
import { id } from './common.js';
import { instantString } from './dates.js';
import { mutationOutcome } from './mutation.js';

/** POST /chat: the whole conversation each time, because the server keeps nothing between messages. */
export const chatInput = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(20000) }))
    .min(1)
    .max(60)
    .refine((m) => m.at(-1)?.role === 'user', 'The last message must be from the user'),
  /** The project open on screen, so "what's slipping here?" means something. */
  projectId: id.optional(),
});
export type ChatInput = z.infer<typeof chatInput>;

/** A stored preview as the panel shows it. */
export const proposal = z.object({ id, expiresAt: instantString, outcome: mutationOutcome });
export type Proposal = z.infer<typeof proposal>;

/** The reply to /chat is one of these per line. */
export const chatEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string() }),
  /** The model is looking something up. */
  z.object({ type: z.literal('tool'), name: z.string() }),
  z.object({ type: z.literal('proposal'), proposal }),
  z.object({ type: z.literal('error'), message: z.string() }),
  z.object({ type: z.literal('done') }),
]);
export type ChatEvent = z.infer<typeof chatEvent>;

/** POST /previews/:id/apply. When nothing was applied, `preview` is a new one to approve. */
export const applyResult = z.discriminatedUnion('applied', [
  z.object({ applied: z.literal(true), outcome: mutationOutcome }),
  z.object({ applied: z.literal(false), reason: z.string(), preview: proposal.nullable() }),
]);
export type ApplyResult = z.infer<typeof applyResult>;
