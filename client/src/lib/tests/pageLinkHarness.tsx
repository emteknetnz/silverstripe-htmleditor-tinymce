/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import type { FieldProps } from '@silverstripe/admin';
import { act, within } from '@testing-library/react';
import { readFixture } from '../../../../../admin/client/src/contract/tests/readFixture';
import type { FormSchemaAnswer } from '../../../../../admin/client/src/contract/types';
import {
  answer,
  type Answers,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordFixtures';
import {
  SCHEMA,
  VALIDATE,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import ApiTreePicker from '../../../../../admin/client/src/fields/ApiTreePicker';
import { loadModule } from '../../../../../admin/client/src/lib/modules/moduleLoader';
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import { chooseFromMenu, findLoadedDialog, stubLinkForms } from './linkHarness';

export const INTERNAL_ITEM = {
  name: 'internal',
  title: 'Page on this site',
  form: 'editor-internal-link',
};
export const ANCHOR_ITEM = {
  name: 'anchor',
  title: 'Anchor on a page',
  form: 'editor-anchor-link',
};
const ANCHOR_URL = '/_resources/test/fields/AnchorProbe.js';

const AnchorProbe = ({ id, value, onChange, data }: FieldProps) => (
  <>
    {/* eslint-disable-next-line jsx-a11y/control-has-associated-label -- the field holder labels it by id */}
    <input
      id={id}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange(event.target.value)}
    />
    <output aria-label="Unsaved anchors">{JSON.stringify(data.unsaved ?? null)}</output>
  </>
);

const readSchema = (form: string, hasText: boolean) => {
  const schema = structuredClone(
    readFixture<FormSchemaAnswer>(`form-schema.${form}${hasText ? '-text' : ''}`),
  );
  schema.schema.fields.forEach((field) => {
    if (field.name === 'Anchor' && form === ANCHOR_ITEM.form) {
      Object.assign(field, { componentFile: ANCHOR_URL });
    }
  });
  return schema;
};

export const stubPageForm = async (
  item: typeof ANCHOR_ITEM,
  validation: Answers[string],
  hasText = false,
) => {
  const picker = readSchema(INTERNAL_ITEM.form, false).schema.fields.find(
    (field) => field.name === 'PageID',
  );
  await loadModule(picker?.componentFile ?? '', () => Promise.resolve({ default: ApiTreePicker }));
  await loadModule(ANCHOR_URL, () => Promise.resolve({ default: AnchorProbe }));
  return stubLinkForms({
    form: item.form,
    hasText,
    schema: answer(readSchema(item.form, hasText)),
    validation,
  });
};

export const readQueries = (api: Awaited<ReturnType<typeof stubPageForm>>, form: string) =>
  [...api.callsTo('GET', SCHEMA(form)), ...api.callsTo('POST', VALIDATE(form))].map((call) =>
    Array.from(new URL(call.url, 'http://x').searchParams.entries()).sort(),
  );

export const openDialog = async (editor: FakeEditor, title: string) => {
  chooseFromMenu(editor, title);
  // Inside act(), where React does not hold back the reveal of a lazy field component.
  // The schema answer reaches the dialog through a timer of TanStack Query, so one turn is not enough
  await act(() => new Promise<void>((done) => setTimeout(done, 20)));
  return findLoadedDialog(title);
};

export const getUnsaved = (dialog: HTMLElement) =>
  within(dialog).getByRole('status', { name: 'Unsaved anchors' });
