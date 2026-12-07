import { describe, expect, it } from 'vitest';
import {
  applyPlanFields,
  canChangeSharing,
  canDelete,
  canEditPlan,
  canEditTimeOff,
  canView,
  forbiddenPlanBodyField,
  roleOn,
  type Shareable,
} from './index.js';

const project: Shareable = {
  ownerAlias: 'olive',
  isPrivate: true,
  editors: ['ed'],
  viewers: ['vic'],
};
const who = (alias: string, isAdmin = false) => ({ alias, isAdmin });

describe('visibility', () => {
  it('lets owner, editors, viewers and admins see a private project', () => {
    for (const a of ['olive', 'ed', 'vic']) expect(canView(who(a), project)).toBe(true);
    expect(canView(who('root', true), project)).toBe(true);
  });
  it('hides a private project from everyone else', () => {
    expect(canView(who('stranger'), project)).toBe(false);
  });
  it('shows a public project to every signed-in person', () => {
    expect(canView(who('stranger'), { ...project, isPrivate: false })).toBe(true);
  });
});

describe('write permissions', () => {
  it('lets owner, editors and admins edit the plan, not viewers', () => {
    expect(canEditPlan(who('olive'), project)).toBe(true);
    expect(canEditPlan(who('ed'), project)).toBe(true);
    expect(canEditPlan(who('root', true), project)).toBe(true);
    expect(canEditPlan(who('vic'), project)).toBe(false);
    expect(canEditPlan(who('stranger'), project)).toBe(false);
  });
  it('lets only owner and admins change sharing or delete', () => {
    expect(canChangeSharing(who('olive'), project)).toBe(true);
    expect(canChangeSharing(who('root', true), project)).toBe(true);
    for (const a of ['ed', 'vic', 'stranger']) {
      expect(canChangeSharing(who(a), project)).toBe(false);
      expect(canDelete(who(a), project)).toBe(false);
    }
  });
  it('reports roles', () => {
    expect(roleOn(who('ed'), project)).toBe('editor');
    expect(roleOn(who('x'), project)).toBe('none');
  });
});

describe('time off', () => {
  it('is editable by its person or an admin', () => {
    expect(canEditTimeOff(who('ed'), 'ed')).toBe(true);
    expect(canEditTimeOff(who('root', true), 'ed')).toBe(true);
    expect(canEditTimeOff(who('olive'), 'ed')).toBe(false);
  });
});

describe('plan body rules', () => {
  const stored = {
    name: 'A',
    isPrivate: true,
    editors: ['ed'],
    viewers: [],
    ownerAlias: 'olive',
    revision: 3,
  };
  it('flags a changed sharing field', () => {
    expect(forbiddenPlanBodyField(stored, { name: 'B', isPrivate: false })).toBe('isPrivate');
  });
  it('allows sharing fields that are unchanged', () => {
    expect(forbiddenPlanBodyField(stored, { name: 'B', isPrivate: true })).toBeNull();
  });
  it('ignores server-owned fields in the body', () => {
    const next = applyPlanFields(stored, { name: 'B', revision: 99, deletedAt: 'x' });
    expect(next.name).toBe('B');
    expect(next.revision).toBe(3);
    expect(next).not.toHaveProperty('deletedAt');
  });
});
