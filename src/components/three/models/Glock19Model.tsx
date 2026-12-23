'use client';

import React from 'react';
import { FirearmModelProps, Glock17Model } from './Glock17Model';

export function Glock19Model(props: FirearmModelProps) {
  return <Glock17Model {...props} compact />;
}
