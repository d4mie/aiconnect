// The argument text of a tool step: a `<value#…>` token leaves the real query or path, several tokens
// leave together, a value that is only the token reads as hidden, and empty arguments stay empty.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { argumentRetryKey, argumentSummary, shownArgument } from './toolArgumentText.ts';

const HIDDEN = 'hidden';

test('a value# token leaves the real query or path on the step line', () => {
  assert.equal(
    argumentSummary({ query: '<value#87948cf1> AI Connect overview what is it' }, HIDDEN),
    'query AI Connect overview what is it',
  );
  assert.equal(
    argumentSummary({ path: '<value#87948cf1> /docs/quickstart/wordpress' }, HIDDEN),
    'path /docs/quickstart/wordpress',
  );
});

test('several value# tokens leave together, and a value that is only the token reads as hidden', () => {
  assert.equal(
    shownArgument('<value#aaaa1111> <value#bbbb2222> WordPress chat', HIDDEN),
    'WordPress chat',
  );
  assert.equal(shownArgument('<value#87948cf1>', HIDDEN), HIDDEN);
  assert.equal(argumentSummary({ query: '<value#87948cf1>' }, HIDDEN), `query ${HIDDEN}`);
});

test('missing, empty and blank arguments stay off the step line', () => {
  assert.equal(shownArgument(undefined, HIDDEN), null);
  assert.equal(shownArgument(null, HIDDEN), null);
  assert.equal(shownArgument('', HIDDEN), null);
  assert.equal(argumentSummary({}, HIDDEN), '');
  assert.equal(argumentSummary({ query: '', path: null, extra: undefined }, HIDDEN), '');
});

test('the retry key tells apart two calls whose lines read the same with a comma', () => {
  const one = argumentRetryKey({ query: 'returns, path refunds' }, HIDDEN);
  const two = argumentRetryKey({ query: 'returns', path: 'refunds' }, HIDDEN);
  // Both calls read the same on the line, which is why the line cannot tell them apart.
  assert.equal(
    argumentSummary({ query: 'returns, path refunds' }, HIDDEN),
    argumentSummary({ query: 'returns', path: 'refunds' }, HIDDEN),
  );
  assert.notEqual(one, two);
});

test('the retry key ignores the order of the keys, inside a value too', () => {
  assert.equal(
    argumentRetryKey({ a: '1', b: '2' }, HIDDEN),
    argumentRetryKey({ b: '2', a: '1' }, HIDDEN),
  );
  assert.equal(
    argumentRetryKey({ filter: { diet: 'vegan', kind: 'drink' } }, HIDDEN),
    argumentRetryKey({ filter: { kind: 'drink', diet: 'vegan' } }, HIDDEN),
  );
  assert.equal(
    argumentRetryKey({ path: '<value#87948cf1> /docs/quickstart/wordpress' }, HIDDEN),
    argumentRetryKey({ path: '/docs/quickstart/wordpress' }, HIDDEN),
  );
});
