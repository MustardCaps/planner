import { defineConfig } from 'tsup';

// One ESM file that any host adapter can wrap. Workspace packages are bundled in.
export default defineConfig({
  entry: ['src/main.ts', 'src/lambda.ts', 'src/azure.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  noExternal: [/^@planner\//],
  // Cloud SDKs stay out of the bundle: a deployment installs only the ones its config uses.
  external: [
    '@azure/storage-blob',
    '@azure/identity',
    '@aws-sdk/client-s3',
    'pg',
    '@anthropic-ai/sdk',
    'openai',
    '@microsoft/copilot-sdk',
  ],
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});
