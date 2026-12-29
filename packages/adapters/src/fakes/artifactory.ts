/**
 * An in-process Artifactory generic repository: deploy (PUT), download (GET), delete and the
 * storage "list" API. Like the real service it has no conditional writes: the last PUT wins.
 * Every call yields first, so writers interleave as they would over a network.
 */
export class FakeArtifactory {
  readonly files = new Map<string, string>();
  readonly requests: { method: string; url: string; headers: Headers }[] = [];

  constructor(
    private readonly base = 'https://artifacts.example.test/artifactory',
    private readonly token = 'test-token',
  ) {}

  fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    await new Promise((r) => setTimeout(r, 0));
    const method = init.method ?? 'GET';
    const headers = new Headers(init.headers);
    this.requests.push({ method, url: input, headers });
    if (headers.get('authorization') !== `Bearer ${this.token}`)
      return new Response('{"errors":[{"status":401}]}', { status: 401 });
    const url = new URL(input);
    const path = decodeURIComponent(url.pathname.slice(new URL(this.base).pathname.length));
    if (path.startsWith('/api/storage/')) return this.list(path.slice('/api/storage/'.length));
    const name = path.replace(/^\/+/, '');
    if (method === 'PUT') {
      this.files.set(name, String(init.body));
      return new Response('{}', { status: 201 });
    }
    if (method === 'DELETE')
      return new Response(null, { status: this.files.delete(name) ? 204 : 404 });
    const data = this.files.get(name);
    return data === undefined ? new Response('', { status: 404 }) : new Response(data);
  };

  private list(dir: string): Response {
    const prefix = dir.replace(/\/+$/, '') + '/';
    const files = [...this.files.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((k) => ({
        uri: '/' + k.slice(prefix.length).split('/').map(encodeURIComponent).join('/'),
        folder: false,
      }));
    if (files.length === 0) return new Response('', { status: 404 });
    return Response.json({ uri: dir, files });
  }
}
