import type { ComponentType } from 'react';
import type { InsertDialogProps } from './ComponentLinkDialog';

type MediaDialogProps = InsertDialogProps & {
  Component: ComponentType<Record<string, unknown>>;
};

/** The component of the server as one that `openModal()` takes */
export const MediaDialog = ({ Component, ...props }: MediaDialogProps) => <Component {...props} />;
