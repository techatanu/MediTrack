import { can, scopeFor } from '../src/policies/access.js';

const me = { id: '65a000000000000000000001' };
const mine = { user: '65a000000000000000000001' };
const theirs = { user: '65a000000000000000000002' };

describe('can', () => {
  test.each(['read', 'update', 'delete', 'link'])('%s: owners only', (action) => {
    expect(can(me, action, mine)).toBe(true);
    expect(can(me, action, theirs)).toBe(false);
  });

  test.each([
    ['an unknown action', me, 'share', mine],
    ['no user', undefined, 'read', mine],
    ['a user without an id', {}, 'read', {}],
    ['a missing resource', me, 'read', null],
    ['a resource without an owner', me, 'read', {}],
  ])('refuses %s', (_, user, action, resource) => {
    expect(can(user, action, resource)).toBe(false);
  });

  test('accepts an owner stored as an object id', () => {
    expect(can(me, 'read', { user: { toString: () => me.id } })).toBe(true);
  });
});

describe('someone with a share link', () => {
  const visitor = { ...me, share: { records: ['65a0000000000000000000aa'] } };
  const shared = { ...mine, _id: '65a0000000000000000000aa' };

  test('may read the shared records and their files, and nothing else', () => {
    expect(can(visitor, 'read', shared)).toBe(true);
    expect(can(visitor, 'read', { ...mine, _id: 'f1', record: shared._id })).toBe(true);
    expect(can(visitor, 'read', { ...mine, _id: '65a0000000000000000000bb' })).toBe(false);
    expect(can(visitor, 'read', { ...theirs, _id: shared._id })).toBe(false);
  });

  test.each(['update', 'delete', 'link'])('may not %s', (action) => {
    expect(can(visitor, action, shared)).toBe(false);
    expect(() => scopeFor(visitor, action)).toThrow();
  });
});

describe('scopeFor', () => {
  test('limits a query to the user', () => {
    expect(scopeFor(me, 'read')).toEqual({ user: me.id });
  });

  test.each([
    ['no user', undefined, 'read'],
    ['a user without an id', {}, 'read'],
    ['an unknown action', me, 'share'],
  ])('throws for %s instead of returning an open filter', (_, user, action) => {
    expect(() => scopeFor(user, action)).toThrow();
  });
});
