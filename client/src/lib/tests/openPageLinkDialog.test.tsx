/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, render, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  refusal,
  valid,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import {
  CONFIG,
  fieldElement,
  makeData,
  makeProps,
  settle,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import {
  clickIn,
  EXTERNAL_ITEM,
  getTextNode,
  putCaret,
  readLinks,
  renderShell,
  selectText,
  waitForNoDialog,
} from './linkHarness';
import {
  ANCHOR_ITEM,
  getUnsaved,
  INTERNAL_ITEM,
  openDialog,
  readQueries,
  stubPageForm,
} from './pageLinkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
});

const ITEMS = [INTERNAL_ITEM, ANCHOR_ITEM, EXTERNAL_ITEM];

const renderPageEditor = async (value: string, record: string | undefined) => {
  renderShell();
  const onChange = vi.fn();
  render(fieldElement(makeProps({ record, value, onChange, data: makeData(CONFIG, ITEMS) })));
  const editor = await startEditor();
  return { editor, onChange };
};

const selectFor = (editor: FakeEditor, hasText: boolean) => {
  if (hasText) {
    putCaret(editor, getTextNode(editor, 'One'), 4);
  } else {
    selectText(editor, 'Two');
  }
};

const insertLink = async (editor: FakeEditor, title: string) => {
  clickIn(await openDialog(editor, title), 'Insert link');
  await waitForNoDialog();
  await settle();
};

const INSERTS = [
  { name: 'selected text', hasText: false, text: 'Two' },
  { name: 'a caret', hasText: true, text: 'Docs ' },
];

test.each(INSERTS)('an internal link is inserted with $name', async ({ hasText, text }) => {
  const api = await stubPageForm(
    INTERNAL_ITEM,
    valid({
      PageID: 5,
      Description: 'About',
      TargetBlank: 1,
      ...(hasText ? { Text: 'Docs ' } : {}),
    }),
    hasText,
  );
  const { editor, onChange } = await renderPageEditor('<p>One Two</p>', 'cms/pages/6');
  selectFor(editor, hasText);
  await insertLink(editor, INTERNAL_ITEM.title);
  const links = readLinks(editor.getContent());
  expect(links.map((link) => [link.attributes, link.text])).toEqual([
    [
      {
        href: '[sitetree_link,id=5]',
        title: 'About',
        target: '_blank',
        rel: 'noopener noreferrer',
      },
      text,
    ],
  ]);
  expect(onChange.mock.calls.at(-1)).toEqual([editor.getContent()]);
  const query = hasText ? [['context[requireLinkText]', '1']] : [];
  expect(readQueries(api, INTERNAL_ITEM.form)).toEqual([query, query]);
});

test.each(INSERTS)(
  'an anchor link starts on the open page and is inserted with $name',
  async ({ hasText, text }) => {
    const api = await stubPageForm(
      ANCHOR_ITEM,
      valid({
        PageID: 5,
        Anchor: 'team',
        Description: '',
        TargetBlank: null,
        ...(hasText ? { Text: 'Docs ' } : {}),
      }),
      hasText,
    );
    const { editor } = await renderPageEditor('<p>One Two</p>', 'cms/pages/6');
    selectFor(editor, hasText);
    await insertLink(editor, ANCHOR_ITEM.title);
    const links = readLinks(editor.getContent());
    expect(links.map((link) => [link.attributes, link.text])).toEqual([
      [{ href: '[sitetree_link,id=5]#team' }, text],
    ]);
    const query = [
      ['context[itemID]', '6'],
      ...(hasText ? [['context[requireLinkText]', '1']] : []),
    ];
    expect(readQueries(api, ANCHOR_ITEM.form)).toEqual([query, query]);
  },
);

test.each([
  { name: 'an anchor link with no record', item: ANCHOR_ITEM, record: undefined },
  { name: 'an anchor link on a member', item: ANCHOR_ITEM, record: 'framework/members/3' },
  { name: 'an external link on a page', item: EXTERNAL_ITEM, record: 'cms/pages/6' },
])('$name sends no page', async ({ item, record }) => {
  const api = await stubPageForm(item, valid({}));
  const { editor } = await renderPageEditor('<p id="intro">One Two</p>', record);
  selectText(editor, 'Two');
  const dialog = await openDialog(editor, item.title);
  expect(readQueries(api, item.form)).toEqual([[]]);
  if (item === ANCHOR_ITEM) {
    expect(getUnsaved(dialog).textContent).toBe('null');
  }
});

const readDistinctAnchors = (unsaved: unknown) =>
  typeof unsaved === 'object' &&
  unsaved !== null &&
  'anchors' in unsaved &&
  Array.isArray(unsaved.anchors)
    ? Array.from(new Set<unknown>(unsaved.anchors))
    : [];

test('the anchor dialog gets the anchors that are in the editor when it opens', async () => {
  await stubPageForm(ANCHOR_ITEM, valid({}));
  const { editor } = await renderPageEditor('<p>One Two</p>', 'cms/pages/6');
  const openAndRead = async () => {
    const dialog = await openDialog(editor, ANCHOR_ITEM.title);
    const output = getUnsaved(dialog);
    const unsaved: unknown = JSON.parse(output.textContent ?? 'null');
    clickIn(dialog, 'Cancel');
    await waitForNoDialog();
    await settle();
    return unsaved;
  };
  act(() =>
    editor.edit(
      '<h2 id="intro">One</h2><p><a name="old"></a>Two <em id="intro">x</em><em id="">y</em></p>',
    ),
  );
  selectText(editor, 'Two ');
  const first = await openAndRead();
  expect(first).toEqual({ pageId: 6, anchors: expect.any(Array) as unknown });
  expect(readDistinctAnchors(first)).toEqual(['intro', 'old']);
  act(() => editor.edit('<h2 id="later">One</h2><p>Two</p>'));
  selectText(editor, 'Two');
  expect(await openAndRead()).toEqual({ pageId: 6, anchors: ['later'] });
});

test('a refused page shows on the page field, and the retry inserts one link', async () => {
  let count = 0;
  const accepted = valid({ PageID: 5, Description: '', TargetBlank: null });
  await stubPageForm(INTERNAL_ITEM, () =>
    count++ === 0 ? refusal({ field: 'PageID', value: 'Select a page' }) : accepted(),
  );
  const { editor } = await renderPageEditor('<p>One Two</p>', 'cms/pages/6');
  selectText(editor, 'Two');
  const dialog = await openDialog(editor, INTERNAL_ITEM.title);
  const picker = within(dialog).getByRole('button', { name: 'Choose: Select a page' });
  clickIn(dialog, 'Insert link');
  await waitFor(() => expect(picker.getAttribute('aria-invalid')).toBe('true'), { timeout: 100 });
  const describedBy = picker.getAttribute('aria-describedby') ?? '';
  expect(document.getElementById(describedBy)?.textContent).toBe('Select a page');
  expect(editor.getContent()).toBe('<p>One Two</p>');
  clickIn(dialog, 'Insert link');
  await waitForNoDialog();
  await settle();
  const links = readLinks(editor.getContent());
  expect(links.map((link) => [link.attributes, link.text])).toEqual([
    [{ href: '[sitetree_link,id=5]' }, 'Two'],
  ]);
});
