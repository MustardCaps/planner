/** The session settings the adapter sends, as far as tests look at them. */
export interface SeenSession {
  systemMessage: { content: string };
  tools: {
    definitions: {
      name: string;
      handler: (args: unknown, invocation: unknown) => Promise<unknown>;
    }[];
    availableTools: { items: string[] };
    excludedTools: { items: string[] };
  };
  permissions: { onRequest: (req: { kind: string }, invocation: unknown) => unknown };
}

/** What the stand-in Copilot SDK was asked to do, so tests can check the guards. */
export interface CopilotSeen {
  client?: Record<string, unknown>;
  session?: SeenSession;
}
export type CopilotStep =
  { text: string } | { tool: string; input: unknown; then: string } | { fail: string };

/**
 * A stand-in for the parts of `@microsoft/copilot-sdk` the adapter uses. Like the real runtime it
 * runs the tool handler itself, then writes the reply.
 */
export function fakeCopilotSdk(next: () => CopilotStep, seen: CopilotSeen = {}) {
  class CopilotClient {
    constructor(options: Record<string, unknown>) {
      seen.client = options;
    }
    async start() {}
    async createSession(config: SeenSession) {
      seen.session = config;
      const handlers = new Map<string, (e: unknown) => void>();
      const emit = (type: string, data: unknown) => handlers.get(type)?.({ type, data });
      return {
        on: (type: string, h: (e: unknown) => void) => void handlers.set(type, h),
        abort: async () => {},
        disconnect: async () => {},
        async sendAndWait() {
          const step = next();
          if ('fail' in step) return emit('session.error', { message: step.fail });
          if ('tool' in step) {
            const tool = config.tools.definitions.find(
              (t: { name: string }) => t.name === step.tool,
            );
            await tool!.handler(step.input, {});
            return emit('assistant.message_delta', { deltaContent: step.then });
          }
          emit('assistant.message_delta', { deltaContent: step.text });
        },
      };
    }
  }
  class ToolSet {
    items: string[] = [];
    addCustom(n: string) {
      this.items.push(`custom:${n}`);
      return this;
    }
    addBuiltIn(n: string) {
      this.items.push(`builtin:${n}`);
      return this;
    }
    addMcp(n: string) {
      this.items.push(`mcp:${n}`);
      return this;
    }
  }
  return {
    CopilotClient,
    ToolSet,
    RuntimeConnection: { forDefault: (o: unknown) => ({ default: o }) },
    defineTool: (name: string, c: Record<string, unknown>) => ({ name, ...c }),
  } as never;
}
