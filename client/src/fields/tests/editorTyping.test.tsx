/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { createDeferred } from '../../../../../admin/client/src/containers/AdminShell/tree/tests/treeHarness';
import type {
  FormState,
  FormValues,
  Submission,
} from '../../../../../admin/client/src/lib/form/context';
import { FormStateProvider } from '../../../../../admin/client/src/lib/form/FormStateProvider';
import { useFormState, useFormValues } from '../../../../../admin/client/src/lib/form/hooks';
import { Field, makeData, startEditor } from './editorFieldHarness';
import { createdEditors, resetTinyMce, type FakeEditor } from './tinymceHarness';

vi.mock('../../lib/loadTinyMce', async () => {
  const { loadTinyMce } = await import('./tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
});

const edit = (editor: FakeEditor, html: string, eventName?: string) =>
  act(() => editor.edit(html, eventName));

/**
 * A form around the field that saves as the record form does: a submit waits for `release()`, marks
 * the stored values as saved and then gives the form those as its new defaults.
 */
const renderHost = async (start = '<p>One</p>') => {
  const latest: {
    state?: FormState;
    values: FormValues;
    setDefaults?: (values: FormValues) => void;
  } = { values: {} };
  const submissions: Submission[] = [];
  let held = createDeferred<string>();
  let pending: Promise<void> | undefined;
  const report = (state: FormState, values: FormValues) => Object.assign(latest, { state, values });
  const Probe = () => {
    report(useFormState(), useFormValues());
    return null;
  };
  const Host = () => {
    const [defaultValues, setDefaults] = useState<FormValues>({ Content: start });
    Object.assign(latest, { setDefaults });
    return (
      <FormStateProvider
        defaultValues={defaultValues}
        onSubmit={async (submission, markSaved) => {
          submissions.push(submission);
          const stored = { Content: await held.promise };
          markSaved(stored);
          setDefaults(stored);
          return undefined;
        }}
      >
        <Field data={makeData()} />
        <Probe />
      </FormStateProvider>
    );
  };
  render(<Host />);
  const editor = await startEditor();
  return {
    editor,
    submissions,
    readForm: () => ({ value: latest.values.Content, isDirty: latest.state!.isDirty }),
    submit: () => {
      held = createDeferred<string>();
      act(() => {
        pending = latest.state!.submit();
      });
    },
    release: async (content: string) => {
      await act(async () => {
        held.resolve(content);
        await pending;
      });
    },
    replaceDefaults: (content: string) => act(() => latest.setDefaults!({ Content: content })),
  };
};

/** Saves `<p>First</p>` and types a second block while the save is held */
const typeDuringSave = async () => {
  const host = await renderHost();
  edit(host.editor, '<p>First</p>');
  host.submit();
  edit(host.editor, '<p>First</p><p>Second</p>');
  await host.release('<p>First</p>');
  return host;
};

test('text typed during a held save stays, with the caret, and the form is dirty', async () => {
  const { editor, submissions, readForm } = await typeDuringSave();
  expect(submissions[0].values.Content).toBe('<p>First</p>');
  expect(editor.setCalls).toEqual([]);
  expect(editor.getContent()).toBe('<p>First</p>\n<p>Second</p>');
  expect(readForm()).toEqual({ value: '<p>First</p>\n<p>Second</p>', isDirty: true });
  expect(createdEditors).toHaveLength(1);
});

test('text typed during a save stays when the server stored something else', async () => {
  const { editor, readForm, submit, release } = await renderHost();
  edit(editor, '<p>First</p><script>x</script>');
  submit();
  edit(editor, '<p>Second</p>');
  await release('<p>First</p>');
  expect(editor.setCalls).toEqual([]);
  expect(editor.getContent()).toBe('<p>Second</p>');
  expect(readForm()).toEqual({ value: '<p>Second</p>', isDirty: true });
});

test('an editor that nobody touched during the save takes the changed server value', async () => {
  const { editor, readForm, submit, release } = await renderHost();
  edit(editor, '<p>First</p><script>x</script>');
  submit();
  await release('<p>First</p>');
  expect(editor.setCalls).toEqual(['<p>First</p>']);
  expect(editor.getContent()).toBe('<p>First</p>');
  expect(readForm()).toEqual({ value: '<p>First</p>', isDirty: false });
  edit(editor, '<p>Third</p>');
  expect(readForm().isDirty).toBe(true);
  edit(editor, '<p>First</p>', 'undo');
  expect(readForm()).toEqual({ value: '<p>First</p>', isDirty: false });
});

test('undo after a save that text was typed through goes back to the saved content', async () => {
  const { editor, readForm } = await typeDuringSave();
  edit(editor, '<p>First</p>', 'undo');
  expect(readForm()).toEqual({ value: '<p>First</p>', isDirty: false });
  edit(editor, '<p>One</p>', 'undo');
  expect(readForm()).toEqual({ value: '<p>One</p>', isDirty: true });
  edit(editor, '<p>First</p>', 'redo');
  expect(readForm()).toEqual({ value: '<p>First</p>', isDirty: false });
  expect(editor.setCalls).toEqual([]);
});

test.each([
  { name: 'markup', start: '<p>One</p>' },
  { name: 'a placeholder', start: '$Foo' },
])('an undo during the save stays, from a start of $name', async ({ start }) => {
  const { editor, readForm, submit, release } = await renderHost(start);
  const first = editor.getContent();
  edit(editor, '<p>First</p>');
  submit();
  edit(editor, first, 'undo');
  await release('<p>First</p>');
  expect(editor.setCalls).toEqual([]);
  expect(editor.getContent()).toBe(first);
  expect(readForm()).toEqual({ value: start, isDirty: true });
});

test('a second save sends what was typed during the first', async () => {
  const { editor, submissions, readForm, submit, release } = await typeDuringSave();
  submit();
  await release('<p>First</p>\n<p>Second</p>');
  expect(submissions[1].values.Content).toBe('<p>First</p>\n<p>Second</p>');
  expect(submissions[1].dirtyNames).toEqual(['Content']);
  expect(readForm().isDirty).toBe(false);
  expect(editor.setCalls).toEqual([]);
  edit(editor, '<p>Third</p>');
  expect(readForm()).toEqual({ value: '<p>Third</p>', isDirty: true });
});

test.each([
  {
    name: 'an edit open keeps the edit',
    typed: '<p>Mine</p>',
    setCalls: [],
    expected: '<p>Mine</p>',
    isDirty: true,
  },
  {
    name: 'no edit takes them',
    typed: null,
    setCalls: ['<p>Server</p>'],
    expected: '<p>Server</p>',
    isDirty: false,
  },
])('new saved values from beside the form with $name', async (row) => {
  const { editor, readForm, replaceDefaults } = await renderHost();
  if (row.typed !== null) {
    edit(editor, row.typed);
  }
  replaceDefaults('<p>Server</p>');
  expect(editor.setCalls).toEqual(row.setCalls);
  expect(readForm()).toEqual({ value: row.expected, isDirty: row.isDirty });
});
