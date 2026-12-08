import { z } from 'zod';
import { loadSdk, quote, requireEnv, unquote } from '../env.js';
import { BlobStorage, type BlobBackend } from './blob.js';
import { lazyStorage } from './lazy.js';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

export const azureBlobOptions = z
  .object({
    container: z.string().min(1),
    /** Name of the env var holding a connection string (also how Azurite is reached). */
    connectionStringEnv: z.string().min(1).optional(),
    /** Or an account URL, signed in with the host's managed identity / developer login. */
    accountUrl: z.url().optional(),
  })
  .refine((o) => !!o.connectionStringEnv !== !!o.accountUrl, {
    message: 'Set exactly one of connectionStringEnv or accountUrl',
  });
export type AzureBlobOptions = z.infer<typeof azureBlobOptions>;

/** The slice of the Azure SDK's BlockBlobClient that we use (so tests can stand in for it). */
export interface AzureBlobLike {
  download(): Promise<{ etag?: string; readableStreamBody?: AsyncIterable<Buffer | string> }>;
  upload(
    body: string,
    length: number,
    options?: { conditions?: { ifMatch?: string; ifNoneMatch?: string } },
  ): Promise<{ etag?: string }>;
  deleteIfExists(): Promise<unknown>;
}
export interface AzureContainerLike {
  getBlockBlobClient(name: string): AzureBlobLike;
  listBlobsFlat(options: { prefix?: string }): AsyncIterable<{ name: string }>;
}

const status = (e: unknown): number | undefined => (e as { statusCode?: number }).statusCode;

async function text(body: AsyncIterable<Buffer | string> | undefined): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of body ?? []) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}

export function azureBlobBackend(container: AzureContainerLike): BlobBackend {
  return {
    async read(key): Promise<StoredDoc | null> {
      try {
        const res = await container.getBlockBlobClient(key).download();
        return { data: await text(res.readableStreamBody), etag: unquote(res.etag) };
      } catch (e) {
        if (status(e) === 404) return null;
        throw e;
      }
    },
    async write(key, data, c: PutOptions) {
      const conditions: { ifMatch?: string; ifNoneMatch?: string } = {};
      if (c.ifMatch !== undefined) conditions.ifMatch = quote(c.ifMatch);
      if (c.ifNoneMatch) conditions.ifNoneMatch = '*';
      try {
        const res = await container
          .getBlockBlobClient(key)
          .upload(data, Buffer.byteLength(data), { conditions });
        return { etag: unquote(res.etag) };
      } catch (e) {
        // 412 = the etag didn't match; 409 = the blob already exists; 404 = ifMatch on a missing blob.
        const code = status(e);
        if (code === 412 || code === 409 || (code === 404 && c.ifMatch !== undefined))
          throw new ConflictError();
        throw e;
      }
    },
    async list(prefix) {
      const names: string[] = [];
      for await (const b of container.listBlobsFlat({ prefix })) names.push(b.name);
      return names.sort();
    },
    async remove(key) {
      await container.getBlockBlobClient(key).deleteIfExists();
    },
  };
}

/** `azure-blob`: one blob per document in a container. */
export function azureBlobStorage(input: unknown, env = process.env): Storage {
  const o = azureBlobOptions.parse(input);
  const connectionString = o.connectionStringEnv
    ? requireEnv(o.connectionStringEnv, 'the azure-blob storage adapter', env)
    : undefined;
  return lazyStorage(async () => {
    const sdk = await loadSdk(
      '@azure/storage-blob',
      () => import('@azure/storage-blob'),
      'the azure-blob storage adapter',
    );
    const service = connectionString
      ? sdk.BlobServiceClient.fromConnectionString(connectionString)
      : new sdk.BlobServiceClient(
          o.accountUrl!,
          new (
            await loadSdk(
              '@azure/identity',
              () => import('@azure/identity'),
              'the azure-blob adapter with accountUrl',
            )
          ).DefaultAzureCredential(),
        );
    return new BlobStorage(azureBlobBackend(service.getContainerClient(o.container)));
  });
}
