'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';
import { audioEngine } from '@/lib/audio';

interface SharePopoverProps {
  weaponName: string;
  onClose: () => void;
}

export function SharePopover({ weaponName, onClose }: SharePopoverProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? window.location.href
      : 'https://my-weapons.vercel.app';
  const shareText = `Playing ${weaponName} in real-time webcam hand-tracking AR on GRIPFIRE — no download, 100% in browser!`;

  const handleCopy = async () => {
    audioEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard restrictions */
    }
  };

  const handleNativeShare = async () => {
    audioEngine.playUiClick();
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'GRIPFIRE — Free Webcam AR Gun Game & 3D Hand-Tracking Action Play',
          text: shareText,
          url: shareUrl,
        });
        onClose();
      } catch {
        /* user cancelled */
      }
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);

  const channels = [
    {
      name: 'Share on X',
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
    },
    {
      name: 'Share on Reddit',
      href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
    },
    {
      name: 'Share on LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      name: 'Share on WhatsApp',
      href: `https://wa.me/?text=${encodedText}%20${encodedUrl}`,
    },
  ];

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="w-64 rounded-2xl border border-zinc-800/90 bg-zinc-950/92 p-3 text-xs text-zinc-200 shadow-2xl backdrop-blur-xl">
      <div className="mb-2.5 flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-400">
          Share GRIPFIRE
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] text-zinc-500 hover:text-zinc-200"
        >
          Close
        </button>
      </div>

      <div className="space-y-1">
        {canNativeShare && (
          <button
            type="button"
            onClick={handleNativeShare}
            className="flex w-full items-center justify-between rounded-xl bg-orange-500/15 px-3 py-2 font-medium text-orange-300 transition-colors hover:bg-orange-500/25"
          >
            <span className="flex items-center gap-2">
              <Share2 className="h-3.5 w-3.5" />
              System Share Sheet
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={handleCopy}
          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-zinc-200 transition-colors hover:bg-zinc-900"
        >
          <span className="flex items-center gap-2">
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-orange-400" />
            )}
            <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
          </span>
        </button>

        <div className="my-1.5 border-t border-zinc-800/70" />

        {channels.map((ch) => (
          <a
            key={ch.name}
            href={ch.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => audioEngine.playUiClick()}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
          >
            <span>{ch.name}</span>
            <ExternalLink className="h-3 w-3 text-zinc-500" />
          </a>
        ))}
      </div>
    </div>
  );
}
