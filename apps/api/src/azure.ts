import { buildApp } from './app.js';
import { azureFunctionsHost } from './host/azureFunctions.js';

/** Entry point for the `azure-functions` host: the function app calls this once at start-up. */
export async function createHandler() {
  const { api } = await buildApp();
  return azureFunctionsHost(api);
}
