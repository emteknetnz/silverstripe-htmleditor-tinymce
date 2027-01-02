/* eslint-disable jsx-a11y/control-has-associated-label -- the field holder labels this control through its id */
import { _t, resolveComponent, type FieldProps } from '@silverstripe/admin';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor, RawEditorOptions } from 'tinymce';
import { bindEditorValue } from '../lib/bindEditorValue';
import { registerEmbedPlugin, setEmbedTools } from '../lib/embedPlugin';
import { registerLinkPlugin, setLinkTools, type LinkMenuItem } from '../lib/linkPlugin';
import { loadTinyMce } from '../lib/loadTinyMce';
import { registerMediaPlugin, setMediaTools } from '../lib/mediaPlugin';
import { openLinkDialog } from '../lib/openLinkDialog';
import { registerShortcodePlugin } from '../lib/shortcodes/shortcodePlugin';

type Config = Record<string, unknown> & { baseURL: string };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isConfig = (value: unknown): value is Config =>
  isObject(value) && typeof value.baseURL === 'string';

/** The TinyMCE options of the field, or null for a field that is a plain text area */
const readConfig = (data: FieldProps['data']): Config | null => {
  const attributes = data.attributes;
  const json = isObject(attributes) ? attributes['data-config'] : undefined;
  if (typeof json !== 'string') {
    return null;
  }
  const config: unknown = JSON.parse(json);
  return isConfig(config) ? config : null;
};

const isLinkMenuItem = (value: unknown): value is LinkMenuItem =>
  isObject(value) &&
  typeof value.name === 'string' &&
  typeof value.title === 'string' &&
  (typeof value.form === 'string'
    ? value.component === undefined
    : // The module that holds the component may not be installed
      typeof value.component === 'string' && resolveComponent(value.component) !== null);

const readLinkMenu = (data: FieldProps['data']): LinkMenuItem[] =>
  Array.isArray(data.linkMenu) ? data.linkMenu.filter(isLinkMenuItem) : [];

/** A dialog of an image or an embed, or null when the server names none or its module is not installed */
const readInsertDialog = (data: FieldProps['data'], key: 'media' | 'embed') => {
  const dialogs = data.insertDialogs;
  const name = isObject(dialogs) ? dialogs[key] : undefined;
  return typeof name === 'string' ? resolveComponent(name) : null;
};

/** The `upload_folder_id` option of the editor, where a dialog's gallery opens. 0 is the top level */
const readFolderId = (config: Config): number => Number(config.upload_folder_id) || 0;

/** The `plugins` option of the server with the plugins of this module added */
const addPlugins = (plugins: unknown): string[] => {
  const names = typeof plugins === 'string' ? plugins.split(/[\s,]+/) : plugins;
  const given = Array.isArray(names) ? names.map(String).filter(Boolean) : [];
  return [...given, 'sslink', 'ssshortcodes', 'ssmedia', 'ssembed'];
};

const setOrRemove = (element: Element, name: string, value: string | undefined) => {
  if (value === undefined) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
};

const HtmlEditorField = (props: FieldProps) => {
  const { id, name, value, data, onChange, onBlur, message, readOnly, disabled, describedBy } =
    props;
  const [config] = useState(() => readConfig(data));
  const [isRunning, setIsRunning] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const bindingRef = useRef<ReturnType<typeof bindEditorValue> | null>(null);
  // The editor outlives a render, so its callbacks read the props from here
  const propsRef = useRef(props);

  useLayoutEffect(() => {
    propsRef.current = props;
  });

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!config || !textarea) {
      return undefined;
    }
    let isCancelled = false;

    const setup = (editor: Editor) => {
      editorRef.current = editor;
      setLinkTools(editor, {
        menu: readLinkMenu(propsRef.current.data),
        openDialog: (item, isEdit) =>
          void openLinkDialog(editor, item, propsRef.current.record, isEdit, readFolderId(config)),
      });
      const mediaDialog = readInsertDialog(propsRef.current.data, 'media');
      if (mediaDialog) {
        setMediaTools(editor, { Component: mediaDialog, folderId: readFolderId(config) });
      }
      const embedDialog = readInsertDialog(propsRef.current.data, 'embed');
      if (embedDialog) {
        setEmbedTools(editor, { Component: embedDialog, folderId: readFolderId(config) });
      }
      bindingRef.current = bindEditorValue(
        editor,
        () => propsRef.current.value,
        (next) => propsRef.current.onChange(next),
      );
      editor.on('blur', () => propsRef.current.onBlur());
      editor.on('init', () => {
        // The form focuses the iframe element, which alone puts no caret in the editor
        editor.iframeElement?.addEventListener('focus', () => editor.focus());
        setIsRunning(true);
      });
    };

    loadTinyMce(config.baseURL)
      .then(async (tinymce) => {
        if (isCancelled) {
          return;
        }
        const { title, readOnly: isReadOnly, disabled: isDisabled } = propsRef.current;
        const options: RawEditorOptions = { ...config, target: textarea, setup };
        delete options.selector;
        options.plugins = addPlugins(config.plugins);
        const rowHeight = config.row_height;
        if (typeof rowHeight === 'string' || typeof rowHeight === 'number') {
          options.height = rowHeight;
        }
        if (isReadOnly || isDisabled) {
          options.readonly = true;
        }
        if (typeof title === 'string') {
          options.iframe_aria_text = title;
        }
        registerLinkPlugin(tinymce);
        registerShortcodePlugin(tinymce);
        registerMediaPlugin(tinymce);
        registerEmbedPlugin(tinymce);
        await tinymce.init(options);
      })
      .catch(() => {
        if (!isCancelled) {
          setHasFailed(true);
        }
      });

    // A layout effect, so that TinyMCE removes its elements while they are still in the document
    return () => {
      isCancelled = true;
      editorRef.current?.remove();
      editorRef.current = null;
      bindingRef.current = null;
    };
  }, [config]);

  useEffect(() => {
    bindingRef.current?.apply(value);
  }, [value]);

  useEffect(() => {
    const frame = editorRef.current?.iframeElement;
    if (!isRunning || !frame) {
      return;
    }
    setOrRemove(frame, 'aria-invalid', message === null ? undefined : 'true');
    setOrRemove(frame, 'aria-describedby', describedBy);
  }, [isRunning, message, describedBy]);

  return (
    <div>
      <textarea
        ref={textareaRef}
        id={id}
        name={name}
        className="form-control"
        value={typeof value === 'string' ? value : ''}
        readOnly={readOnly}
        disabled={disabled}
        // The iframe is the control while the editor runs, and the form focuses the first invalid one
        aria-invalid={isRunning ? undefined : message !== null}
        aria-describedby={isRunning ? undefined : describedBy}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => onBlur()}
        // A click on the field's label reaches the hidden textarea
        onClick={() => {
          if (isRunning) {
            editorRef.current?.focus();
          }
        }}
      />
      {hasFailed ? (
        <div className="alert alert-danger" role="alert">
          {_t('TinyMCE.EDITOR_LOAD_FAILED', 'The editor could not be loaded.')}
        </div>
      ) : null}
    </div>
  );
};

export default HtmlEditorField;
