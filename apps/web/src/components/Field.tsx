import type { ReactNode } from 'react';

interface Props {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}

/** A labelled form control with its validation message underneath. */
export function Field({ label, error, children }: Props) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {error && (
        <span role="alert" className="mt-1 block text-red-700">
          {error}
        </span>
      )}
    </label>
  );
}
