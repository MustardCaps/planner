import { describe, expect, it } from 'vitest';
import { joinAliases, parseAliases } from '@/lib';

describe('parseAliases', () => {
  it('splits on commas and spaces, trims, and removes duplicates', () => {
    expect(parseAliases('ed, vic ,ed  dana')).toEqual(['ed', 'vic', 'dana']);
  });

  it('returns an empty list for empty input', () => {
    expect(parseAliases('')).toEqual([]);
    expect(parseAliases(' , ,')).toEqual([]);
  });
});

describe('joinAliases', () => {
  it('joins with a comma and a space, and round-trips with parseAliases', () => {
    expect(joinAliases(['ed', 'vic'])).toBe('ed, vic');
    expect(parseAliases(joinAliases(['ed', 'vic']))).toEqual(['ed', 'vic']);
  });
});
