# Copilot instructions

This repo is **Planner**, a self-scheduling team project planner. Follow `CLAUDE.md` in the repo
root (same rules for every AI assistant) and treat `docs/BUILD_SPEC.md` as the source of truth.

Most important:
- Build one phase at a time and stop at the end of each phase for review.
- Never commit, push, deploy or create repos without asking.
- Clean-room build; nothing company-specific in the core; no secrets in the repo.
- Stack: Vite + React + TypeScript, Axios + TanStack Query, Zustand (UI state only),
  TanStack Table, Tailwind + Radix UI, plain Node API, Zod, Vitest, Playwright, ESLint, Prettier.
- Dates: Temporal, imported only from `packages/schema/src/temporal.ts` (native or polyfill).
  No legacy `Date`, no `date-fns`.
