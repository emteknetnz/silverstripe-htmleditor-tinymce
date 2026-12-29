/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import {
  valid,
  VALIDATE,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import {
  CONFIG,
  fieldElement,
  makeData,
  makeProps,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import { ALL_ITEMS } from './editLinkHarness';
import { EXTERNAL_ITEM, getTextNode, putCaret, readLinks, stubLinkForms } from './linkHarness';
import { ANCHOR_ITEM, INTERNAL_ITEM, stubPageForm } from './pageLinkHarness';

export const URL_A = 'https://example.com/a';
export const URL_B = 'https://example.com/b';
export const URL_Z = 'https://example.com/z';
export const BLANK = { target: '_blank', rel: 'noopener noreferrer' };
export const LINKED = `<p>One <a href="${URL_A}">Two</a></p>`;
export const NESTED = `<p>One <a href="${URL_A}">Two <strong>Bold</strong> Three</a> Four</p>`;
export const IMAGE = `<p>One <a href="${URL_A}"><img src="a.png" alt="A"></a> Four</p>`;

export const external = (values: Record<string, unknown> = {}) => ({
  Link: URL_B,
  Anchor: '',
  Description: '',
  TargetBlank: null,
  ...values,
});

export const stubExternal = (...answers: Record<string, unknown>[]) => {
  let count = 0;
  return stubLinkForms({
    form: EXTERNAL_ITEM.form,
    validation: () => valid(answers[Math.min(count++, answers.length - 1)] ?? {})(),
  });
};

export const stubFor = (item: typeof ANCHOR_ITEM, values: Record<string, unknown>) =>
  item === INTERNAL_ITEM || item === ANCHOR_ITEM
    ? stubPageForm(item, valid(values))
    : stubLinkForms({ form: item.form, validation: valid(values) });

export const caretIn = (fake: FakeEditor, text: string, offset = 1) =>
  putCaret(fake, getTextNode(fake, text), offset);

export const linksOf = (fake: FakeEditor) =>
  readLinks(fake.getContent()).map((link) => [link.attributes, link.text]);

export const postedBodies = (api: Awaited<ReturnType<typeof stubExternal>>, form: string) =>
  api.callsTo('POST', VALIDATE(form)).map((call) => call.body);

export const linkTo = (href: string) => `<p>One <a href="${href}">Two</a></p>`;
export const startWithToolbar = async (name: string) => {
  render(fieldElement(makeProps({ id: name, name, data: makeData(CONFIG, ALL_ITEMS) })));
  const editor = await startEditor();
  const container = editor.getContainer();
  container?.insertAdjacentHTML(
    'beforeend',
    `<div class="tox-toolbar"><button type="button" title="Bold" aria-label="Bold" class="tox-tbtn"></button><button type="button" title="Insert link" aria-label="Insert link" aria-haspopup="true" class="tox-tbtn tox-tbtn--select"></button></div>`,
  );
  const buttons = Array.from(container?.querySelectorAll('button') ?? []);
  const clicks = buttons.map((button) => {
    const spy = vi.fn();
    button.addEventListener('click', spy);
    return spy;
  });
  return { editor, buttons, clicks };
};
