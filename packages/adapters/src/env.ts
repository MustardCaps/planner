/** A secret or setting that config names by environment variable. Fails at startup, with the name. */
export function requireEnv(name: string, usedFor: string, env = process.env): string {
  const value = env[name];
  if (!value) throw new Error(`Environment variable ${name} is not set (needed for ${usedFor}).`);
  return value;
}

/** Loads an optional SDK on first use, with a clear message when it is not installed. */
export async function loadSdk<T>(pkg: string, load: () => Promise<T>, usedFor: string): Promise<T> {
  try {
    return await load();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ERR_MODULE_NOT_FOUND')
      throw new Error(`Install ${pkg} to use ${usedFor}: npm install ${pkg}`);
    throw e;
  }
}

/** ETags travel without quotes inside the app; services want them quoted. */
export const unquote = (etag: string | undefined): string =>
  (etag ?? '').replace(/^W\//, '').replace(/"/g, '');
export const quote = (etag: string): string => `"${etag}"`;
