import type { Api } from '../core/handler.js';
import { lowerCaseHeaders, runApi } from './protocol.js';

/** The parts of an Azure Functions (v4 model) HttpRequest that we read. */
export interface AzureRequest {
  method: string;
  url: string;
  headers: { forEach(callback: (value: string, key: string) => void): void };
  text(): Promise<string>;
}
export interface AzureResponse {
  status: number;
  headers: Record<string, string>;
  body?: string;
}

/**
 * `azure-functions` host. The function app registers it:
 * `app.http('api', { route: 'api/{*rest}', handler: azureFunctionsHost(api) })`
 * (see deploy/templates/azure). The static site is served by Static Web Apps or Blob hosting.
 */
export const azureFunctionsHost =
  (api: Api) =>
  async (request: AzureRequest): Promise<AzureResponse> => {
    const headers: [string, string][] = [];
    request.headers.forEach((value, key) => headers.push([key, value]));
    const res = await runApi(api, {
      method: request.method,
      path: new URL(request.url).pathname,
      headers: lowerCaseHeaders(headers),
      body: (await request.text()) || undefined,
    });
    return { status: res.status, headers: res.headers, body: res.body };
  };
