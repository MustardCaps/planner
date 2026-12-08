import type * as S3 from '@aws-sdk/client-s3';
import { z } from 'zod';
import { loadSdk, quote, requireEnv, unquote } from '../env.js';
import { BlobStorage, type BlobBackend } from './blob.js';
import { lazyStorage } from './lazy.js';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

export const s3Options = z.object({
  bucket: z.string().min(1),
  /** Keeps several planners in one bucket. */
  prefix: z.string().default(''),
  region: z.string().optional(),
  /** For S3-compatible stores such as MinIO. */
  endpoint: z.url().optional(),
  forcePathStyle: z.boolean().default(false),
  /** Env var names. Leave out to use the host's role / default credential chain. */
  accessKeyIdEnv: z.string().optional(),
  secretAccessKeyEnv: z.string().optional(),
});

type Sdk = Pick<
  typeof S3,
  'GetObjectCommand' | 'PutObjectCommand' | 'ListObjectsV2Command' | 'DeleteObjectCommand'
>;
/** The slice of S3Client that we use (so tests can stand in for it). */
export interface S3Like {
  send(command: unknown): Promise<unknown>;
}
interface ErrorLike {
  name?: string;
  $metadata?: { httpStatusCode?: number };
}
const code = (e: unknown): number | undefined => (e as ErrorLike).$metadata?.httpStatusCode;
const named = (e: unknown, ...names: string[]) => names.includes((e as ErrorLike).name ?? '');

export function s3Backend(client: S3Like, sdk: Sdk, bucket: string, prefix = ''): BlobBackend {
  const Key = (key: string) => prefix + key;
  const send = <T>(command: unknown) => client.send(command) as Promise<T>;
  return {
    async read(key): Promise<StoredDoc | null> {
      try {
        const out = await send<{ Body: { transformToString(): Promise<string> }; ETag?: string }>(
          new sdk.GetObjectCommand({ Bucket: bucket, Key: Key(key) }),
        );
        return { data: await out.Body.transformToString(), etag: unquote(out.ETag) };
      } catch (e) {
        if (named(e, 'NoSuchKey', 'NotFound') || code(e) === 404) return null;
        throw e;
      }
    },
    async write(key, data, c: PutOptions) {
      try {
        const out = await send<{ ETag?: string }>(
          new sdk.PutObjectCommand({
            Bucket: bucket,
            Key: Key(key),
            Body: data,
            ContentType: 'application/json',
            ...(c.ifMatch !== undefined ? { IfMatch: quote(c.ifMatch) } : {}),
            ...(c.ifNoneMatch ? { IfNoneMatch: '*' } : {}),
          }),
        );
        return { etag: unquote(out.ETag) };
      } catch (e) {
        // 412 = precondition failed; 409 = another write to this key is in flight; 404 = ifMatch on a missing key.
        if (
          named(e, 'PreconditionFailed', 'ConditionalRequestConflict') ||
          code(e) === 412 ||
          code(e) === 409 ||
          (c.ifMatch !== undefined && (named(e, 'NoSuchKey') || code(e) === 404))
        )
          throw new ConflictError();
        throw e;
      }
    },
    async list(wanted) {
      const keys: string[] = [];
      let token: string | undefined;
      do {
        const out = await send<{
          Contents?: { Key?: string }[];
          IsTruncated?: boolean;
          NextContinuationToken?: string;
        }>(
          new sdk.ListObjectsV2Command({
            Bucket: bucket,
            Prefix: Key(wanted),
            ContinuationToken: token,
          }),
        );
        for (const o of out.Contents ?? []) if (o.Key) keys.push(o.Key.slice(prefix.length));
        token = out.IsTruncated ? out.NextContinuationToken : undefined;
      } while (token);
      return keys.sort();
    },
    async remove(key) {
      await send(new sdk.DeleteObjectCommand({ Bucket: bucket, Key: Key(key) }));
    },
  };
}

/** `s3`: one object per document. Uses S3 conditional writes (If-Match / If-None-Match). */
export function s3Storage(input: unknown, env = process.env): Storage {
  const o = s3Options.parse(input);
  const credentials =
    o.accessKeyIdEnv && o.secretAccessKeyEnv
      ? {
          accessKeyId: requireEnv(o.accessKeyIdEnv, 'the s3 storage adapter', env),
          secretAccessKey: requireEnv(o.secretAccessKeyEnv, 'the s3 storage adapter', env),
        }
      : undefined;
  return lazyStorage(async () => {
    const sdk = await loadSdk(
      '@aws-sdk/client-s3',
      () => import('@aws-sdk/client-s3'),
      'the s3 storage adapter',
    );
    const client = new sdk.S3Client({
      region: o.region ?? env.AWS_REGION ?? 'us-east-1',
      endpoint: o.endpoint,
      forcePathStyle: o.forcePathStyle,
      credentials,
    });
    return new BlobStorage(s3Backend(client, sdk, o.bucket, o.prefix));
  });
}
