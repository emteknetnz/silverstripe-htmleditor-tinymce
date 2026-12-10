import { useEffect, useRef, useState } from 'react';
import { createInitConfig, isSameContent } from './editorConfig';
import { registerLinkPlugin } from './linkPlugin';
import LinkDialog from './LinkDialog';
import './LinkDialog.css';

let scriptPromise = null;

const loadTinyMce = (baseURL) => {
  if (window.tinymce) {
    return Promise.resolve(window.tinymce);
  }
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${baseURL}/tinymce.min.js`;
      script.onload = () => resolve(window.tinymce);
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error(`Could not load TinyMCE from ${script.src}`));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
};

const parseConfig = (data) => {
  try {
    return JSON.parse(data?.attributes?.['data-config'] || '{}');
  } catch (error) {
    return {};
  }
};

const HtmlEditorField = ({ id, name, value, data, onChange }) => {
  const textareaRef = useRef(null);
  const editorRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const lastContentRef = useRef(null);
  const [linkItem, setLinkItem] = useState(null);
  const isApplyingRef = useRef(true);
  onChangeRef.current = onChange;
  valueRef.current = value;

  // TinyMCE normalises what it is given ('$Foo' becomes '<p>$Foo</p>'), so content set from the form is the baseline, not an edit
  const setEditorContent = (editor, content) => {
    isApplyingRef.current = true;
    editor.setContent(content || '');
    isApplyingRef.current = false;
    lastContentRef.current = editor.getContent();
  };

  useEffect(() => {
    let isCancelled = false;
    const config = parseConfig(data);
    loadTinyMce(config.baseURL).then((tinymce) => {
      if (isCancelled || !textareaRef.current) {
        return;
      }
      registerLinkPlugin(tinymce);
      const initConfig = createInitConfig(config, textareaRef.current);
      tinymce.init({
        ...initConfig,
        plugins: [initConfig.plugins, 'sslink'].filter(Boolean).join(' '),
        setup: (editor) => {
          editorRef.current = editor;
          editor.ssLinkMenu = data?.linkMenu;
          editor.ssOpenLinkDialog = setLinkItem;
          editor.on('input change undo redo SetContent', () => {
            if (isApplyingRef.current) {
              return;
            }
            const content = editor.getContent();
            if (lastContentRef.current !== null && isSameContent(content, lastContentRef.current)) {
              return;
            }
            lastContentRef.current = content;
            if (!isSameContent(content, valueRef.current)) {
              onChangeRef.current(null, { value: content });
            }
          });
          editor.on('init', () => {
            setEditorContent(editor, valueRef.current);
          });
        },
      });
    });
    return () => {
      isCancelled = true;
      if (editorRef.current) {
        editorRef.current.remove();
        editorRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.initialized && !isSameContent(editor.getContent(), value)) {
      setEditorContent(editor, value);
    }
  }, [value]);

  return (
    <>
      <textarea ref={textareaRef} id={id} name={name} defaultValue={value || ''} />
      {linkItem && editorRef.current && (
        <LinkDialog editor={editorRef.current} item={linkItem} onClose={() => setLinkItem(null)} />
      )}
    </>
  );
};

export default HtmlEditorField;
