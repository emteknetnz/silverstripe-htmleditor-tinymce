/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  refusal,
  valid,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import { resetTinyMce } from '../../fields/tests/tinymceHarness';
import { buildLinkAttributes, readLink } from '../links';
import { openEdit, readInputs, renderContent, submitDialog } from './editLinkHarness';
import { caretIn, external, linksOf } from './editLinkSetup';
import { clickIn, EMAIL_ITEM, EXTERNAL_ITEM, stubLinkForms, waitForNoDialog } from './linkHarness';
import { openDialog } from './pageLinkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
});

const buildEmailHref = (current: string, values: Record<string, unknown>) =>
  buildLinkAttributes('email', values, null, `mailto:${current}`).href;

test.each([
  {
    name: 'cc, bcc and body',
    current: 'ann@example.com?cc=bob@example.com&bcc=cy@example.com&body=Line%201%0ALine%202',
    values: { Link: 'dan@example.com', Subject: '' },
    expected: 'dan@example.com?cc=bob@example.com&bcc=cy@example.com&body=Line%201%0ALine%202',
  },
  {
    name: 'an unchanged subject between them, with a mailto: typed',
    current: 'ann@example.com?cc=bob@example.com&subject=Hi&body=Bye',
    values: { Link: 'mailto:dan@example.com', Subject: 'Hi' },
    expected: 'dan@example.com?cc=bob@example.com&subject=Hi&body=Bye',
  },
  {
    name: 'parameters with no value',
    current: 'ann@example.com?cc&bcc=&body=Why?',
    values: { Link: 'dan@example.com', Subject: null },
    expected: 'dan@example.com?cc&bcc=&body=Why?',
  },
  {
    name: 'several recipients',
    current: 'ann@example.com,bob@example.com?cc=cy@example.com',
    values: { Link: 'dan@example.com,eve@example.com', Subject: '' },
    expected: 'dan@example.com,eve@example.com?cc=cy@example.com',
  },
])('a changed email address keeps $name', ({ current, values, expected }) => {
  expect(buildEmailHref(current, values)).toBe(`mailto:${expected}`);
});

test.each([
  {
    name: 'between other parameters',
    current: 'ann@example.com?cc=bob@example.com&subject=Hi&body=Bye',
    expected: 'ann@example.com?cc=bob@example.com&subject=New%20%26%20old%3F&body=Bye',
  },
  {
    name: 'written in capitals',
    current: 'ann@example.com?SUBJECT=Hi&CC=bob@example.com',
    expected: 'ann@example.com?SUBJECT=New%20%26%20old%3F&CC=bob@example.com',
  },
  {
    name: 'empty, after a parameter with a longer name',
    current: 'ann@example.com?subjects=1&subject=&body=Bye',
    expected: 'ann@example.com?subjects=1&subject=New%20%26%20old%3F&body=Bye',
  },
])('a changed subject takes the place of one $name', ({ current, expected }) => {
  const values = { Link: 'ann@example.com', Subject: 'New & old?' };
  expect(buildEmailHref(current, values)).toBe(`mailto:${expected}`);
});

test.each([
  {
    name: 'an added subject goes last',
    current: 'ann@example.com?cc=bob@example.com&body=Bye',
    subject: 'Hi & bye?',
    expected: 'ann@example.com?cc=bob@example.com&body=Bye&subject=Hi%20%26%20bye%3F',
  },
  {
    name: 'an emptied subject goes away',
    current: 'ann@example.com?cc=bob@example.com&subject=Hi&body=Bye',
    subject: '',
    expected: 'ann@example.com?cc=bob@example.com&body=Bye',
  },
  {
    name: 'an emptied subject in capitals goes away',
    current: 'ann@example.com?Subject=Hi&cc=bob@example.com',
    subject: null,
    expected: 'ann@example.com?cc=bob@example.com',
  },
  {
    name: 'an emptied only parameter goes away',
    current: 'ann@example.com?subject=Hi',
    subject: '',
    expected: 'ann@example.com',
  },
])('in an email link, $name', ({ current, subject, expected }) => {
  const values = { Link: 'ann@example.com', Subject: subject };
  expect(buildEmailHref(current, values)).toBe(`mailto:${expected}`);
});

test.each([
  'mailto:ann@example.com?cc=bob@example.com&subject=Hi%20there',
  'mailto:ann@example.com?subject=Hi+there&body=a%0Ab',
  'mailto:ann@example.com?subject=100%',
  'mailto:ann@example.com?Subject=caf%c3%a9&CC=bob@example.com',
  'mailto:ann@example.com?cc&bcc=&subject=Hi',
  'mailto:ann@example.com,bob@example.com?cc=cy@example.com',
])('an unchanged submit keeps %s', (href) => {
  const read = readLink({ href, title: null, target: null });
  if (!read) {
    throw new Error(`readLink gave null for ${href}`);
  }
  expect(buildLinkAttributes(read.type, read.values, null, href).href).toBe(href);
});

test.each(['Subject', 'SUBJECT'])('readLink reads the subject written as %s', (name) => {
  const href = `mailto:ann@example.com?cc=bob@example.com&${name}=Hi%20there`;
  expect(readLink({ href, title: null, target: null })).toEqual({
    type: 'email',
    values: { Link: 'ann@example.com', Subject: 'Hi there', Description: '' },
  });
});

test.each([
  {
    name: 'an email link made an external link',
    type: 'external',
    values: { Link: 'https://example.com/a', Anchor: '' },
    currentHref: 'mailto:ann@example.com?cc=bob@example.com',
    expected: 'https://example.com/a',
  },
  {
    name: 'an external link made an email link',
    type: 'email',
    values: { Link: 'ann@example.com', Subject: '' },
    currentHref: 'https://example.com/a?cc=bob@example.com',
    expected: 'mailto:ann@example.com',
  },
  {
    name: 'a new email link',
    type: 'email',
    values: { Link: 'ann@example.com', Subject: 'Hi' },
    currentHref: null,
    expected: 'mailto:ann@example.com?subject=Hi',
  },
])('$name keeps no parameter', ({ type, values, currentHref, expected }) => {
  expect(buildLinkAttributes(type, values, null, currentHref).href).toBe(expected);
});

const WITH_CC = '<p>One <a href="mailto:ann@example.com?cc=bob@example.com">Two</a></p>';

const stubEmail = (...validations: ReturnType<typeof valid>[]) => {
  let count = 0;
  return stubLinkForms({
    form: EMAIL_ITEM.form,
    validation: () => {
      const validation = validations[Math.min(count++, validations.length - 1)];
      if (!validation) {
        throw new Error('The stub has no answer');
      }
      return validation();
    },
  });
};

const expectOnlyButton = (dialog: HTMLElement, shown: string, hidden: string) => {
  expect(within(dialog).getByRole('button', { name: shown })).toBeTruthy();
  expect(within(dialog).queryByRole('button', { name: hidden })).toBeNull();
};

test('Edit link keeps the parameters over two edits, with an Update link button', async () => {
  await stubEmail(
    valid({ Link: 'dan@example.com', Subject: 'Hi', Description: null }),
    valid({ Link: 'dan@example.com', Subject: 'New', Description: null }),
  );
  const { editor } = await renderContent(
    '<p>One <a href="mailto:ann@example.com?cc=bob@example.com&amp;Subject=Hi" rel="nofollow">Two</a></p>',
  );
  caretIn(editor, 'Two');
  const first = await openEdit(editor, EMAIL_ITEM.title);
  await waitFor(
    () =>
      expect(readInputs(first, ['Email address', 'Subject'])).toEqual({
        'Email address': 'ann@example.com',
        Subject: 'Hi',
      }),
    { timeout: 100 },
  );
  expectOnlyButton(first, 'Update link', 'Insert link');
  await submitDialog(first);
  expect(linksOf(editor)).toEqual([
    [{ href: 'mailto:dan@example.com?cc=bob@example.com&Subject=Hi', rel: 'nofollow' }, 'Two'],
  ]);
  caretIn(editor, 'Two');
  const second = await openEdit(editor, EMAIL_ITEM.title);
  expectOnlyButton(second, 'Update link', 'Insert link');
  await submitDialog(second);
  expect(linksOf(editor)).toEqual([
    [{ href: 'mailto:dan@example.com?cc=bob@example.com&Subject=New', rel: 'nofollow' }, 'Two'],
  ]);
});

test('after a refusal the Update link button and the parameters stay', async () => {
  await stubEmail(
    () => refusal({ field: 'Link', value: 'Invalid email address' }),
    valid({ Link: 'dan@example.com', Subject: '', Description: null }),
  );
  const { editor } = await renderContent(WITH_CC);
  const content = editor.getContent();
  caretIn(editor, 'Two');
  const dialog = await openEdit(editor, EMAIL_ITEM.title);
  clickIn(dialog, 'Update link');
  expect(
    await within(dialog).findByText('Invalid email address', {}, { timeout: 100 }),
  ).toBeTruthy();
  expect(editor.getContent()).toBe(content);
  expect(within(dialog).getByRole('button', { name: 'Update link' })).toBeTruthy();
  await submitDialog(dialog);
  await waitForNoDialog();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(linksOf(editor)).toEqual([[{ href: 'mailto:dan@example.com?cc=bob@example.com' }, 'Two']]);
});

test('the menu over an email link inserts, and keeps the parameters', async () => {
  await stubEmail(valid({ Link: 'dan@example.com', Subject: '', Description: null }));
  const { editor } = await renderContent(WITH_CC);
  caretIn(editor, 'Two');
  const dialog = await openDialog(editor, EMAIL_ITEM.title);
  expectOnlyButton(dialog, 'Insert link', 'Update link');
  await submitDialog(dialog, 'Insert link');
  expect(linksOf(editor)).toEqual([[{ href: 'mailto:dan@example.com?cc=bob@example.com' }, 'Two']]);
});

test('an email link made an external link and back has no old parameter', async () => {
  await stubLinkForms(
    {
      form: EXTERNAL_ITEM.form,
      validation: valid(external({ Link: 'https://example.com/a?cc=x' })),
    },
    {
      form: EMAIL_ITEM.form,
      validation: valid({ Link: 'ann@example.com', Subject: '', Description: null }),
    },
  );
  const { editor } = await renderContent(WITH_CC);
  caretIn(editor, 'Two');
  const first = await openDialog(editor, EXTERNAL_ITEM.title);
  expectOnlyButton(first, 'Insert link', 'Update link');
  await submitDialog(first, 'Insert link');
  expect(linksOf(editor)).toEqual([[{ href: 'https://example.com/a?cc=x' }, 'Two']]);
  caretIn(editor, 'Two');
  const second = await openDialog(editor, EMAIL_ITEM.title);
  expectOnlyButton(second, 'Insert link', 'Update link');
  expect(readInputs(second, ['Email address', 'Subject'])).toEqual({
    'Email address': '',
    Subject: '',
  });
  await submitDialog(second, 'Insert link');
  expect(linksOf(editor)).toEqual([[{ href: 'mailto:ann@example.com' }, 'Two']]);
});
