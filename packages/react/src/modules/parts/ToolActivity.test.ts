// The tool step lines of a turn: a `<value#…>` token stays off the line, a failed call tried again says Retrying
// while the next try runs and leaves once that try succeeds, and a call that failed with no later try still says
// Failed. Empty arguments leave the line with the tool's name alone. Two calls count as the same try only when their
// cleaned arguments match as a whole, each name with its own value and whatever the order of the keys. A later call
// that shows its approval card has not run, so it does not make an earlier failure say Retrying.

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


test('two different long calls that share the start of their line keep the failed one', () => {
  const spain = 'https://shop.example/help/returns-and-refunds/international-orders/spain';
  const france = 'https://shop.example/help/returns-and-refunds/international-orders/france';
  const { toolFailed, toolRetrying } = builtInModuleMessages.en;
  const failed: ToolActivity = {
    call: { id: 'd1', name: 'read_doc', arguments: { path: spain } }, result: 'Tool error: No docs page',
  };
  const done = draw([
    failed,
    { call: { id: 'd2', name: 'read_doc', arguments: { path: france } }, result: 'France' },
  ], false);
  assert.equal([...done.matchAll(/data-status="failed"/g)].length, 1, done);
  // Both lines are cut before the country, so the status and the line count tell them apart.
  assert.ok(done.includes(toolFailed), done);
  assert.equal([...done.matchAll(/class="aic-tool"/g)].length, 2, done);
  assert.equal([...done.matchAll(/data-status="done"/g)].length, 1, done);

  const running = draw([
    failed,
    { call: { id: 'd3', name: 'read_doc', arguments: { path: france } }, result: null },
  ], true);
  assert.ok(running.includes('data-status="failed"') && running.includes(toolFailed), running);
  assert.ok(!running.includes('data-status="retrying"') && !running.includes(toolRetrying), running);
});

test('an approved action that failed keeps its line when the same action is approved again', () => {
  const order = { book: 'Piranesi' };
  const approved = { status: 'approved' } as const;
  const { toolFailed, toolRetrying, approvalApproved } = builtInModuleMessages.en;
  const failed: ToolActivity = {
    call: { id: 'o1', name: 'place_order', arguments: order },
    result: 'Tool error: Payment declined',
    approval: approved,
  };
  const again = draw([
    failed,
    { call: { id: 'o2', name: 'place_order', arguments: order }, result: 'Order 1042 placed', approval: approved },
  ], false);
  assert.equal([...again.matchAll(/data-status="failed"/g)].length, 1, again);
  assert.ok(again.includes(toolFailed), again);
  assert.equal([...again.matchAll(/aic-tool"/g)].length, 2, again);
  assert.equal([...again.matchAll(new RegExp(approvalApproved, 'g'))].length, 2, again);

  const waiting = draw([
    failed,
    { call: { id: 'o3', name: 'place_order', arguments: order }, result: null, approval: { status: 'pending' } },
  ], true);
  assert.ok(waiting.includes('data-status="failed"') && waiting.includes(toolFailed), waiting);
  assert.ok(!waiting.includes('data-status="retrying"') && !waiting.includes(toolRetrying), waiting);
});

test('a failed call keeps saying Failed while a later approval card for the same call waits or is declined', () => {
  const args = { path: '/docs/quickstart/wordpress' };
  const { toolFailed, toolRetrying } = builtInModuleMessages.en;
  const failed: ToolActivity = {
    call: { id: 'r1', name: 'read_doc', arguments: args }, result: 'Tool error: No docs page',
  };
  for (const status of ['pending', 'declined', 'expired', 'blocked'] as const) {
    const html = draw([
      failed,
      { call: { id: 'r2', name: 'read_doc', arguments: args }, result: null, approval: { status } },
    ], true);
    assert.ok(html.includes('data-status="failed"') && html.includes(toolFailed), `${status}: ${html}`);
    assert.ok(!html.includes('data-status="retrying"') && !html.includes(toolRetrying), `${status}: ${html}`);
  }
});

test('two different calls whose lines read the same with a comma keep the failed one', () => {
  const { toolFailed, toolRetrying } = builtInModuleMessages.en;
  const failed: ToolActivity = {
    call: { id: 'c1', name: 'search_docs', arguments: { query: 'returns, path refunds' } },
    result: 'Tool error: Search failed',
  };
  const done = draw([
    failed,
    { call: { id: 'c2', name: 'search_docs', arguments: { query: 'returns', path: 'refunds' } }, result: 'Refunds' },
  ], false);
  assert.equal([...done.matchAll(/data-status="failed"/g)].length, 1, done);
  assert.ok(done.includes(toolFailed), done);
  assert.equal([...done.matchAll(/class="aic-tool"/g)].length, 2, done);

  const running = draw([
    failed,
    { call: { id: 'c3', name: 'search_docs', arguments: { query: 'returns', path: 'refunds' } }, result: null },
  ], true);
  assert.ok(running.includes('data-status="failed"') && running.includes(toolFailed), running);
  assert.ok(!running.includes('data-status="retrying"') && !running.includes(toolRetrying), running);
});

test('the same arguments in another key order still count as the same retry', () => {
  const { toolFailed, toolRetrying } = builtInModuleMessages.en;
  const failed: ToolActivity = {
    call: { id: 'k1', name: 'search_docs', arguments: { query: 'returns', path: 'refunds' } },
    result: 'Tool error: Search failed',
  };
  const running = draw([
    failed,
    { call: { id: 'k2', name: 'search_docs', arguments: { path: 'refunds', query: 'returns' } }, result: null },
  ], true);
  assert.ok(running.includes('data-status="retrying"') && running.includes(toolRetrying), running);
  assert.ok(!running.includes(toolFailed), running);

  const done = draw([
    failed,
    { call: { id: 'k3', name: 'search_docs', arguments: { path: 'refunds', query: 'returns' } }, result: 'Refunds' },
  ], false);
  assert.ok(!done.includes(toolFailed) && !done.includes('data-status="failed"'), done);
});
