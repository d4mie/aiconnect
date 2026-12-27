// The tool step lines of a turn: a `<value#…>` token stays off the line, a failed call tried again says Retrying
// while the next try runs and leaves once that try succeeds, and a call that failed with no later try still says
// Failed. Empty arguments leave the line with the tool's name alone.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { builtInModuleMessages } from '../../moduleMessages.ts';
import type { Locale } from '../../pickerMessages.ts';
import type { ToolActivity } from '../../useAiChat.ts';

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.tsx')) {
      return nextLoad(url, context);
    }
    const source = readFileSync(fileURLToPath(url), 'utf8');
    const { code } = transformSync(source, { loader: 'tsx', jsx: 'automatic', format: 'esm' });
    return { format: 'module', source: code, shortCircuit: true };
  },
});

const parts = await import('../../parts.ts');

const labels = { search_docs: 'Searching the docs', read_doc: 'Reading a page' };

function draw(tools: ToolActivity[], live: boolean, locale: Locale = 'en') {
  return renderToStaticMarkup(createElement(parts.PartsProvider, {
    locale, children: createElement(parts.ToolActivityList, { tools, labels, live }),
  }));
}

test('a tool step shows the real query or path, without a value# token', () => {
  const search = draw([{
    call: { id: 's1', name: 'search_docs', arguments: { query: '<value#87948cf1> AI Connect overview what is it' } },
    result: 'ok',
  }], false);
  assert.ok(search.includes('query AI Connect overview what is it'), search);
  assert.ok(!search.includes('<value#'), search);
  const read = draw([{
    call: { id: 'r1', name: 'read_doc', arguments: { path: '<value#87948cf1> /docs/quickstart/wordpress' } },
    result: 'ok',
  }], false);
  assert.ok(read.includes('path /docs/quickstart/wordpress'), read);
  assert.ok(!read.includes('<value#'), read);
});

test('several value# tokens leave the line, and a value that is only the token reads as hidden', () => {
  const many = draw([{
    call: {
      id: 's1', name: 'search_docs',
      arguments: { query: '<value#aaaa1111> <value#bbbb2222> WordPress chat' },
    },
    result: 'ok',
  }], false);
  assert.ok(many.includes('query WordPress chat'), many);
  assert.ok(!many.includes('<value#'), many);
  const only = draw([{
    call: { id: 's2', name: 'search_docs', arguments: { query: '<value#87948cf1>' } },
    result: 'ok',
  }], false);
  assert.ok(only.includes(`query ${builtInModuleMessages.en.toolHiddenValue}`), only);
  assert.ok(!only.includes('<value#'), only);
});

test('missing or empty tool arguments leave the step with the tool name alone', () => {
  const empty = draw([{ call: { id: 's1', name: 'search_docs', arguments: {} }, result: 'ok' }], false);
  assert.ok(!empty.includes('aic-tool-args'), empty);
  const blank = draw([{
    call: { id: 's2', name: 'search_docs', arguments: { query: '', path: null } },
    result: 'ok',
  }], false);
  assert.ok(!blank.includes('aic-tool-args'), blank);
});

test('a failed page read tried again says Retrying while the next try runs, not Failed', () => {
  const path = '<value#87948cf1> /docs/quickstart/wordpress';
  const tools: ToolActivity[] = [
    { call: { id: 'r1', name: 'read_doc', arguments: { path } }, result: 'Tool error: No docs page' },
    { call: { id: 'r2', name: 'read_doc', arguments: { path: '/docs/quickstart/wordpress' } }, result: null },
  ];
  const live = draw(tools, true);
  const { toolFailed, toolRetrying } = builtInModuleMessages.en;
  assert.ok(live.includes('data-status="retrying"') && live.includes(toolRetrying), live);
  assert.ok(!live.includes(toolFailed), live);
  assert.ok(!live.includes('<value#'), live);
});

test('failed retries leave once the later page read succeeds, and a permanent failure still says Failed', () => {
  const failedPath = '<value#87948cf1> /docs/quickstart/wordpress';
  const retried: ToolActivity[] = [
    { call: { id: 'r1', name: 'read_doc', arguments: { path: failedPath } }, result: 'Tool error: No docs page' },
    { call: { id: 'r2', name: 'read_doc', arguments: { path: failedPath } }, result: 'Tool error: No docs page' },
    { call: { id: 'r3', name: 'read_doc', arguments: { path: '/docs/quickstart/wordpress' } }, result: 'WordPress' },
  ];
  const done = draw(retried, false);
  const { toolFailed } = builtInModuleMessages.en;
  assert.ok(!done.includes(toolFailed), done);
  assert.ok(done.includes('path /docs/quickstart/wordpress'), done);
  assert.equal([...done.matchAll(/data-status="failed"/g)].length, 0, done);

  const permanent = draw([{
    call: { id: 'r4', name: 'read_doc', arguments: { path: '/docs/missing' } },
    result: 'Tool error: No docs page',
  }], false);
  assert.ok(permanent.includes('data-status="failed"') && permanent.includes(toolFailed), permanent);

  const otherPage = draw([
    { call: { id: 'r5', name: 'read_doc', arguments: { path: '/docs/missing' } }, result: 'Tool error: No docs page' },
    { call: { id: 'r6', name: 'read_doc', arguments: { path: '/docs/quickstart/wordpress' } }, result: 'WordPress' },
  ], false);
  assert.ok(otherPage.includes(toolFailed) && otherPage.includes('/docs/missing'), otherPage);
});

test('Retrying and the hidden value read in each built in language', () => {
  const path = '<value#87948cf1> /docs/quickstart/wordpress';
  for (const [locale, { toolRetrying, toolHiddenValue, toolFailed }] of Object.entries(builtInModuleMessages)) {
    const retrying = draw([
      { call: { id: 'r1', name: 'read_doc', arguments: { path } }, result: 'Tool error: No docs page' },
      { call: { id: 'r2', name: 'read_doc', arguments: { path: '/docs/quickstart/wordpress' } }, result: null },
    ], true, locale as Locale);
    assert.ok(retrying.includes(toolRetrying) && !retrying.includes(toolFailed), locale);
    const hidden = draw([{
      call: { id: 's1', name: 'search_docs', arguments: { query: '<value#87948cf1>' } },
      result: 'ok',
    }], false, locale as Locale);
    assert.ok(hidden.includes(toolHiddenValue) && !hidden.includes('<value#'), locale);
  }
});
