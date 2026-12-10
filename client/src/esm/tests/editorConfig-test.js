/* global test, expect */

import { createInitConfig, isSameContent } from '../editorConfig';

test('createInitConfig drops ss external plugins and selector, sets target', () => {
  const target = document.createElement('textarea');
  const raw = {
    selector: '#Form_EditForm_Content',
    toolbar: 'bold italic',
    baseURL: '/_resources/tinymce',
    external_plugins: { sslink: '/a.js', ssmedia: '/b.js', anchor: '/c.js' },
  };
  const copy = JSON.parse(JSON.stringify(raw));
  const result = createInitConfig(raw, target);
  expect(result.external_plugins).toEqual({ anchor: '/c.js' });
  expect('selector' in result).toBe(false);
  expect(result.target).toBe(target);
  expect(result.toolbar).toBe('bold italic');
  expect(result.baseURL).toBe('/_resources/tinymce');
  expect(raw).toEqual(copy);
});

test.each([
  ['trailing newline', '<p>a</p>\n', '<p>a</p>', true],
  ['newline between blocks', '<p>a</p>\n<p>b</p>', '<p>a</p><p>b</p>', true],
  ['different text', '<p>a</p>', '<p>b</p>', false],
])('isSameContent with %s', (name, first, second, expected) => {
  expect(isSameContent(first, second)).toBe(expected);
});
