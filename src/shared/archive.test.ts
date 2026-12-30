import { it, expect } from 'vitest';
import { activePath, partition } from './archive';
import type { ApiConversation } from './chatgpt-types';

it('includes ancestors and excludes siblings without deleting original data', () => {
  const c = { current_node: 'b', mapping: { a: {}, b: { parent: 'a' }, c: { parent: 'a' } } } as unknown as ApiConversation;
  expect(Object.keys(activePath(c).mapping)).toEqual(['b', 'a']);
  expect(Object.keys(c.mapping)).toHaveLength(3);
});

it('splits by UTF-8 and decoded image size while preserving asset paths', () => {
  const md = { filename: 'x.md', content: '\u6f22' };
  const img = { filename: 'assets/x.png', content: '', data: 'AAAA' };
  expect(partition([md, img], 5)).toEqual([[md], [img]]);
  expect(partition([md, img], 6)).toEqual([[md, img]]);
  expect(partition([md, img], 6, 1)).toHaveLength(2);
  expect(() => partition([img], 2)).toThrow();
});
