import React, { createContext, useCallback, useContext, useEffect } from 'react';

import { Lang, setCurrentLang, translate } from '@/lib/i18n';

const LanguageContext = createContext<Lang>('id');

export function LanguageProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  useEffect(() => setCurrentLang(lang), [lang]);
  return <LanguageContext.Provider value={lang}>{children}</LanguageContext.Provider>;
}

export function useT(): (text: string) => string {
  const lang = useContext(LanguageContext);
  return useCallback((text: string) => translate(text, lang), [lang]);
}
