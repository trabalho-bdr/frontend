import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeExplorations } from '../src/data/themeExplorations.js';
import { parseRoute } from '../src/data/routes.js';
test('six other research questions are visible in thematic cards with guides where configured', () => {
  const items = Object.values(themeExplorations).flatMap((t) => t.items);
  assert.deepEqual(
    items
      .filter((i) => i.question)
      .map((i) => i.question)
      .sort((a, b) => a - b),
    [3, 4, 5, 6, 7, 10],
  );
  for (const item of items) {
    if (item.question === 10) {
      assert.equal(item.guide, undefined);
      assert.equal(item.limit, undefined);
    } else {
      assert.ok(item.guide);
      assert.ok(item.limit);
    }
    const route = parseRoute(
      '#' + new URLSearchParams({ page: item.page, story: item.id, q1_ano: '2024', q1_uf: 'MA' }),
    );
    assert.equal(route.page, item.page);
    assert.equal(route.story, item.id);
    assert.equal(route.context.q1_uf, 'MA');
  }
});
