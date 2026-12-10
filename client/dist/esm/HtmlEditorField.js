import { jsx, jsxs, Fragment } from "react/jsx-runtime";
import { useId, useRef, useEffect, useMemo, useState } from "react";
import { useQuery, callApi, buildDefaultValues, normaliseFields, RhfAdapter, SchemaForm, ApiError, ErrorList, useFormState } from "@silverstripe/admin";
const createInitConfig = (rawConfig, target) => {
  const { selector, external_plugins: externalPlugins = {}, ...rest } = rawConfig;
  const plugins = Object.fromEntries(
    Object.entries(externalPlugins).filter(([name]) => !name.startsWith("ss"))
  );
  return { ...rest, external_plugins: plugins, target };
};
const normalise = (html) => String(html || "").replace(/>\s+</g, "><").trim();
const isSameContent = (first, second) => normalise(first) === normalise(second);
const PLUGIN_NAME = "sslink";
const registerLinkPlugin = (tinymce) => {
  if (tinymce.PluginManager.get(PLUGIN_NAME)) {
    return;
  }
  tinymce.PluginManager.add(PLUGIN_NAME, (editor) => {
    editor.ui.registry.addMenuButton(PLUGIN_NAME, {
      icon: "link",
      tooltip: "Insert link",
      fetch: (callback) => callback((editor.ssLinkMenu || []).map((item) => ({
        type: "menuitem",
        text: item.title,
        onAction: () => editor.ssOpenLinkDialog(item)
      })))
    });
  });
};
const hasValue = (value) => value !== void 0 && value !== null && String(value) !== "";
const buildHref = (type, values) => {
  const anchor = hasValue(values.Anchor) ? `#${values.Anchor}` : "";
  switch (type) {
    case "internal":
      return `[sitetree_link,id=${values.PageID}]${anchor}`;
    case "external":
      return `${values.Link}${anchor}`;
    case "email": {
      const subject = hasValue(values.Subject) ? `?subject=${encodeURIComponent(values.Subject)}` : "";
      return `mailto:${values.Link}${subject}`;
    }
    default:
      throw new Error(`Unknown link type "${type}"`);
  }
};
const buildLinkAttributes = (type, values) => {
  const attributes = { href: buildHref(type, values) };
  if (type !== "email" && values.TargetBlank) {
    attributes.target = "_blank";
    attributes.rel = "noopener noreferrer";
  }
  if (hasValue(values.Description)) {
    attributes.title = values.Description;
  }
  return attributes;
};
const FOCUSABLE = "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]";
const getFormsUrl = (form) => {
  const { apiUrl } = JSON.parse(document.getElementById("ss-boot").textContent);
  return `${apiUrl}/admin/forms/${form}`;
};
const FormErrors = () => /* @__PURE__ */ jsx(ErrorList, { errors: useFormState().errors });
const InsertButton = () => {
  const { submit, isSubmitting } = useFormState();
  return /* @__PURE__ */ jsx("button", { type: "button", className: "btn btn-primary", disabled: isSubmitting, onClick: () => submit(), children: "Insert" });
};
const LinkForm = ({ item, onInsert }) => {
  const formsUrl = getFormsUrl(item.form);
  const { data, error } = useQuery({
    queryKey: ["editor-link-form", item.form],
    queryFn: () => callApi("GET", `${formsUrl}/schema`),
    gcTime: 0,
    refetchOnWindowFocus: false
  });
  const defaultValues = useMemo(
    () => data ? buildDefaultValues(normaliseFields(data.schema.fields, data.state && data.state.fields)) : {},
    [data]
  );
  const submit = async ({ values }) => {
    try {
      const answer = await callApi("POST", `${formsUrl}:validate`, values);
      onInsert(item.name, answer.values);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 422) {
        return { errors: caught.errors };
      }
      throw caught;
    }
    return {};
  };
  if (error) {
    return /* @__PURE__ */ jsx("p", { role: "alert", children: error.message });
  }
  if (!data) {
    return /* @__PURE__ */ jsx("p", { children: "Loading" });
  }
  return /* @__PURE__ */ jsxs(RhfAdapter, { defaultValues, onSubmit: submit, children: [
    /* @__PURE__ */ jsx(SchemaForm, { schema: data.schema, state: data.state }),
    /* @__PURE__ */ jsx(FormErrors, {}),
    /* @__PURE__ */ jsx(InsertButton, {})
  ] });
};
const LinkDialog = ({ editor, item, onClose }) => {
  const headingId = useId();
  const dialogRef = useRef(null);
  useEffect(() => {
    dialogRef.current.focus();
    return () => editor.focus();
  }, []);
  const handleInsert = (type, values) => {
    editor.execCommand("mceInsertLink", false, buildLinkAttributes(type, values));
    onClose();
  };
  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    const focusable = dialogRef.current.querySelectorAll(FOCUSABLE);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };
  return /* @__PURE__ */ jsx("div", { className: "editor-link-dialog__backdrop", children: /* @__PURE__ */ jsxs(
    "div",
    {
      ref: dialogRef,
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": headingId,
      tabIndex: -1,
      className: "editor-link-dialog",
      onKeyDown: handleKeyDown,
      children: [
        /* @__PURE__ */ jsxs("div", { className: "editor-link-dialog__header", children: [
          /* @__PURE__ */ jsx("h2", { id: headingId, className: "editor-link-dialog__title", children: item.title }),
          /* @__PURE__ */ jsx("button", { type: "button", className: "btn btn-secondary", onClick: onClose, children: "Close" })
        ] }),
        /* @__PURE__ */ jsx(LinkForm, { item, onInsert: handleInsert })
      ]
    }
  ) });
};
let scriptPromise = null;
const loadTinyMce = (baseURL) => {
  if (window.tinymce) {
    return Promise.resolve(window.tinymce);
  }
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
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
  var _a;
  try {
    return JSON.parse(((_a = data == null ? void 0 : data.attributes) == null ? void 0 : _a["data-config"]) || "{}");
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
  const setEditorContent = (editor, content) => {
    isApplyingRef.current = true;
    editor.setContent(content || "");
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
        plugins: [initConfig.plugins, "sslink"].filter(Boolean).join(" "),
        setup: (editor) => {
          editorRef.current = editor;
          editor.ssLinkMenu = data == null ? void 0 : data.linkMenu;
          editor.ssOpenLinkDialog = setLinkItem;
          editor.on("input change undo redo SetContent", () => {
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
          editor.on("init", () => {
            setEditorContent(editor, valueRef.current);
          });
        }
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
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx("textarea", { ref: textareaRef, id, name, defaultValue: value || "" }),
    linkItem && editorRef.current && /* @__PURE__ */ jsx(LinkDialog, { editor: editorRef.current, item: linkItem, onClose: () => setLinkItem(null) })
  ] });
};
export {
  HtmlEditorField as default
};
