import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from './config.js';
import { fixedClock } from './clock.js';
import { RegistryError, resolveStorage } from './registry.js';

const example = JSON.parse(
  readFileSync(new URL('../../../planner.config.example.json', import.meta.url), 'utf8'),
);

describe('config', () => {
  it('accepts the example config', () => {
    const c = parseConfig(example);
    expect(c.ai.maxToolCalls).toBe(10);
    expect(c.restore.drainSeconds).toBe(60);
  });

  it('names exactly what is wrong', () => {
    const bad = {
      ...example,
      org: { ...example.org, theme: { accent: 'red' } },
      storage: undefined,
    };
    expect(() => parseConfig(bad)).toThrow(ConfigError);
    try {
      parseConfig(bad);
    } catch (e) {
      expect((e as Error).message).toContain('org.theme.accent');
      expect((e as Error).message).toContain('storage');
    }
  });

  it('resolves built-in storage and rejects unknown ones', () => {
    expect(
      resolveStorage(parseConfig({ ...example, storage: { adapter: 'memory' } })),
    ).toBeDefined();
    expect(() => resolveStorage(parseConfig({ ...example, storage: { adapter: 'nope' } }))).toThrow(
      RegistryError,
    );
  });
});

describe('clock', () => {
  it('fixed clock can move forward a day', () => {
    const c = fixedClock('2026-12-06');
    expect(c.today()).toBe('2026-12-06');
    c.set('2026-12-07');
    expect(c.today()).toBe('2026-12-07');
  });
});
