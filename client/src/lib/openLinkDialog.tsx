import { _t, RecordlessForm, resolveComponent } from '@silverstripe/admin';
import type { Editor } from 'tinymce';
import { ComponentLinkDialog } from './ComponentLinkDialog';
import { findEmbed, setCaretInNewParagraph } from './embedContent';
import { findLink, readLinkElement } from './linkElement';
import type { LinkMenuItem } from './linkPlugin';
import type { LinkAttributes } from './links';
import { openEditorDialog } from './openEditorDialog';
import { useLinkInsert, type NewLink } from './useLinkInsert';

type LinkDialogProps = {
  type: string;
  form: string;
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
  type,
  form,
  context,
  fieldData,
  values: initialValues,
  currentRel,
  currentHref,
  isEdit,
  onInsert,
  onClose,
}: LinkDialogProps) => {
  const { alert, insert } = useLinkInsert(type, currentRel, currentHref, onInsert);

  const handleSubmit = (
    values: Record<string, unknown>,
    attributes: Record<string, string | number>,
  ) => {
    if (insert(values, attributes)) {
      onClose();
    }
  };

  return (
    <>
      {alert}
      <RecordlessForm
        name={form}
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

export const insertLink = (editor: Editor, { attributes, text }: NewLink, hasText: boolean) => {
  editor.undoManager.transact(() => {
    // A link in an embed would be lost by the next store, so it goes after the embed
    const embed = findEmbed(editor);
    if (embed) {
      setCaretInNewParagraph(editor, embed);
    }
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
export const updateLink = (editor: Editor, link: Element, attributes: LinkAttributes) => {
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

/**
 * Resolves when the dialog has closed. `record` is that of the field, `isEdit` is for "Edit link",
 * and `folderId` is where the gallery of a component opens
 */
export const openLinkDialog = async (
  editor: Editor,
  item: LinkMenuItem,
  record?: string,
  isEdit = false,
  folderId = 0,
): Promise<void> => {
  // A selection in a link edits or replaces that link, so no link is made inside a link
  const link = findLink(editor);
  const current = link ? readLinkElement(editor, link) : null;
  const values = current?.type === item.name ? current.values : undefined;
  const text = editor.selection.getContent({ format: 'text' });
  // The nodes, because a plugin can write an image in the content of the selection as a short code
  const hasImage = editor.selection.getRng().cloneContents().querySelector('img') !== null;
  // A link in an embed has no part of it, so it needs a text of its own
  const needsText = !link && (findEmbed(editor) !== null || (text.trim() === '' && !hasImage));
  const chosen: { link?: NewLink } = {};
  const shared = {
    currentRel: link ? editor.dom.getAttrib(link, 'rel') : null,
    currentHref: link ? editor.dom.getAttrib(link, 'href') : null,
    onInsert: (inserted: NewLink) => {
      chosen.link = inserted;
    },
  };

  let isEditorThere: boolean;
  if (item.component !== undefined) {
    const Component = resolveComponent(item.component);
    if (!Component) {
      return;
    }
    isEditorThere = await openEditorDialog(
      editor,
      ComponentLinkDialog,
      {
        ...shared,
        Component,
        type: item.name,
        values: values ?? null,
        folderId,
        requireLinkText: needsText,
      },
      { title: item.title, size: 'xl' },
    );
  } else {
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
    isEditorThere = await openEditorDialog(
      editor,
      LinkDialog,
      { ...shared, type: item.name, form: item.form, context, fieldData, values, isEdit },
      { title: item.title },
    );
  }

  if (!isEditorThere) {
    return;
  }
  if (!chosen.link) {
    return;
  }
  if (!link) {
    insertLink(editor, chosen.link, needsText);
  } else if (editor.getBody().contains(link)) {
    updateLink(editor, link, chosen.link.attributes);
  }
};
