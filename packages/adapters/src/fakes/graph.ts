/** An in-process Microsoft Graph: a document library (driveItems with eTags) and a user directory. */

export interface GraphUserRow {
  displayName: string;
  mail: string | null;
  userPrincipalName: string;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

export class FakeGraph {
  readonly files = new Map<string, { data: string; etag: string }>();
  readonly requests: { method: string; url: string; headers: Headers }[] = [];
  users: GraphUserRow[] = [];
  /** Answer the next N requests with 429 (throttled). */
  throttle = 0;
  tokens = 0;
  private version = 0;
  readonly pageSize = 2;

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const headers = new Headers(init.headers);
    if (url.host === 'login.microsoftonline.com') {
      this.tokens += 1;
      return json(200, { access_token: `token-${this.tokens}`, expires_in: 3600 });
    }
    this.requests.push({ method, url: url.toString(), headers });
    if (
      headers.get('authorization') !== `Bearer token-${this.tokens}` &&
      !headers.get('authorization')?.startsWith('Bearer ')
    )
      return json(401, { error: 'no token' });
    if (this.throttle > 0) {
      this.throttle -= 1;
      return json(429, { error: 'slow down' }, { 'retry-after': '0' });
    }
    const path = decodeURIComponent(url.pathname).replace(/^\/v1\.0/, '');
    if (path === '/users') return this.usersRoute(url, headers);
    if (/^\/sites\/[^/]+\/drive$/.test(path)) return json(200, { id: 'drive1' });
    const m = /^\/drives\/drive1\/root:\/(.+?)(:\/content|:\/children)?$/.exec(path);
    if (!m) return json(404, { error: 'unknown route' });
    const [, key, suffix] = m as unknown as [string, string, string | undefined];
    if (suffix === ':/children') return this.children(key, url);
    if (suffix === ':/content')
      return method === 'PUT'
        ? this.upload(key, url, headers, init.body as string)
        : this.content(key);
    if (method === 'DELETE')
      return this.files.delete(key) ? new Response(null, { status: 204 }) : json(404, {});
    const file = this.files.get(key);
    return file ? json(200, { eTag: file.etag }) : json(404, { error: { code: 'itemNotFound' } });
  };

  private content(key: string): Response {
    const file = this.files.get(key);
    return file ? new Response(file.data) : json(404, {});
  }

  private upload(key: string, url: URL, headers: Headers, body: string): Response {
    const current = this.files.get(key);
    const behaviour = url.searchParams.get('@microsoft.graph.conflictBehavior');
    const ifMatch = headers.get('if-match');
    if (behaviour === 'fail' && current) return json(409, { error: { code: 'nameAlreadyExists' } });
    if (ifMatch !== null) {
      if (!current) return json(404, { error: { code: 'itemNotFound' } });
      if (current.etag !== ifMatch) return json(412, { error: { code: 'preconditionFailed' } });
    }
    // SharePoint eTags are quoted and look like "{GUID},3".
    const etag = `"{0F4C-${key.length}},${(this.version += 1)}"`;
    this.files.set(key, { data: body, etag });
    return json(201, { eTag: etag });
  }

  private children(dir: string, url: URL): Response {
    const names = new Map<string, boolean>(); // name -> is a folder
    for (const k of this.files.keys()) {
      if (!k.startsWith(`${dir}/`)) continue;
      const [first, ...rest] = k.slice(dir.length + 1).split('/');
      names.set(first!, rest.length > 0);
    }
    if (names.size === 0) return json(404, { error: { code: 'itemNotFound' } });
    const sorted = [...names].sort(([a], [b]) => a.localeCompare(b));
    const from = Number(url.searchParams.get('$skiptoken') ?? 0);
    const next = new URL(url);
    next.searchParams.set('$skiptoken', String(from + this.pageSize));
    return json(200, {
      value: sorted
        .slice(from, from + this.pageSize)
        .map(([name, folder]) => ({ name, ...(folder ? { folder: {} } : { file: {} }) })),
      ...(from + this.pageSize < sorted.length ? { '@odata.nextLink': next.toString() } : {}),
    });
  }

  private usersRoute(url: URL, headers: Headers): Response {
    if (headers.get('consistencylevel') !== 'eventual')
      return json(400, { error: 'ConsistencyLevel header missing' });
    const search = url.searchParams.get('$search');
    const filter = url.searchParams.get('$filter');
    let value = this.users;
    if (search) {
      const term = /displayName:([^"]*)"/.exec(search)?.[1]?.toLowerCase() ?? '';
      value = value.filter((u) =>
        [u.displayName, u.mail ?? '', u.userPrincipalName].some((f) =>
          f.toLowerCase().includes(term),
        ),
      );
    } else if (filter) {
      const start =
        /startsWith\(userPrincipalName,'([^']*)'\)/.exec(filter)?.[1]?.toLowerCase() ?? '\u0000';
      value = value.filter((u) => u.userPrincipalName.toLowerCase().startsWith(start));
    }
    return json(200, { value });
  }
}
