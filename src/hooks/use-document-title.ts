import { useEffect } from 'react';

/** Set the browser tab's title. Never put patient details in it: titles end up in browser history. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
