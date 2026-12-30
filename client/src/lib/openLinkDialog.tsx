import { _t, inject, openModal, RecordlessForm } from '@silverstripe/admin';
import { useState } from 'react';
import type { Editor } from 'tinymce';
import { findLink, readLinkElement } from './linkElement';
import type { LinkMenuItem } from './linkPlugin';
import { buildLinkAttributes, type LinkAttributes } from './links';

type NewLink = { attributes: LinkAttributes; text: string };

type LinkDialogProps = {
  item: LinkMenuItem;
  context: Record<string, string>;
  fieldData: Record<string, Record<string, unknown>>;
  /** Those of the link being edited, when it has the type of the dialog */
  values: Record<string, unknown> | undefined;
  currentRel: string | null;
  currentHref: string | null;
  isEdit: boolean;
  onInsert: (link: NewLink) => void;
  onClose: () => void;
};

// Marks the new link until its attributes are set, because `mceInsertLink` changes spaces in `href`
const PENDING_HREF = 'sslink:pending';

const LinkDialog = ({
  item,
  context,
  fieldData,
  values: initialValues,
  currentRel,
  currentHref,
  isEdit,
  onInsert,
  onClose,
}: LinkDialogProps) => {
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (values: Record<string, unknown>) => {
    let attributes: LinkAttributes;
    try {
      attributes = buildLinkAttributes(item.name, values, currentRel, currentHref);
    } catch {
      setError(
        inject(
          _t('TinyMCE.UNKNOWN_LINK_TYPE', 'The editor does not know the link type "{type}".'),
          { type: item.name },
        ),
      );
      return;
    }
    onInsert({ attributes, text: typeof values.Text === 'string' ? values.Text : '' });
    onClose();
  };

  return (
    <>
      {error === null ? null : (
        <div className="alert alert-danger m-3 mb-0" role="alert">
          {error}
        </div>
      )}
      <RecordlessForm
        name={item.form}
        context={context}
        fieldData={fieldData}
        values={initialValues}
        submitLabel={
          isEdit
            ? _t('TinyMCE.UPDATE_LINK', 'Update link')
            : _t('TinyMCE.INSERT_LINK', 'Insert link')
        }
        onSubmit={handleSubmit}
        onCancel={onClose}
      />
    </>
  );
};

const insertLink = (editor: Editor, { attributes, text }: NewLink, hasText: boolean) => {
  editor.undoManager.transact(() => {
    if (hasText) {
      const marked = editor.dom.createHTML('a', { href: PENDING_HREF }, editor.dom.encode(text));
      editor.insertContent(marked);
    } else {
      editor.execCommand('mceInsertLink', false, { href: PENDING_HREF });
    }
    const links = editor.dom.select(`a[href="${PENDING_HREF}"]`);
    links.forEach((link) => editor.dom.setAttribs(link, { ...attributes }));
    const last = links.at(-1);
    if (last) {
      const range = last.ownerDocument.createRange();
      range.setStartAfter(last);
      range.collapse(true);
      editor.selection.setRng(range);
    }
  });
};

/** One step of undo. An attribute with a null value is removed */
const updateLink = (editor: Editor, link: Element, attributes: LinkAttributes) => {
  editor.undoManager.transact(() => editor.dom.setAttribs(link, { ...attributes }));
};

/** The `id` and `name` attributes in the content, which leaves out the editor's own elements */
const readAnchors = (content: string): string[] => {
  const { body } = new DOMParser().parseFromString(content, 'text/html');
  return Array.from(body.querySelectorAll('[id], [name]')).flatMap((element) =>
    [element.getAttribute('id'), element.getAttribute('name')].filter((anchor): anchor is string =>
      Boolean(anchor),
    ),
  );
};

/** Resolves when the dialog has closed. `record` is that of the field, `isEdit` is for "Edit link" */
export const openLinkDialog = async (
  editor: Editor,
  item: LinkMenuItem,
  record?: string,
  isEdit = false,
): Promise<void> => {
  // A selection in a link edits or replaces that link, so no link is made inside a link
  const link = findLink(editor);
  const current = link ? readLinkElement(editor, link) : null;
  const values = current?.type === item.name ? current.values : undefined;
  const text = editor.selection.getContent({ format: 'text' });
  const needsText =
    !link && text.trim() === '' && !/<img[\s/>]/i.test(editor.selection.getContent());
  const bookmark = editor.selection.getBookmark(2, true);
  const chosen: { link?: NewLink } = {};
  const context: Record<string, string> = needsText ? { requireLinkText: '1' } : {};
  const fieldData: LinkDialogProps['fieldData'] = {};
  const pageId = /^cms\/pages\/(\d+)$/.exec(record ?? '')?.[1];
  const linkedPageId = values?.PageID;
  if (typeof linkedPageId === 'number') {
    context.itemID = String(linkedPageId);
  } else if (item.name === 'anchor' && pageId !== undefined) {
    context.itemID = pageId;
  }
  if (item.name === 'anchor' && pageId !== undefined) {
    fieldData.Anchor = {
      unsaved: { pageId: Number(pageId), anchors: readAnchors(editor.getContent()) },
    };
  }

  await openModal(
    LinkDialog,
    {
      item,
      context,
      fieldData,
      values,
      currentRel: link ? editor.dom.getAttrib(link, 'rel') : null,
      currentHref: link ? editor.dom.getAttrib(link, 'href') : null,
      isEdit,
      onInsert: (inserted: NewLink) => {
        chosen.link = inserted;
      },
    },
    { title: item.title },
  );

  if (editor.removed) {
    return;
  }
  // After the modal closed, so that its focus trap and its return of focus do not win
  editor.focus();
  editor.selection.moveToBookmark(bookmark);
  if (!chosen.link) {
    return;
  }
  if (!link) {
    insertLink(editor, chosen.link, needsText);
  } else if (editor.getBody().contains(link)) {
    updateLink(editor, link, chosen.link.attributes);
  }
};
