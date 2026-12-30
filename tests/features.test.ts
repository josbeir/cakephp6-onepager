import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attributes, native } from '../src/data/features.ts';

test('chapter anchors are unique and comparisons have both versions', () => {
  const chapters = [...attributes, ...native];
  assert.equal(new Set(chapters.map(c => c.id)).size, chapters.length);
  for (const chapter of chapters) {
    assert.ok(chapter.previous.trim() && chapter.current.trim(), chapter.id);
    assert.notEqual(chapter.previous, chapter.current, chapter.id);
    assert.match(chapter.docs, /\.html(#.+)?$/);
  }
});

test('each entity inspector is attached to its own attribute chapter', () => {
  const demos = attributes.filter(c => c.demo).map(c => [c.id, c.demo]);
  assert.deepEqual(Object.fromEntries(demos), {
    validation: 'validate',
    assignment: 'patch',
    output: 'serialize',
  });
});
