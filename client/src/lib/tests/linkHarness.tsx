import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Editor } from 'tinymce';
import { expect } from 'vitest';
import { readFixture } from '../../../../../admin/client/src/contract/tests/readFixture';
import type { FormSchemaAnswer } from '../../../../../admin/client/src/contract/types';
import { ModalHost } from '../../../../../admin/client/src/containers/AdminShell/ModalHost';
import {
  answer,
  answerKey,
  type Answers,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordHarness';
import {
  createClient,
  QueryClientProvider,
  SCHEMA,
  stubForm,
  VALIDATE,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import { DirtyRegistryProvider } from '../../../../../admin/client/src/lib/form/dirty';
import { createdEditors, tinymce, type FakeEditor } from '../../fields/tests/tinymceHarness';

export const EXTERNAL_ITEM = {
  name: 'external',
  title: 'Link to external URL',
  form: 'editor-external-link',
};
export const EMAIL_ITEM = {
  name: 'email',
  title: 'Link to email address',
  form: 'editor-email-link',
};
export const PHONE_ITEM = {
  name: 'phone',
  title: 'Link to phone number',
  form: 'editor-phone-link',
};
export const ITEMS = [EXTERNAL_ITEM, EMAIL_ITEM, PHONE_ITEM];

/** For each type, the values that `:validate` answers and the attributes of the link */
export const ROWS = [
  {
    name: 'external',
    item: EXTERNAL_ITEM,
    values: {
      Link: 'https://example.com/a',
      Description: 'Say "hi" & <go>',
      Anchor: '#top',
      TargetBlank: 1,
    },
    attributes: {
      href: 'https://example.com/a#top',
      title: 'Say "hi" & <go>',
      target: '_blank',
      rel: 'noopener noreferrer',
    },
  },
  {
    name: 'email',
    item: EMAIL_ITEM,
    values: { Link: 'ann@example.com', Subject: 'Hi & bye?', Description: '' },
    attributes: { href: 'mailto:ann@example.com?subject=Hi%20%26%20bye%3F' },
  },
  {
    name: 'phone',
    item: PHONE_ITEM,
    values: { Link: '+64 21 555 0100', Description: 'Call us' },
    attributes: { href: 'tel:+64 21 555 0100', title: 'Call us' },
  },
];

const readSchema = (form: string, hasText: boolean) =>
  readFixture<FormSchemaAnswer>(`form-schema.${form}${hasText ? '-text' : ''}`);

const ALL_SCHEMAS = ITEMS.flatMap((item) => [
  readSchema(item.form, false),
  readSchema(item.form, true),
]);

export type FormStub = {
  /** The API name of the form */
  form: string;
  /** Whether the schema answer is the one with the link text */
  hasText?: boolean;
  schema?: Answers[string];
  validation: Answers[string];
};

/** Stubs the two routes of each form */
export const stubLinkForms = (...forms: FormStub[]) => {
  const answers: Answers = {};
  forms.forEach(({ form, hasText = false, schema, validation }) => {
    answers[answerKey('GET', SCHEMA(form))] = schema ?? answer(readSchema(form, hasText));
    answers[answerKey('POST', VALIDATE(form))] = validation;
  });
  return stubForm(answers, ...ALL_SCHEMAS);
};

export const renderShell = () =>
  render(
    <QueryClientProvider client={createClient()}>
      <DirtyRegistryProvider>
        <ModalHost />
      </DirtyRegistryProvider>
    </QueryClientProvider>,
  );

/** One started fake editor on a textarea in the document */
export const startLinkEditor = (html: string): { editor: Editor; fake: FakeEditor } => {
  const textarea = document.createElement('textarea');
  textarea.id = 'Link_Content';
  textarea.value = html;
  document.body.append(textarea);
  Object.assign(window, { tinymce });
  let captured: Editor | undefined;
  void window.tinymce?.init({
    target: textarea,
    setup: (editor) => {
      captured = editor;
    },
  });
  const fake = createdEditors.at(-1);
  if (!captured || !fake) {
    throw new Error('The fake tinymce started no editor');
  }
  fake.start();
  return { editor: captured, fake };
};

export const getBody = (fake: FakeEditor): HTMLElement => {
  const body = fake.getBody();
  if (!body) {
    throw new Error('The editor has no body');
  }
  return body;
};

export const bodyText = (fake: FakeEditor) => getBody(fake).textContent;

export const getElement = (fake: FakeEditor, selector: string): Element => {
  const element = getBody(fake).querySelector(selector);
  if (!element) {
    throw new Error(`The content has no ${selector}`);
  }
  return element;
};

export const getTextNode = (fake: FakeEditor, text: string): Node => {
  const walker = getBody(fake).ownerDocument.createTreeWalker(getBody(fake), NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node && !node.textContent?.includes(text)) {
    node = walker.nextNode();
  }
  if (!node) {
    throw new Error(`No text node holds "${text}"`);
  }
  return node;
};

export const selectText = (fake: FakeEditor, text: string) => {
  const node = getTextNode(fake, text);
  const start = node.textContent?.indexOf(text) ?? 0;
  const range = getBody(fake).ownerDocument.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + text.length);
  fake.selection.setRng(range);
};

export const putCaret = (fake: FakeEditor, node: Node, offset: number) =>
  fake.selection.setCursorLocation(node, offset);

/** Each link of the HTML, with `rel` as a sorted list of words */
export const readLinks = (html: string) =>
  Array.from(
    new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a'),
    (element) => {
      const attributes = Object.fromEntries(
        Array.from(element.attributes, ({ name, value }) => [
          name,
          name === 'rel' ? value.split(/\s+/).sort().join(' ') : value,
        ]),
      );
      return { attributes, text: element.textContent, element };
    },
  );

export const findDialog = (title: string) =>
  screen.findByRole('dialog', { name: title }, { timeout: 100 });

/** The dialog, once its form is there */
export const findLoadedDialog = async (title: string, submitLabel = 'Insert link') => {
  const dialog = await findDialog(title);
  await within(dialog).findByRole('button', { name: submitLabel }, { timeout: 100 });
  return dialog;
};

export const clickIn = (dialog: HTMLElement, name: string) =>
  fireEvent.click(within(dialog).getByRole('button', { name }));

export const waitForNoDialog = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 100 });

/** Chooses an entry of the editor's `sslink` toolbar menu */
export const chooseFromMenu = (fake: FakeEditor, title: string) => {
  const menu = fake.ui.registry.getAll().buttons.sslink;
  expect(menu, 'The editor has no sslink menu button').toBeDefined();
  act(() => {
    menu?.fetch?.((items) => {
      const item = items.find((entry) => entry.text === title);
      if (!item) {
        throw new Error(`The sslink menu has no entry ${title}`);
      }
      item.onAction();
    });
  });
};
