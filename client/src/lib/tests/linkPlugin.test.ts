import { cleanup, render } from '@testing-library/react';
import type { TinyMCE } from 'tinymce';
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import {
  CONFIG,
  fieldElement,
  makeData,
  makeProps,
  settle,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import {
  createdEditors,
  loads,
  pluginNames,
  resetTinyMce,
  tinymce,
  type FakeEditor,
  type MenuItem,
} from '../../fields/tests/tinymceHarness';
import { registerLinkPlugin, setLinkTools, type LinkMenuItem } from '../linkPlugin';
import { EMAIL_ITEM, ITEMS, PHONE_ITEM, EXTERNAL_ITEM } from './linkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  document.body.replaceChildren();
});

const getTinyMce = (): TinyMCE => {
  Object.assign(window, { tinymce });
  if (!window.tinymce) {
    throw new Error('There is no tinymce');
  }
  return window.tinymce;
};

const spyOnAdd = () => {
  const add = vi.spyOn(tinymce.PluginManager, 'add');
  onTestFinished(() => add.mockRestore());
  return add;
};

const startPlain = (menu: LinkMenuItem[]) => {
  const openDialog = vi.fn();
  const textarea = document.createElement('textarea');
  textarea.id = `Editor_${createdEditors.length}`;
  document.body.append(textarea);
  void getTinyMce().init({
    target: textarea,
    plugins: ['sslink'],
    setup: (editor) => setLinkTools(editor, { menu, openDialog }),
  });
  const fake = createdEditors.at(-1);
  if (!fake) {
    throw new Error('No editor was created');
  }
  fake.start();
  return { fake, openDialog };
};

const buttonEntries = (fake: FakeEditor): MenuItem[] => {
  let entries: MenuItem[] = [];
  fake.ui.registry.getAll().buttons.sslink?.fetch?.((items) => {
    entries = items;
  });
  return entries;
};

const nestedEntries = (fake: FakeEditor): MenuItem[] =>
  fake.ui.registry.getAll().menuItems.sslink?.getSubmenuItems?.() ?? [];

const summarise = (items: MenuItem[]) => items.map(({ type, text }) => ({ type, text }));

const menuItems = (...titles: string[]) => titles.map((text) => ({ type: 'menuitem', text }));

test('registerLinkPlugin adds sslink to the page once', () => {
  const add = spyOnAdd();
  registerLinkPlugin(getTinyMce());
  registerLinkPlugin(getTinyMce());
  expect(add).toHaveBeenCalledTimes(1);
  expect(add.mock.calls[0]?.[0]).toBe('sslink');
});

test('the toolbar button and the context menu item hold the menu of their editor', () => {
  registerLinkPlugin(getTinyMce());
  const first = startPlain(ITEMS);
  const second = startPlain([PHONE_ITEM]);
  const allTitles = menuItems(...ITEMS.map((item) => item.title));
  [first, second].forEach(({ fake }) => {
    const { buttons, menuItems: nested } = fake.ui.registry.getAll();
    expect(buttons.sslink).toMatchObject({ tooltip: 'Insert link', icon: 'link' });
    expect(nested.sslink).toMatchObject({ text: 'Insert link', icon: 'link' });
  });
  expect(summarise(buttonEntries(first.fake))).toEqual(allTitles);
  expect(summarise(nestedEntries(first.fake))).toEqual(allTitles);
  expect(summarise(buttonEntries(second.fake))).toEqual(menuItems(PHONE_ITEM.title));
  expect(summarise(nestedEntries(second.fake))).toEqual(menuItems(PHONE_ITEM.title));
  buttonEntries(first.fake)
    .find((item) => item.text === EMAIL_ITEM.title)
    ?.onAction();
  nestedEntries(second.fake)
    .find((item) => item.text === PHONE_ITEM.title)
    ?.onAction();
  expect(first.openDialog.mock.calls).toEqual([[EMAIL_ITEM]]);
  expect(second.openDialog.mock.calls).toEqual([[PHONE_ITEM]]);
});

test.each([
  {
    name: 'no plugins',
    plugins: undefined,
    names: ['sslink', 'ssshortcodes', 'ssmedia', 'ssembed'],
  },
  {
    name: 'a string of plugins',
    plugins: 'lists code',
    names: ['lists', 'code', 'sslink', 'ssshortcodes', 'ssmedia', 'ssembed'],
  },
  {
    name: 'a list of plugins',
    plugins: ['lists', 'code'],
    names: ['lists', 'code', 'sslink', 'ssshortcodes', 'ssmedia', 'ssembed'],
  },
])('the field lists sslink with $name from the server', async ({ plugins, names }) => {
  const data = makeData({ ...CONFIG, plugins }, ITEMS);
  render(fieldElement(makeProps({ data })));
  const editor = await startEditor();
  expect(pluginNames(editor.options.plugins)).toEqual(names);
  expect(summarise(buttonEntries(editor))).toEqual(menuItems(...ITEMS.map((item) => item.title)));
});

test('a field that mounts again has its own link menu again', async () => {
  const add = spyOnAdd();
  const first = render(fieldElement(makeProps({ data: makeData(CONFIG, [EXTERNAL_ITEM]) })));
  await startEditor();
  first.unmount();
  render(fieldElement(makeProps({ data: makeData(CONFIG, [PHONE_ITEM]) })));
  const second = await startEditor();
  expect(summarise(buttonEntries(second))).toEqual(menuItems(PHONE_ITEM.title));
  expect(add.mock.calls.map(([name]) => name)).toEqual([
    'sslink',
    'ssshortcodes',
    'ssmedia',
    'ssembed',
  ]);
});

test('a plain text area registers no link plugin', async () => {
  const data = { attributes: { 'data-editor': 'textarea' }, rows: 5 };
  render(fieldElement(makeProps({ data })));
  await settle();
  expect(loads).toEqual([]);
  expect(createdEditors).toEqual([]);
  expect(tinymce.PluginManager.get('sslink')).toBeUndefined();
});
