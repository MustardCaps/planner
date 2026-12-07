import { describe, expect, it } from 'vitest';
import { fromEmail } from './fromEmail';

describe('fromEmail', () => {
  it('builds an alias and a name from first.last@', () => {
    expect(fromEmail('Jane.Doe@example.test')).toEqual({ alias: 'jane.doe', name: 'Jane Doe' });
  });
  it('copes with a half-typed address', () => {
    expect(fromEmail('jo')).toEqual({ alias: 'jo', name: 'Jo' });
    expect(fromEmail('')).toEqual({ alias: '', name: '' });
  });
  it('drops characters an alias cannot hold', () => {
    expect(fromEmail('+jane_d+x@example.test').alias).toBe('jane_dx');
  });
});
