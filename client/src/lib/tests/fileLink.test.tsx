/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { settle } from '../../fields/tests/editorFieldHarness';
import { resetTinyMce } from '../../fields/tests/tinymceHarness';
import { buildLinkAttributes, readLink } from '../links';
import { clickContextButton, readContextButtons, renderContent } from './editLinkHarness';
import { inLink, OLD } from './editLinkCases';
import { caretIn, linksOf, linkTo } from './editLinkSetup';
import { bodyText, clickIn, EXTERNAL_ITEM, stubLinkForms, waitForNoDialog } from './linkHarness';
import {
  CHAPTER_CLASS,
  findComponentDialog,
  openComponentDialog,
  registerChapterDialog,
  setRegistry,
} from './moduleLinkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
  document.getElementById('ss-boot')?.remove();
});

const FILE_TITLE = 'Link to a file';
const FILE_ITEM = { name: 'file', title: FILE_TITLE, component: CHAPTER_CLASS };
const NEW_TAB_REL = 'nofollow noopener noreferrer';

const fileValues = (overrides: Record<string, unknown>) => ({
  type: 'file',
  values: { FileID: 5, Anchor: '', Description: '', TargetBlank: false, ...overrides },
});

test.each([
  ...['[file_link,id=5]', '[file_link id=5]', '[file_link,id="5"]', "[file_link id='5']"].map(
    (href) => ({
      href,
      title: 'Docs',
      target: '_blank',
      expected: fileValues({ Description: 'Docs', TargetBlank: true }),
    }),
  ),
  ...['[file_link,id=5]#page=2', '[file_link id="5"]#page=2'].map((href) => ({
    href,
    title: null,
    target: null,
    expected: fileValues({ Anchor: 'page=2' }),
  })),
  {
    href: '[file_link,id=5]#a#b',
    title: null,
    target: '_top',
    expected: fileValues({ Anchor: 'a#b' }),
  },
])('readLink gives the type file for $href', ({ href, title, target, expected }) => {
  expect(readLink({ href, title, target })).toStrictEqual(expected);
});

test.each([
  '[file_link]',
  '[file_link,id=abc]',
  '[file_link,id=5',
  '[file_link,id=5]x',
  '[file_links,id=5]',
])('readLink gives no type for the broken code %s', (href) => {
  expect(readLink({ href, title: 'Docs', target: '_blank' })).toBeNull();
});

test.each([
  {
    name: 'a description, a new window and a rel',
    values: { Anchor: 'page=2', Description: 'Docs', TargetBlank: 1 },
    rel: 'nofollow',
    attributes: { href: '[file_link,id=5]' },
    expected: {
      href: '[file_link,id=5]#page=2',
      title: 'Docs',
      target: '_blank',
      rel: NEW_TAB_REL,
    },
  },
  {
    name: 'an anchor that starts with a hash',
    values: { Anchor: '#top', Description: '', TargetBlank: null },
    rel: null,
    attributes: { href: '[file_link,id=5]' },
    expected: { href: '[file_link,id=5]#top', title: null, target: null, rel: null },
  },
  {
    name: 'attributes with other keys',
    values: { Anchor: 'top', Description: 'Docs', TargetBlank: null },
    rel: null,
    attributes: { href: '[file_link,id=5]', title: 'Server', target: '_blank', rel: 'external' },
    expected: { href: '[file_link,id=5]#top', title: 'Docs', target: null, rel: null },
  },
])(
  'a file link takes the anchor after the href, with $name',
  ({ values, rel, attributes, expected }) => {
    expect(
      buildLinkAttributes('file', { FileID: 5, ...values }, rel, null, attributes),
    ).toStrictEqual(expected);
  },
);

test('a file link with no anchor keeps the href, and a module type writes it as given', () => {
  expect(
    buildLinkAttributes('file', { FileID: 5, Anchor: '' }, null, null, {
      href: '[file_link,id=5]',
    }).href,
  ).toBe('[file_link,id=5]');
  const withNoHref: Record<string, string>[] = [{}, { href: '' }];
  withNoHref.forEach((attributes) => {
    expect(() =>
      buildLinkAttributes('file', { FileID: 5, Anchor: 'top' }, null, null, attributes),
    ).toThrow('"file"');
  });
  expect(
    buildLinkAttributes('chapter', { Anchor: 'top' }, null, null, { href: '[chapter,id=5]' }).href,
  ).toBe('[chapter,id=5]');
});

test.each([
  {
    name: 'the same file',
    values: { FileID: 6, Anchor: 'page=2', Description: 'New', TargetBlank: 1 },
    attributes: { href: '[file_link,id=6]' },
    after: '[file_link,id=6]#page=2',
  },
  {
    name: 'another file',
    values: { FileID: 9, Anchor: '', Description: 'New', TargetBlank: 1 },
    attributes: { href: '[file_link,id=9]' },
    after: '[file_link,id=9]',
  },
])('"Edit link" on a file link changes the link, with $name', async (row) => {
  await stubLinkForms();
  const { readProps } = await registerChapterDialog(row.attributes, row.values);
  const content = OLD('[file_link,id=6]#page=2');
  const { editor } = await renderContent(content, [FILE_ITEM]);
  inLink(editor);
  expect(readContextButtons(editor).map((button) => button.text)).toEqual([
    'Edit link',
    'Remove link',
  ]);
  clickContextButton(editor, 'Edit link');
  const dialog = await findComponentDialog(FILE_TITLE);
  expect(readProps().values).toStrictEqual({
    FileID: 6,
    Anchor: 'page=2',
    Description: 'Old',
    TargetBlank: false,
  });
  expect(readProps().requireLinkText).toBe(false);
  clickIn(dialog, 'Insert chapter');
  await waitForNoDialog();
  await settle();
  expect(linksOf(editor)).toEqual([
    [{ class: 'x', href: row.after, title: 'New', target: '_blank', rel: NEW_TAB_REL }, 'Two'],
  ]);
  expect(document.activeElement).toBe(editor.iframeElement);
  act(() => editor.undoManager.undo());
  expect(editor.getContent()).toBe(content);
});

test.each([
  { name: 'no file item', items: [EXTERNAL_ITEM], isUnknown: false },
  {
    name: 'a component that the registry does not know',
    items: [FILE_ITEM, EXTERNAL_ITEM],
    isUnknown: true,
  },
])('with $name a file link can only be removed', async ({ items, isUnknown }) => {
  await stubLinkForms();
  if (isUnknown) {
    setRegistry({});
  }
  const { editor } = await renderContent(linkTo('[file_link,id=6]'), items);
  inLink(editor);
  expect(readContextButtons(editor).map((button) => button.text)).toEqual(['Remove link']);
  const fetched: string[] = [];
  editor.ui.registry
    .getAll()
    .buttons.sslink?.fetch?.((entries) => fetched.push(...entries.map((item) => item.text ?? '')));
  expect(fetched).toEqual([EXTERNAL_ITEM.title]);
});

test('a new file link goes in at the caret with its link text', async () => {
  await stubLinkForms();
  const { readProps } = await registerChapterDialog(
    { href: '[file_link,id=6]' },
    { Text: 'The list', FileID: 6, Anchor: '', Description: '', TargetBlank: null },
  );
  const { editor } = await renderContent('<p>One Two</p>', [FILE_ITEM]);
  caretIn(editor, 'One', 4);
  const dialog = await openComponentDialog(editor, FILE_TITLE);
  expect(readProps().values).toBeNull();
  expect(readProps().requireLinkText).toBe(true);
  clickIn(dialog, 'Insert chapter');
  await waitForNoDialog();
  await settle();
  expect(linksOf(editor)).toEqual([[{ href: '[file_link,id=6]' }, 'The list']]);
  expect(bodyText(editor)).toBe('One The listTwo');
});
