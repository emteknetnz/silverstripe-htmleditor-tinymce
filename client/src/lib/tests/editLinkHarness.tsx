import { act, render, within } from '@testing-library/react';
import { vi } from 'vitest';
import {
  CONFIG,
  fieldElement,
  makeData,
  makeProps,
  settle,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import type { UiSpec } from '../../fields/tests/fakeRegistry';
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import {
  clickIn,
  EMAIL_ITEM,
  EXTERNAL_ITEM,
  findLoadedDialog,
  getBody,
  PHONE_ITEM,
  renderShell,
  waitForNoDialog,
} from './linkHarness';
import { ANCHOR_ITEM, INTERNAL_ITEM } from './pageLinkHarness';

export const ALL_ITEMS = [INTERNAL_ITEM, EXTERNAL_ITEM, ANCHOR_ITEM, EMAIL_ITEM, PHONE_ITEM];

export const renderContent = async (
  value: string,
  items: object[] = ALL_ITEMS,
  config: object = CONFIG,
) => {
  renderShell();
  const onChange = vi.fn();
  const data = makeData(config, items);
  render(fieldElement(makeProps({ record: 'cms/pages/6', value, onChange, data })));
  const editor = await startEditor();
  return { editor, onChange };
};

/** The buttons of the context toolbars that TinyMCE 6.8.6 would show for the selection */
export const readContextButtons = (fake: FakeEditor): UiSpec[] => {
  const { contextToolbars, buttons } = fake.ui.registry.getAll();
  const body = getBody(fake);
  let node: Element | null = fake.selection.getNode();
  while (node && node !== body) {
    const element = node;
    const matches = Object.values(contextToolbars).filter((spec) => spec.predicate?.(element));
    if (matches.length > 0) {
      return matches
        .flatMap((spec) => (spec.items ?? '').split(/[\s|]+/))
        .flatMap((name) => {
          const button: UiSpec | undefined = buttons[name];
          return button ? [button] : [];
        });
    }
    node = node.parentElement;
  }
  return [];
};

export const clickContextButton = (fake: FakeEditor, text: string) => {
  const button = readContextButtons(fake).find((spec) => spec.text === text);
  if (!button) {
    throw new Error(`The context toolbar has no button ${text}`);
  }
  act(() => button.onAction?.());
};

export const openEdit = async (fake: FakeEditor, title: string) => {
  clickContextButton(fake, 'Edit link');
  // As in openDialog(), for the lazy field components of the page forms
  await act(() => new Promise<void>((done) => setTimeout(done, 20)));
  const dialog = await findLoadedDialog(title, 'Update link');
  // The field components can load after the submit button shows. Every link form has this field
  await within(dialog).findByRole('textbox', { name: 'Link description' });
  return dialog;
};

export const submitDialog = async (dialog: HTMLElement, submitLabel = 'Update link') => {
  clickIn(dialog, submitLabel);
  await waitForNoDialog();
  await settle();
};

export const getInput = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole<HTMLInputElement>('textbox', { name });

export const getNewTab = (dialog: HTMLElement) =>
  within(dialog).getByRole<HTMLInputElement>('checkbox', { name: 'Open in new window/tab' });

export const readInputs = (dialog: HTMLElement, names: string[]) =>
  Object.fromEntries(names.map((name) => [name, getInput(dialog, name).value]));
