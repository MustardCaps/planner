import type { DirectoryProvider } from './types.js';

/** No company directory: people are added by hand on the People page. */
export const manualDirectory = (): DirectoryProvider => ({
  searchable: false,
  search: async () => [],
  get: async () => null,
});
