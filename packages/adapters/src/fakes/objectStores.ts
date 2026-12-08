import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import type { AzureBlobLike, AzureContainerLike } from '../storage/azureBlob.js';
import type { S3Like } from '../storage/s3.js';

/** In-process stand-ins for Azure Blob and S3. They follow the services' conditional-write rules. */

const azureError = (statusCode: number) =>
  Object.assign(new Error(`Azure ${statusCode}`), { statusCode });
const s3Error = (name: string, status: number) =>
  Object.assign(new Error(name), { name, $metadata: { httpStatusCode: status } });

export class FakeAzureContainer implements AzureContainerLike {
  readonly blobs = new Map<string, { data: string; etag: string }>();
  private version = 0;

  getBlockBlobClient(name: string): AzureBlobLike {
    return {
      download: async () => {
        const blob = this.blobs.get(name);
        if (!blob) throw azureError(404);
        // Azure hands etags back in quotes.
        return {
          etag: `"${blob.etag}"`,
          readableStreamBody: Readable.from([Buffer.from(blob.data)]),
        };
      },
      upload: async (body, _length, options) => {
        const current = this.blobs.get(name);
        const { ifMatch, ifNoneMatch } = options?.conditions ?? {};
        if (ifNoneMatch === '*' && current) throw azureError(409);
        if (ifMatch !== undefined) {
          if (!current) throw azureError(404);
          if (`"${current.etag}"` !== ifMatch) throw azureError(412);
        }
        const etag = `0x8D${(this.version += 1)}`;
        this.blobs.set(name, { data: body, etag });
        return { etag: `"${etag}"` };
      },
      deleteIfExists: async () => this.blobs.delete(name),
    };
  }

  async *listBlobsFlat({ prefix = '' }: { prefix?: string }) {
    for (const name of [...this.blobs.keys()].sort()) if (name.startsWith(prefix)) yield { name };
  }
}

const md5 = (data: string) => createHash('md5').update(data).digest('hex');

export class FakeS3 implements S3Like {
  readonly objects = new Map<string, string>();
  readonly pageSize = 3; // small, so listing has to follow continuation tokens

  async send(command: unknown): Promise<unknown> {
    const { name } = (command as object).constructor;
    const input = (command as { input: Record<string, string | undefined> }).input;
    const key = input.Key!;
    const current = this.objects.get(key);
    switch (name) {
      case 'GetObjectCommand':
        if (current === undefined) throw s3Error('NoSuchKey', 404);
        return {
          ETag: `"${md5(current)}"`,
          Body: { transformToString: async () => current },
        };
      case 'PutObjectCommand': {
        if (input.IfNoneMatch === '*' && current !== undefined)
          throw s3Error('PreconditionFailed', 412);
        if (input.IfMatch !== undefined) {
          if (current === undefined) throw s3Error('NoSuchKey', 404);
          if (`"${md5(current)}"` !== input.IfMatch) throw s3Error('PreconditionFailed', 412);
        }
        this.objects.set(key, input.Body!);
        return { ETag: `"${md5(input.Body!)}"` };
      }
      case 'DeleteObjectCommand':
        this.objects.delete(key);
        return {};
      case 'ListObjectsV2Command': {
        const all = [...this.objects.keys()].filter((k) => k.startsWith(input.Prefix ?? '')).sort();
        const from = Number(input.ContinuationToken ?? 0);
        const page = all.slice(from, from + this.pageSize);
        const more = from + this.pageSize < all.length;
        return {
          Contents: page.map((Key) => ({ Key })),
          IsTruncated: more,
          NextContinuationToken: more ? String(from + this.pageSize) : undefined,
        };
      }
      default:
        throw new Error(`FakeS3 does not know ${name}`);
    }
  }
}
