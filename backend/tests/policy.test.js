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
