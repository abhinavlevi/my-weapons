'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { FirearmId, FirearmSpec } from '@/types/firearm';
import { FirearmThumbnail } from './FirearmThumbnail';

interface CollectionSidebarProps {
  firearms: FirearmSpec[];
  activeId: FirearmId;
  onSelect: (id: FirearmId) => void;
}

export function CollectionSidebar({
  firearms,
  activeId,
  onSelect,
}: CollectionSidebarProps) {
  return (
    <aside className="flex shrink-0 flex-row gap-2 overflow-x-auto border-b border-zinc-800/90 bg-zinc-950/80 p-2.5 lg:w-64 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-3">
      <div className="hidden items-center justify-between px-1 pb-1 lg:flex">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
          Collection
        </span>
        <span className="font-mono text-[10px] text-zinc-600">01 — 05</span>
      </div>

      {firearms.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`group relative flex min-w-[190px] items-center gap-3 rounded-xl border p-2.5 text-left transition-all lg:min-w-0 ${
              isActive
                ? 'border-orange-500/50 bg-zinc-900 shadow-lg shadow-black/30'
                : 'border-zinc-800/70 bg-zinc-900/40 hover:border-zinc-700 hover:bg-zinc-900/80'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId="active-firearm-indicator"
                className="absolute bottom-2.5 left-0 top-2.5 w-0.5 rounded-r bg-orange-500"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              />
            )}

            <FirearmThumbnail id={item.id} active={isActive} />

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] text-zinc-500">
                  {item.index}
                </span>
                {isActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                )}
              </div>
              <p
                className={`truncate text-xs font-semibold ${
                  isActive ? 'text-zinc-100' : 'text-zinc-300'
                }`}
              >
                {item.name}
              </p>
              <p className="truncate text-[11px] text-zinc-500">
                {item.category}
              </p>
            </div>
          </button>
        );
      })}
    </aside>
  );
}
