import { useEffect, useId, useMemo, useRef } from 'react';
import {
  callApi,
  ApiError,
  useQuery,
  useFormState,
  SchemaForm,
  RhfAdapter,
  ErrorList,
  normaliseFields,
  buildDefaultValues,
} from '@silverstripe/admin';
import { buildLinkAttributes } from './linkAttributes';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]';

const getFormsUrl = (form) => {
  const { apiUrl } = JSON.parse(document.getElementById('ss-boot').textContent);
  return `${apiUrl}/admin/forms/${form}`;
};

const FormErrors = () => <ErrorList errors={useFormState().errors} />;

const InsertButton = () => {
  const { submit, isSubmitting } = useFormState();
  return (
    <button type="button" className="btn btn-primary" disabled={isSubmitting} onClick={() => submit()}>
      Insert
    </button>
  );
};

const LinkForm = ({ item, onInsert }) => {
  const formsUrl = getFormsUrl(item.form);
  const { data, error } = useQuery({
    queryKey: ['editor-link-form', item.form],
    queryFn: () => callApi('GET', `${formsUrl}/schema`),
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const defaultValues = useMemo(
    () => (data ? buildDefaultValues(normaliseFields(data.schema.fields, data.state && data.state.fields)) : {}),
    [data]
  );

  const submit = async ({ values }) => {
    try {
      const answer = await callApi('POST', `${formsUrl}:validate`, values);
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
    return <p role="alert">{error.message}</p>;
  }
  if (!data) {
    return <p>Loading</p>;
  }
  return (
    <RhfAdapter defaultValues={defaultValues} onSubmit={submit}>
      <SchemaForm schema={data.schema} state={data.state} />
      <FormErrors />
      <InsertButton />
    </RhfAdapter>
  );
};

/**
 * A modal over the editor: the record-less form of one link type, and Insert wraps the selection
 */
const LinkDialog = ({ editor, item, onClose }) => {
  const headingId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    dialogRef.current.focus();
    return () => editor.focus();
  }, []);

  const handleInsert = (type, values) => {
    editor.execCommand('mceInsertLink', false, buildLinkAttributes(type, values));
    onClose();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') {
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

  return (
    <div className="editor-link-dialog__backdrop">
      {/* Escape and Tab are handled on the dialog itself, as the dialog pattern asks */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="editor-link-dialog"
        onKeyDown={handleKeyDown}
      >
        <div className="editor-link-dialog__header">
          <h2 id={headingId} className="editor-link-dialog__title">{item.title}</h2>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
        <LinkForm item={item} onInsert={handleInsert} />
      </div>
    </div>
  );
};

export default LinkDialog;
