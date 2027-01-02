/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  postsOf,
  readsOf,
  valid,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import { settle } from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import { readLink } from '../links';
import { ALL_ITEMS, readContextButtons, renderContent } from './editLinkHarness';
import { caretIn, external, linksOf, linkTo, stubExternal, URL_B } from './editLinkSetup';
import {
  chooseFromMenu,
  clickIn,
  EXTERNAL_ITEM,
  findLoadedDialog,
  getBody,
  getElement,
  getTextNode,
  readLinks,
  stubLinkForms,
  waitForNoDialog,
} from './linkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
});

const IMAGE_CONTENT = '<p>One <img src="a.png" alt="A"> Two</p>';

const queryOf = (url: string | undefined) =>
  Array.from(new URL(url ?? '', 'http://x').searchParams);

const openDialog = async (editor: FakeEditor) => {
  chooseFromMenu(editor, EXTERNAL_ITEM.title);
  return findLoadedDialog(EXTERNAL_ITEM.title);
};

// The editor writes an image in the content as a short code, which holds no `<img`
const writeImagesAsShortCodes = (editor: FakeEditor) => {
  const original = editor.selection.getContent.bind(editor.selection);
  vi.spyOn(editor.selection, 'getContent').mockImplementation((options = {}) =>
    options.format === 'text' ? original(options) : '[image src="a.png"]',
  );
};

test.each([
  {
    name: 'the image',
    select: (editor: FakeEditor) => editor.selection.select(getElement(editor, 'img')),
  },
  {
    name: 'a space and the image',
    select: (editor: FakeEditor) => {
      const range = editor.selection.getRng();
      range.setStart(getTextNode(editor, 'One'), 3);
      range.setEndAfter(getElement(editor, 'img'));
      editor.selection.setRng(range);
    },
  },
])('a selection of $name needs no link text', async ({ select }) => {
  const api = await stubLinkForms({ form: EXTERNAL_ITEM.form, validation: valid(external()) });
  const { editor } = await renderContent(IMAGE_CONTENT, [EXTERNAL_ITEM]);
  select(editor);
  writeImagesAsShortCodes(editor);
  clickIn(await openDialog(editor), 'Insert link');
  await waitForNoDialog();
  await settle();
  expect(queryOf(readsOf(api)[0]?.url)).toEqual([]);
  expect(queryOf(postsOf(api)[0]?.url)).toEqual([]);
  const links = readLinks(editor.getContent());
  expect(links).toHaveLength(1);
  const images = Array.from(links[0]?.element.querySelectorAll('img') ?? []);
  expect(images.map((image) => [image.getAttribute('src'), image.getAttribute('alt')])).toEqual([
    ['a.png', 'A'],
  ]);
  expect(getBody(editor).querySelectorAll('img')).toHaveLength(1);
});

test('a caret beside an image asks for the link text', async () => {
  const api = await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    hasText: true,
    validation: valid(external()),
  });
  const { editor } = await renderContent(IMAGE_CONTENT, [EXTERNAL_ITEM]);
  const range = editor.selection.getRng();
  range.setStartAfter(getElement(editor, 'img'));
  range.collapse(true);
  editor.selection.setRng(range);
  clickIn(await openDialog(editor), 'Cancel');
  await waitForNoDialog();
  await settle();
  expect(queryOf(readsOf(api)[0]?.url)).toEqual([['context[requireLinkText]', '1']]);
});

test.each([
  '[other_link]',
  '[other_link,id=3]',
  '[other_link,id=3]#top',
  '[sitetree_link]',
  '[sitetree_link,id=abc]',
])('the short code %s has no type', (href) => {
  expect(readLink({ href, title: 'Docs', target: '_blank' })).toBeNull();
});

test("a link of a module's short code can be removed or replaced, not edited", async () => {
  await stubExternal(external());
  const { editor } = await renderContent(linkTo('[other_link,id=3]'), ALL_ITEMS);
  caretIn(editor, 'Two');
  expect(readContextButtons(editor).map((button) => button.text)).toEqual(['Remove link']);
  chooseFromMenu(editor, EXTERNAL_ITEM.title);
  // Inside act(), because outside it React holds back a field that loads after another for 300 ms
  await act(() => new Promise<void>((done) => setTimeout(done, 20)));
  const dialog = await findLoadedDialog(EXTERNAL_ITEM.title);
  const url = await within(dialog).findByRole<HTMLInputElement>(
    'textbox',
    { name: 'URL' },
    { timeout: 100 },
  );
  expect(url.value).toBe('http://');
  clickIn(dialog, 'Insert link');
  await waitForNoDialog();
  await settle();
  expect(linksOf(editor)).toEqual([[{ href: URL_B }, 'Two']]);
});
