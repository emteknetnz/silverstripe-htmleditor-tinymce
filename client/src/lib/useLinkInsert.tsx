import { _t, inject } from '@silverstripe/admin';
import { useState } from 'react';
import { buildLinkAttributes, type LinkAttributes, type LinkValues } from './links';

export type NewLink = { attributes: LinkAttributes; text: string };

/**
 * What a link dialog does with the choice: `insert` gives the link to `onInsert`, or answers false
 * and sets `alert` when none can be built
 */
export const useLinkInsert = (
  type: string,
  currentRel: string | null,
  currentHref: string | null,
  onInsert: (link: NewLink) => void,
) => {
  const [hasFailed, setHasFailed] = useState(false);

  const insert = (values: LinkValues, attributes: LinkValues): boolean => {
    let built: LinkAttributes;
    try {
      built = buildLinkAttributes(type, values, currentRel, currentHref, attributes);
    } catch {
      setHasFailed(true);
      return false;
    }
    onInsert({ attributes: built, text: typeof values.Text === 'string' ? values.Text : '' });
    return true;
  };

  const alert = hasFailed ? (
    <div className="alert alert-danger m-3 mb-0" role="alert">
      {inject(_t('TinyMCE.UNKNOWN_LINK_TYPE', 'The editor does not know the link type "{type}".'), {
        type,
      })}
    </div>
  ) : null;

  return { alert, insert };
};
