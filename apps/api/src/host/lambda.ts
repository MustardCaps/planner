import type { Api } from '../core/handler.js';
import { lowerCaseHeaders, runApi } from './protocol.js';

/** An API Gateway HTTP API (payload v2) or Lambda function URL event: the parts we read. */
export interface LambdaEvent {
  rawPath: string;
  requestContext: { http: { method: string } };
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
}
export interface LambdaResult {
  statusCode: number;
  headers: Record<string, string>;
  body?: string;
}

/** `aws-lambda` host: `export const handler = lambdaHost(api)`. The static site is served by S3/CloudFront. */
export const lambdaHost =
  (api: Api) =>
  async (event: LambdaEvent): Promise<LambdaResult> => {
    const body =
      event.body && event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body;
    const res = await runApi(api, {
      method: event.requestContext.http.method,
      path: event.rawPath,
      headers: lowerCaseHeaders(Object.entries(event.headers ?? {})),
      body,
    });
    return { statusCode: res.status, headers: res.headers, body: res.body };
  };
