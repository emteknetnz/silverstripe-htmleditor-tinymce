import { useEffect, useRef, type ComponentType } from 'react';
import { useLinkInsert, type NewLink } from './useLinkInsert';

/** What the component of a link menu item gets */
export type InsertDialogProps = {
  /** Those of the link being edited, when it has the type of the item. null otherwise */
  values: Record<string, unknown> | null;
  /** Where a gallery opens. 0 is the top level */
  folderId: number;
  requireLinkText: boolean;
  onInsert: (values: Record<string, unknown>, attributes: Record<string, string | number>) => void;
  onClose: () => void;
};

type ComponentLinkDialogProps = Pick<
  InsertDialogProps,
  'values' | 'folderId' | 'requireLinkText' | 'onClose'
> & {
  Component: ComponentType<Record<string, unknown>>;
  type: string;
  currentRel: string | null;
  currentHref: string | null;
  onInsert: (link: NewLink) => void;
};

export const ComponentLinkDialog = ({
  Component,
  type,
  currentRel,
  currentHref,
  values,
  folderId,
  requireLinkText,
  onInsert,
  onClose,
}: ComponentLinkDialogProps) => {
  const { alert, insert } = useLinkInsert(type, currentRel, currentHref, onInsert);
  const isClosedRef = useRef(false);
  const isRefusedRef = useRef(false);

  useEffect(() => {
    isClosedRef.current = false;
    return () => {
      isClosedRef.current = true;
    };
  }, []);

  const handleInsert: InsertDialogProps['onInsert'] = (newValues, attributes) => {
    if (isClosedRef.current) {
      return;
    }
    isRefusedRef.current = !insert(newValues, attributes);
    // Only the onClose of the same step is ignored, which would take the message away
    queueMicrotask(() => {
      isRefusedRef.current = false;
    });
  };

  const handleClose = () => {
    if (isClosedRef.current || isRefusedRef.current) {
      return;
    }
    isClosedRef.current = true;
    onClose();
  };

  return (
    <>
      {alert}
      <Component
        values={values}
        folderId={folderId}
        requireLinkText={requireLinkText}
        onInsert={handleInsert}
        onClose={handleClose}
      />
    </>
  );
};
