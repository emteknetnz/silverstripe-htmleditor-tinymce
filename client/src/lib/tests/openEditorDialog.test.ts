/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { createElement, Fragment } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import { openEditorDialog } from '../openEditorDialog';
import {
  clickIn,
  findDialog,
  getElement,
  putCaret,
  renderShell,
  selectText,
  startLinkEditor,
  waitForNoDialog,
} from './linkHarness';

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const CONTENT = '<p>One Two Three</p>';
const TITLE = 'A dialog';

const LabelDialog = ({ label, onClose }: { label: string; onClose: () => void }) =>
  createElement(
    Fragment,
    null,
    createElement('p', null, label),
    createElement('button', { type: 'button', onClick: onClose }, 'Done'),
  );

const pressEscape = () => {
  const target = document.activeElement ?? document.body;
  const key = { key: 'Escape', code: 'Escape', keyCode: 27 };
  fireEvent.keyDown(target, key);
  fireEvent.keyUp(target, key);
};

/** A control outside the editor that has focus, so the modal has somewhere else to return it */
const focusElsewhere = () => {
  const button = document.createElement('button');
  document.body.append(button);
  button.focus();
};

const setUp = () => {
  renderShell();
  const started = startLinkEditor(CONTENT);
  selectText(started.fake, 'Two');
  focusElsewhere();
  return started;
};

const open = async (editor: Parameters<typeof openEditorDialog>[0]) => {
  let closed!: Promise<boolean>;
  act(() => {
    closed = openEditorDialog(
      editor,
      LabelDialog,
      { label: 'Hello' },
      { title: TITLE, size: 'xl' },
    );
  });
  const dialog = await findDialog(TITLE);
  return { closed, dialog };
};

const selectedText = (fake: FakeEditor) => fake.selection.getContent({ format: 'text' });

test.each([
  { name: 'its own button', close: (dialog: HTMLElement) => clickIn(dialog, 'Done') },
  { name: 'Escape', close: pressEscape },
  { name: 'the Close button', close: (dialog: HTMLElement) => clickIn(dialog, 'Close') },
])('a dialog closed with $name gives focus and the selection back', async ({ close }) => {
  const { editor, fake } = setUp();
  const levels = fake.levelCount;
  const { closed, dialog } = await open(editor);
  expect(within(dialog).getByText('Hello')).toBeTruthy();
  expect(dialog.querySelector('.modal-dialog')?.classList.contains('modal-xl')).toBe(true);
  putCaret(fake, getElement(fake, 'p'), 0);
  close(dialog);
  await waitForNoDialog();
  await expect(closed).resolves.toBe(true);
  expect(selectedText(fake)).toBe('Two');
  expect(document.activeElement).toBe(fake.iframeElement);
  expect(fake.getContent()).toBe(CONTENT);
  expect(fake.levelCount).toBe(levels);
});

test('a removed editor is left alone when the dialog closes', async () => {
  const { editor, fake } = setUp();
  const { closed, dialog } = await open(editor);
  act(() => {
    fake.remove();
  });
  fake.focus.mockClear();
  clickIn(dialog, 'Done');
  await waitForNoDialog();
  await expect(closed).resolves.toBe(false);
  expect(fake.focus).not.toHaveBeenCalled();
});

test('two dialogs one after the other keep their own selection', async () => {
  const { editor, fake } = setUp();
  const first = await open(editor);
  clickIn(first.dialog, 'Done');
  await waitForNoDialog();
  await expect(first.closed).resolves.toBe(true);
  selectText(fake, 'Three');
  const second = await open(editor);
  putCaret(fake, getElement(fake, 'p'), 0);
  clickIn(second.dialog, 'Done');
  await waitForNoDialog();
  await expect(second.closed).resolves.toBe(true);
  expect(selectedText(fake)).toBe('Three');
});
