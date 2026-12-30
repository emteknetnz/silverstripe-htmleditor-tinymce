import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  answer,
  defer,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordHarness';
import {
  postsOf,
  readsOf,
  refusal,
  valid,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import { json } from '../../../../../admin/client/src/esm/tests/shellHarness';
import { settle } from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import { openLinkDialog } from '../openLinkDialog';
import {
  bodyText,
  clickIn,
  EMAIL_ITEM,
  EXTERNAL_ITEM,
  findDialog,
  findLoadedDialog,
  getElement,
  getTextNode,
  putCaret,
  readLinks,
  renderShell,
  ROWS,
  selectText,
  startLinkEditor,
  stubLinkForms,
  waitForNoDialog,
} from './linkHarness';

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const EXTERNAL_VALUES = {
  Link: 'https://example.com/a',
  Description: '',
  Anchor: '',
  TargetBlank: null,
};
const EMAIL_VALUES = { Link: 'ann@example.com', Subject: '', Description: '' };

const open = (editor: Parameters<typeof openLinkDialog>[0], item: typeof EXTERNAL_ITEM) => {
  let closed!: Promise<void>;
  act(() => {
    closed = openLinkDialog(editor, item);
  });
  return closed;
};

const expectClosed = async (closed: Promise<void>) => {
  await waitForNoDialog();
  await expect(closed).resolves.toBeUndefined();
  await settle();
};

/** Opens the dialog of an item, waits for its form and clicks "Insert link" */
const insert = async (editor: Parameters<typeof openLinkDialog>[0], item: typeof EXTERNAL_ITEM) => {
  const closed = open(editor, item);
  clickIn(await findLoadedDialog(item.title), 'Insert link');
  await expectClosed(closed);
};

const queryOf = (url: string | undefined) =>
  Array.from(new URL(url ?? '', 'http://x').searchParams);

const WITH_TEXT = [['context[requireLinkText]', '1']];

const frameOf = (fake: FakeEditor) => fake.iframeElement;

/** A control outside the editor that has focus, so the modal has somewhere else to return it */
const focusElsewhere = () => {
  const button = document.createElement('button');
  document.body.append(button);
  button.focus();
};

test.each(ROWS)('an $name link wraps the selected text', async ({ item, values, attributes }) => {
  const api = await stubLinkForms({ form: item.form, validation: valid(values) });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two Three</p>');
  selectText(fake, 'Two');
  const closed = open(editor, item);
  const dialog = await findLoadedDialog(item.title);
  expect(within(dialog).queryByRole('textbox', { name: 'Link text' })).toBeNull();
  clickIn(dialog, 'Insert link');
  await expectClosed(closed);
  expect(readsOf(api, item.form)).toHaveLength(1);
  expect(queryOf(readsOf(api, item.form)[0]?.url)).toEqual([]);
  expect(queryOf(postsOf(api, item.form)[0]?.url)).toEqual([]);
  const links = readLinks(fake.getContent());
  expect(links.map((link) => [link.attributes, link.text])).toEqual([[attributes, 'Two']]);
  expect(bodyText(fake)).toBe('One Two Three');
});

test.each(ROWS)(
  'an $name link at a caret has the typed link text',
  async ({ item, values, attributes }) => {
    const api = await stubLinkForms({
      form: item.form,
      hasText: true,
      validation: valid({ ...values, Text: 'Docs ' }),
    });
    renderShell();
    const { editor, fake } = startLinkEditor('<p>One Two</p>');
    putCaret(fake, getTextNode(fake, 'One'), 4);
    const closed = open(editor, item);
    const dialog = await findLoadedDialog(item.title);
    expect(await within(dialog).findByRole('textbox', { name: 'Link text' })).toBeTruthy();
    clickIn(dialog, 'Insert link');
    await expectClosed(closed);
    expect(queryOf(readsOf(api, item.form)[0]?.url)).toEqual(WITH_TEXT);
    expect(queryOf(postsOf(api, item.form)[0]?.url)).toEqual(WITH_TEXT);
    const links = readLinks(fake.getContent());
    expect(links.map((link) => [link.attributes, link.text])).toEqual([[attributes, 'Docs ']]);
    expect(bodyText(fake)).toBe('One Docs Two');
  },
);

test.each([
  { name: 'a space', html: '<p>One Two</p>', space: ' ' },
  { name: 'a no-break space', html: '<p>One&nbsp;Two</p>', space: '\u00a0' },
])('a selection of $name asks for the link text and is replaced', async ({ html, space }) => {
  const api = await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    hasText: true,
    validation: valid({ ...EXTERNAL_VALUES, Link: 'https://example.com', Text: 'Docs' }),
  });
  renderShell();
  const { editor, fake } = startLinkEditor(html);
  selectText(fake, space);
  await insert(editor, EXTERNAL_ITEM);
  expect(queryOf(readsOf(api)[0]?.url)).toEqual(WITH_TEXT);
  expect(bodyText(fake)).toBe('OneDocsTwo');
  expect(readLinks(fake.getContent()).map((link) => link.text)).toEqual(['Docs']);
});

test('a selected image is wrapped and needs no link text', async () => {
  const api = await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    validation: valid(EXTERNAL_VALUES),
  });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One <img src="a.png" alt="A"> Two</p>');
  fake.selection.select(getElement(fake, 'img'));
  await insert(editor, EXTERNAL_ITEM);
  expect(queryOf(readsOf(api)[0]?.url)).toEqual([]);
  const links = readLinks(fake.getContent());
  expect(links).toHaveLength(1);
  const children = Array.from(links[0]?.element.childNodes ?? []);
  expect(children.map((node) => node.nodeName)).toEqual(['IMG']);
  const image = links[0]?.element.querySelector('img');
  expect([image?.getAttribute('src'), image?.getAttribute('alt')]).toEqual(['a.png', 'A']);
  expect(getElement(fake, 'p').querySelectorAll('img')).toHaveLength(1);
  expect(bodyText(fake)).toBe('One  Two');
});

test('the link text is inserted as text', async () => {
  const text = '1 < 2 & <b>x</b> &lt;';
  await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    hasText: true,
    validation: valid({ ...EXTERNAL_VALUES, Text: text }),
  });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One</p>');
  putCaret(fake, getTextNode(fake, 'One'), 3);
  await insert(editor, EXTERNAL_ITEM);
  const [link] = readLinks(fake.getContent());
  expect(link?.text).toBe(text);
  expect(link?.element.childElementCount).toBe(0);
});

test('the markup of a selection stays markup inside the link', async () => {
  await stubLinkForms({ form: EXTERNAL_ITEM.form, validation: valid(EXTERNAL_VALUES) });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One <strong>Two</strong> Three</p>');
  const paragraph = getElement(fake, 'p');
  const range = paragraph.ownerDocument.createRange();
  range.selectNodeContents(paragraph);
  fake.selection.setRng(range);
  await insert(editor, EXTERNAL_ITEM);
  const [link] = readLinks(fake.getContent());
  expect(link?.text).toBe('One Two Three');
  const strong = Array.from(link?.element.querySelectorAll('strong') ?? []);
  expect(strong.map((element) => element.textContent)).toEqual(['Two']);
});

test('a refusal changes nothing, and the retry inserts one link', async () => {
  const replies = [
    refusal({ field: 'Link', value: 'Invalid email address' }),
    json(200, {
      values: EMAIL_VALUES,
    }),
  ];
  const api = await stubLinkForms({
    form: EMAIL_ITEM.form,
    validation: () => replies.shift() ?? json(500, {}),
  });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two</p>');
  selectText(fake, 'Two');
  const closed = open(editor, EMAIL_ITEM);
  const dialog = await findLoadedDialog(EMAIL_ITEM.title);
  clickIn(dialog, 'Insert link');
  await within(dialog).findByText('Invalid email address', {}, { timeout: 100 });
  const address = within(dialog).getByRole('textbox', { name: 'Email address' });
  expect(address.getAttribute('aria-invalid')).toBe('true');
  expect(fake.getContent()).toBe('<p>One Two</p>');
  fireEvent.change(address, { target: { value: 'ann@example.com' } });
  clickIn(dialog, 'Insert link');
  await expectClosed(closed);
  expect(postsOf(api, EMAIL_ITEM.form)).toHaveLength(2);
  const links = readLinks(fake.getContent());
  expect(links.map((link) => [link.attributes, link.text])).toEqual([
    [{ href: 'mailto:ann@example.com' }, 'Two'],
  ]);
});

const pressEscape = () => {
  const target = document.activeElement ?? document.body;
  const key = { key: 'Escape', code: 'Escape', keyCode: 27 };
  fireEvent.keyDown(target, key);
  fireEvent.keyUp(target, key);
};

test.each([
  { name: 'Cancel', dismiss: (dialog: HTMLElement) => clickIn(dialog, 'Cancel') },
  { name: 'Escape', dismiss: pressEscape },
  { name: 'the Close button', dismiss: (dialog: HTMLElement) => clickIn(dialog, 'Close') },
])('a dialog dismissed with $name leaves the content, selection and focus', async ({ dismiss }) => {
  const api = await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    validation: valid(EXTERNAL_VALUES),
  });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two Three</p>');
  selectText(fake, 'Two');
  const levels = fake.levelCount;
  focusElsewhere();
  const closed = open(editor, EXTERNAL_ITEM);
  const dialog = await findLoadedDialog(EXTERNAL_ITEM.title);
  putCaret(fake, getElement(fake, 'p'), 0);
  dismiss(dialog);
  await expectClosed(closed);
  expect(fake.getContent()).toBe('<p>One Two Three</p>');
  expect(postsOf(api)).toHaveLength(0);
  expect(fake.levelCount).toBe(levels);
  expect(fake.selection.getContent({ format: 'text' })).toBe('Two');
  expect(document.activeElement).toBe(frameOf(fake));
});

test.each([
  { name: 'selected text', linkText: 'Two', html: '<p>One Two Three</p>', after: 'One TwoX Three' },
  { name: 'a caret', linkText: 'Docs', html: '<p>One Two</p>', after: 'One DocsXTwo' },
])(
  'after an insert with $name the caret is after the link and focus is in the editor',
  async ({ name, linkText, html, after }) => {
    const hasText = name === 'a caret';
    await stubLinkForms({
      form: EXTERNAL_ITEM.form,
      hasText,
      validation: valid({ ...EXTERNAL_VALUES, ...(hasText ? { Text: linkText } : {}) }),
    });
    renderShell();
    const { editor, fake } = startLinkEditor(html);
    if (hasText) {
      putCaret(fake, getTextNode(fake, 'One'), 4);
    } else {
      selectText(fake, linkText);
    }
    focusElsewhere();
    await insert(editor, EXTERNAL_ITEM);
    expect(fake.selection.isCollapsed()).toBe(true);
    expect(document.activeElement).toBe(frameOf(fake));
    const range = fake.selection.getRng();
    range.insertNode(getElement(fake, 'p').ownerDocument.createTextNode('X'));
    expect(bodyText(fake)).toBe(after);
    expect(readLinks(fake.getContent()).map((link) => link.text)).toEqual([linkText]);
  },
);

test('the link goes where the selection was when the dialog opened', async () => {
  await stubLinkForms({ form: EXTERNAL_ITEM.form, validation: valid(EXTERNAL_VALUES) });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two Three</p>');
  selectText(fake, 'Two');
  const closed = open(editor, EXTERNAL_ITEM);
  const dialog = await findLoadedDialog(EXTERNAL_ITEM.title);
  putCaret(fake, getElement(fake, 'p'), 0);
  clickIn(dialog, 'Insert link');
  await expectClosed(closed);
  expect(readLinks(fake.getContent()).map((link) => link.text)).toEqual(['Two']);
  expect(bodyText(fake)).toBe('One Two Three');
});

test('two links are inserted one after the other in one editor', async () => {
  await stubLinkForms(
    { form: EXTERNAL_ITEM.form, validation: valid(EXTERNAL_VALUES) },
    { form: EMAIL_ITEM.form, validation: valid(EMAIL_VALUES) },
  );
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two Three</p>');
  selectText(fake, 'One');
  await insert(editor, EXTERNAL_ITEM);
  selectText(fake, 'Three');
  await insert(editor, EMAIL_ITEM);
  const links = readLinks(fake.getContent());
  expect(links.map((link) => [link.attributes.href, link.text])).toEqual([
    ['https://example.com/a', 'One'],
    ['mailto:ann@example.com', 'Three'],
  ]);
  expect(bodyText(fake)).toBe('One Two Three');
});

test('a menu item with an unknown type shows an alert and inserts nothing', async () => {
  const item = { name: 'chapter', title: 'Link to a chapter', form: EXTERNAL_ITEM.form };
  await stubLinkForms({ form: item.form, validation: valid(EXTERNAL_VALUES) });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two</p>');
  selectText(fake, 'Two');
  const levels = fake.levelCount;
  const closed = open(editor, item);
  const dialog = await findLoadedDialog(item.title);
  clickIn(dialog, 'Insert link');
  await waitFor(
    () => {
      const alerts = within(dialog).getAllByRole('alert');
      expect(alerts.map((alert) => alert.textContent).join(' ')).toContain(
        'The editor does not know the link type "chapter".',
      );
    },
    { timeout: 100 },
  );
  expect(screen.getByRole('dialog', { name: item.title })).toBe(dialog);
  expect(fake.getContent()).toBe('<p>One Two</p>');
  expect(fake.levelCount).toBe(levels);
  clickIn(dialog, 'Cancel');
  await expectClosed(closed);
  expect(fake.getContent()).toBe('<p>One Two</p>');
});

test('an answer that arrives after Cancel inserts nothing', async () => {
  const deferred = defer();
  const api = await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    validation: () => deferred.pending,
  });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two</p>');
  selectText(fake, 'Two');
  const levels = fake.levelCount;
  focusElsewhere();
  const closed = open(editor, EXTERNAL_ITEM);
  const dialog = await findLoadedDialog(EXTERNAL_ITEM.title);
  clickIn(dialog, 'Insert link');
  await waitFor(() => expect(postsOf(api)).toHaveLength(1), { timeout: 100 });
  clickIn(dialog, 'Cancel');
  await expectClosed(closed);
  await act(() => Promise.resolve(deferred.release(json(200, { values: EXTERNAL_VALUES }))));
  await settle();
  expect(fake.getContent()).toBe('<p>One Two</p>');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(fake.levelCount).toBe(levels);
  expect(document.activeElement).toBe(frameOf(fake));
});

test('a form that cannot be read shows its error, and Cancel leaves the editor', async () => {
  await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    schema: answer(
      { status: 'error', errors: [{ type: 'error', code: 'server_error', value: 'Broken' }] },
      500,
    ),
    validation: valid(EXTERNAL_VALUES),
  });
  renderShell();
  const { editor, fake } = startLinkEditor('<p>One Two</p>');
  selectText(fake, 'Two');
  focusElsewhere();
  const closed = open(editor, EXTERNAL_ITEM);
  const dialog = await findDialog(EXTERNAL_ITEM.title);
  const alert = await within(dialog).findByRole('alert', {}, { timeout: 100 });
  expect(alert.textContent).not.toBe('');
  expect(within(dialog).queryByRole('button', { name: 'Insert link' })).toBeNull();
  clickIn(dialog, 'Cancel');
  await expectClosed(closed);
  expect(fake.getContent()).toBe('<p>One Two</p>');
  expect(fake.selection.getContent({ format: 'text' })).toBe('Two');
  expect(document.activeElement).toBe(frameOf(fake));
});
