// The argument text of a tool step: a `<value#…>` token leaves the real query or path, several tokens
// leave together, a value that is only the token reads as hidden, and empty arguments stay empty.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { argumentSummary, shownArgument } from './toolArgumentText.ts';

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
