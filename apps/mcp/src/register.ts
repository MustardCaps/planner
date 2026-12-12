import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { caller, ToolError, type McpBackend, type McpUser } from './backend.js';
import { toolDefinitions } from './tools.js';

const text = (value: unknown) => ({
  content: [
    {
      type: 'text' as const,
      text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    },
  ],
});

/** Registers every tool. Each answers with its result, or `isError` carrying the API's message. */
export function registerTools(server: McpServer, backend: McpBackend, user: McpUser): void {
  for (const tool of toolDefinitions(caller(backend, user))) {
    const config = { description: tool.description, annotations: tool.annotations };
    const run = async (args: Record<string, unknown>) => {
      try {
        return text(await tool.run(args));
      } catch (e) {
        if (e instanceof ToolError)
          return { isError: true as const, content: [{ type: 'text' as const, text: e.message }] };
        throw e;
      }
    };
    // A tool without arguments is called with no input at all, so its schema is left off.
    if (Object.keys(tool.input).length === 0) server.registerTool(tool.name, config, () => run({}));
    else server.registerTool(tool.name, { ...config, inputSchema: tool.input }, run);
  }
}
