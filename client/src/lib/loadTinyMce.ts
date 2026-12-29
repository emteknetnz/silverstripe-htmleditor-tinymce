import type { TinyMCE } from 'tinymce';

declare global {
  interface Window {
    tinymce?: TinyMCE;
  }
}

let pending: Promise<TinyMCE> | null = null;

/** Loads `tinymce.min.js` once for the page. A call after a failed load tries again. */
export const loadTinyMce = (baseUrl: string): Promise<TinyMCE> => {
  pending ??= new Promise<TinyMCE>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${baseUrl}/tinymce.min.js`;
    const fail = () => {
      pending = null;
      script.remove();
      reject(new Error(`TinyMCE did not load from ${script.src}`));
    };
    script.addEventListener('load', () => {
      if (window.tinymce) {
        resolve(window.tinymce);
      } else {
        fail();
      }
    });
    script.addEventListener('error', fail);
    document.head.append(script);
  });
  return pending;
};
