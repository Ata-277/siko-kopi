import React from 'react';

import { Chip, Chips } from '@/components/ui';
import { usePreferences } from '@/context/preferences-context';

export default function LanguageChips() {
  const { language, update } = usePreferences();
  return (
    <Chips>
      <Chip title="Indonesia" selected={language === 'id'} onPress={() => update({ language: 'id' })} />
      <Chip title="English" selected={language === 'en'} onPress={() => update({ language: 'en' })} />
    </Chips>
  );
}
