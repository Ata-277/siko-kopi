import React from 'react';
import { LayoutChangeEvent, View } from 'react-native';

import Rise from '@/components/rise';
import { PartSeen } from '@/hooks/use-seen';

interface StagedProps {
  seen: Partial<Record<string, boolean>>;
  onPart: (key: string) => (e: LayoutChangeEvent) => void;
  children: React.ReactNode;
}

// Bagian-bagian halaman muncul bergiliran, dan isinya tahu kapan bagiannya terlihat (usePartSeen).
export default function Staged({ seen, onPart, children }: StagedProps) {
  return React.Children.toArray(children).map((part, i) => {
    const key = String((part as React.ReactElement).key ?? i);
    return (
      <View key={key} onLayout={onPart(key)}>
        <PartSeen.Provider value={!!seen[key]}><Rise index={i}>{part}</Rise></PartSeen.Provider>
      </View>
    );
  });
}
