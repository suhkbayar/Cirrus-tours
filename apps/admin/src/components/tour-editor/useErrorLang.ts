import { useEffect, useState } from 'react';
import type { Lang } from '@/lib/tour-editor';

/** A language state that jumps to the language an error is in, unless both languages have one. */
export function useErrorLang(initial: Lang, errorEn?: string, errorMn?: string): [Lang, (lang: Lang) => void] {
  const [lang, setLang] = useState<Lang>(initial);
  useEffect(() => {
    if (errorMn && !errorEn) setLang('mn');
    else if (errorEn && !errorMn) setLang('en');
  }, [errorEn, errorMn]);
  return [lang, setLang];
}
