import { z } from 'zod';
import { quote, unquote } from '../env.js';
import {
  graphAppOptions,
  graphClient,
  graphSecret,
  graphToken,
  GraphError,
  type Graph,
} from '../graph.js';
import { BlobStorage, type BlobBackend } from './blob.js';
import { lazyStorage } from './lazy.js';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

export const sharepointOptions = graphAppOptions.extend({
  /** The SharePoint site (its Graph id). The app should hold only Sites.Selected, granted on this site. */
  siteId: z.string().min(1),
  /** Leave out to use the site's default document library. */
  driveId: z.string().optional(),
  /** Folder in the library that holds the planner's documents. */
  folder: z.string().min(1).default('planner'),
});

// A single upload call carries up to 4 MB, far more than any planner document.
const MAX_BYTES = 4 * 1024 * 1024;

const encode = (path: string) => path.split('/').map(encodeURIComponent).join('/');

async function fail(res: Response, what: string): Promise<never> {
  throw new GraphError(
    res.status,
    `${what} failed (${res.status}): ${(await res.text()).slice(0, 200)}`,
  );
}

/** Documents as files in a SharePoint document library, with the driveItem eTag as the etag. */
export function sharepointBackend(graph: Graph, driveId: string, folder: string): BlobBackend {
  const root = folder.replace(/^\/+|\/+$/g, '');
  const item = (key: string) => `/drives/${driveId}/root:/${encode(`${root}/${key}`)}`;

  async function children(dir: string, keys: string[]): Promise<void> {
    let next: string | undefined =
      `/drives/${driveId}/root:/${encode(dir)}:/children?$top=200&$select=name,folder,file`;
    while (next) {
      const res = await graph.request(next);
      if (res.status === 404) return;
      if (!res.ok) await fail(res, 'Listing SharePoint files');
      const page = (await res.json()) as {
        value: { name: string; folder?: unknown }[];
        '@odata.nextLink'?: string;
      };
      for (const entry of page.value) {
        if (entry.folder) await children(`${dir}/${entry.name}`, keys);
        else keys.push(`${dir}/${entry.name}`.slice(root.length + 1));
      }
      next = page['@odata.nextLink'];
    }
  }

  return {
    async read(key): Promise<StoredDoc | null> {
      // The eTag is read first, so a write in between only makes our next save a (safe) conflict.
      const meta = await graph.request(`${item(key)}?$select=eTag`);
      if (meta.status === 404) return null;
      if (!meta.ok) await fail(meta, 'Reading a SharePoint file');
      const etag = unquote(((await meta.json()) as { eTag: string }).eTag);
      const content = await graph.request(`${item(key)}:/content`);
      if (content.status === 404) return null;
      if (!content.ok) await fail(content, 'Reading a SharePoint file');
      return { data: await content.text(), etag };
    },
    async write(key, data, c: PutOptions) {
      if (Buffer.byteLength(data) > MAX_BYTES)
        throw new Error(`${key} is larger than 4 MB, too big for the sharepoint adapter`);
      const behaviour = c.ifNoneMatch ? 'fail' : 'replace';
      const res = await graph.request(
        `${item(key)}:/content?@microsoft.graph.conflictBehavior=${behaviour}`,
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/octet-stream',
            ...(c.ifMatch !== undefined ? { 'if-match': quote(c.ifMatch) } : {}),
          },
          body: data,
        },
      );
      // 412 = eTag changed; 409 = already exists; 404 = ifMatch on a file that isn't there.
      if (
        res.status === 412 ||
        res.status === 409 ||
        (res.status === 404 && c.ifMatch !== undefined)
      )
        throw new ConflictError();
      if (!res.ok) await fail(res, 'Writing a SharePoint file');
      return { etag: unquote(((await res.json()) as { eTag: string }).eTag) };
    },
    async list(prefix) {
      const keys: string[] = [];
      const dir = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/')) : '';
      await children(dir ? `${root}/${dir}` : root, keys);
      return keys.filter((k) => k.startsWith(prefix)).sort();
    },
    async remove(key) {
      const res = await graph.request(item(key), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) await fail(res, 'Deleting a SharePoint file');
    },
  };
}

/** `sharepoint`: for companies whose approved store is a SharePoint document library. */
export function sharepointStorage(input: unknown, env = process.env): Storage {
  const o = sharepointOptions.parse(input);
  const secret = graphSecret(o, 'the sharepoint storage adapter', env);
  return lazyStorage(async () => {
    const graph = graphClient(graphToken(o, secret));
    let driveId = o.driveId;
    if (!driveId) {
      const res = await graph.request(`/sites/${encodeURIComponent(o.siteId)}/drive?$select=id`);
      if (!res.ok) await fail(res, 'Finding the SharePoint document library');
      driveId = ((await res.json()) as { id: string }).id;
    }
    return new BlobStorage(sharepointBackend(graph, driveId, o.folder));
  });
}
