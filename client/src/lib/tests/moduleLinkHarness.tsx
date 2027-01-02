/* eslint-disable react/jsx-no-literals, no-restricted-syntax -- test text, not user-facing strings */
import { act, within } from '@testing-library/react';
import { useState } from 'react';
import { vi } from 'vitest';
import { loadModule } from '../../../../../admin/client/src/lib/modules/moduleLoader';
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import { chooseFromMenu, findDialog } from './linkHarness';

export const CHAPTER_TITLE = 'Link to a chapter';
export const CHAPTER_CLASS = 'App\\Links\\ChapterLink';
export const CHAPTER_FORM = { name: 'chapter', title: CHAPTER_TITLE, form: 'editor-external-link' };
export const CHAPTER_COMPONENT = {
  name: 'chapter',
  title: CHAPTER_TITLE,
  component: CHAPTER_CLASS,
};
export const CHAPTER_HREF = '[chapter,id=5]';

type Attributes = Record<string, string | number>;

export type ChapterDialogProps = {
  values: Record<string, unknown> | null;
  folderId: number;
  requireLinkText: boolean;
  onInsert: (values: Record<string, unknown>, attributes: Attributes) => void;
  onClose: () => void;
};

export const setRegistry = (registry: Record<string, string>) => {
  const boot = document.createElement('script');
  boot.type = 'application/json';
  boot.id = 'ss-boot';
  boot.textContent = JSON.stringify({ registry });
  document.body.append(boot);
};

/** Both the module cache and the component cache are per URL */
export const createDialogUrl = () => `/_resources/test/dialogs/${crypto.randomUUID()}.js`;

/** A registered component that records its props. The test sets what its insert button gives */
export const registerChapterDialog = async (
  attributes: Attributes = { href: CHAPTER_HREF },
  values: Record<string, unknown> = {},
) => {
  const rendered = vi.fn<(props: ChapterDialogProps) => void>();
  const insertion = { values, attributes };
  const ChapterDialog = (props: ChapterDialogProps) => {
    const [chapter, setChapter] = useState('');
    rendered(props);
    return (
      <>
        <input
          aria-label="Chapter"
          value={chapter}
          onChange={(event) => setChapter(event.target.value)}
        />
        <button
          type="button"
          onClick={() => {
            props.onInsert(insertion.values, insertion.attributes);
            props.onClose();
          }}
        >
          Insert chapter
        </button>
        <button type="button" onClick={props.onClose}>
          Give up
        </button>
      </>
    );
  };
  const url = createDialogUrl();
  setRegistry({ [CHAPTER_CLASS]: url });
  await loadModule(url, () => Promise.resolve({ default: ChapterDialog }));
  const readProps = (): ChapterDialogProps => {
    const last = rendered.mock.lastCall;
    if (!last) {
      throw new Error('The chapter dialog was not rendered');
    }
    return last[0];
  };
  return { insertion, readProps };
};

/** The dialog, once the component is there */
export const findComponentDialog = async (title = CHAPTER_TITLE) => {
  // For the lazy load of the component
  await act(() => new Promise<void>((done) => setTimeout(done, 20)));
  const dialog = await findDialog(title);
  await within(dialog).findByRole('button', { name: 'Insert chapter' }, { timeout: 100 });
  return dialog;
};

export const openComponentDialog = (editor: FakeEditor, title = CHAPTER_TITLE) => {
  chooseFromMenu(editor, title);
  return findComponentDialog(title);
};
