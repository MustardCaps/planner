import { lazy, Suspense } from 'react';

// Loaded only in development, so it never ships in the production build.
const Devtools = lazy(() =>
  import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
);

export function DevTools() {
  return import.meta.env.DEV ? (
    <Suspense fallback={null}>
      <Devtools buttonPosition="bottom-left" />
    </Suspense>
  ) : null;
}
