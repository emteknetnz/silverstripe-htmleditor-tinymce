/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import type { FieldProps } from '@silverstripe/admin';
import { act, render, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import Modal from '../../../../../admin/client/src/components/Modal/Modal';
import { FormFieldHolder } from '../../../../../admin/client/src/containers/AdminShell/form/FormFieldHolder';
import { FormStateProvider } from '../../../../../admin/client/src/lib/form/FormStateProvider';
import {
  useField,
  useFormState,
  useFormValues,
} from '../../../../../admin/client/src/lib/form/hooks';
import type { FormState, FormValues } from '../../../../../admin/client/src/lib/form/context';
import HtmlEditorField from '../HtmlEditorField';
import { createdEditors, loads, type FakeEditor } from './tinymceHarness';

export const FIELD_ID = 'Form_EditForm_Content';

export const CONFIG = {
  selector: '#wrong',
  baseURL: '/tiny/base',
  height: 'auto',
  row_height: '400px',
  toolbar: ['bold italic', 'sslink code'],
  contextmenu: 'sslink anchor',
  external_plugins: { lists: '/tiny/base/plugins/lists/plugin.min.js' },
  valid_elements: 'p,strong/b',
  skin: 'silverstripe',
};

export const makeData = (config: object = CONFIG, linkMenu: object[] = []) => ({
  rows: 20,
  attributes: { 'data-editor': 'tinyMCE', 'data-config': JSON.stringify(config) },
  linkMenu,
});

export const makeProps = (overrides: Partial<FieldProps> = {}): FieldProps => ({
  name: 'Content',
  id: FIELD_ID,
  type: 'htmleditor',
  schemaType: 'HTML',
  component: null,
  fieldClass: 'SilverStripe\\Forms\\HTMLEditor\\HTMLEditorField',
  holderId: `${FIELD_ID}_Holder`,
  title: 'Content',
  description: null,
  rightTitle: null,
  leftTitle: null,
  extraClass: '',
  readOnly: false,
  disabled: false,
  autoFocus: false,
  attributes: {},
  data: {},
  value: '<p>One</p>',
  onChange: vi.fn(),
  onBlur: vi.fn(),
  message: null,
  describedBy: undefined,
  ...overrides,
});

export const fieldElement = (props: FieldProps) => (
  <>
    <label htmlFor={props.id}>{props.name}</label>
    <HtmlEditorField {...props} />
  </>
);

/** Answers the oldest open load and waits for the `init` call. The editor does not start yet */
export const openEditor = async (): Promise<FakeEditor> => {
  const load = loads.find((item) => !item.isSettled);
  if (load) {
    await act(() => Promise.resolve(load.resolve()));
  }
  return waitFor(
    () => {
      const editor = createdEditors.find((item) => !item.initialized && !item.removed);
      expect(editor, 'No editor was started by tinymce.init()').toBeDefined();
      if (!editor) {
        throw new Error('No editor was started by tinymce.init()');
      }
      return editor;
    },
    { timeout: 100 },
  );
};

export const startEditor = async (): Promise<FakeEditor> => {
  const editor = await openEditor();
  await act(() => Promise.resolve(editor.start()));
  return editor;
};

/** Lets every settled promise reach the component */
export const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 0)));

export type FieldOptions = {
  value?: string | null;
  data?: Record<string, unknown>;
  isShown?: boolean;
  isInModal?: boolean;
};

export const Field = ({ data }: { data: Record<string, unknown> }) => {
  const field = useField('Content');
  return (
    <FormFieldHolder id={FIELD_ID} title="Content" description={null} message={field.error}>
      {(describedBy) => (
        <HtmlEditorField
          {...makeProps({
            data,
            value: field.value,
            onChange: field.onChange,
            onBlur: field.onBlur,
            message: field.error,
            describedBy,
          })}
        />
      )}
    </FormFieldHolder>
  );
};

/** The form is mounted around the field, so the form stays while the field goes */
export const renderField = (options: FieldOptions = {}) => {
  const { value = '<p>One</p>' } = options;
  const defaultValues = { Content: value };
  const latest: { state?: FormState; values: FormValues } = { values: {} };
  const report = (state: FormState, values: FormValues) => Object.assign(latest, { state, values });
  const Probe = () => {
    report(useFormState(), useFormValues());
    return null;
  };
  let current: FieldOptions = { data: makeData(), isShown: true, ...options };
  const host = () => {
    const field = current.isShown ? <Field data={current.data ?? {}} /> : null;
    return (
      <FormStateProvider defaultValues={defaultValues} onSubmit={() => Promise.resolve(undefined)}>
        {current.isInModal ? (
          <Modal isOpen fade={false} title="Edit row">
            {field}
          </Modal>
        ) : (
          field
        )}
        <Probe />
      </FormStateProvider>
    );
  };
  const view = render(host());
  const form = (): FormState => {
    if (!latest.state) {
      throw new Error('The form has not rendered');
    }
    return latest.state;
  };
  return {
    form,
    readForm: () => ({ value: latest.values.Content, isDirty: form().isDirty }),
    startEditor,
    rerenderField: (patch: FieldOptions) => {
      current = { ...current, ...patch };
      view.rerender(host());
    },
  };
};
