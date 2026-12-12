"use client";

import { useState } from "react";

export function CopyLink({ url, copy, copied }: { url: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="break-all rounded-xl bg-black/5 px-3 py-2 text-sm">{url}</code>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(url).then(() => setDone(true));
        }}
        className="min-h-10 rounded-xl px-3 text-sm font-bold ring-1 ring-black/10"
      >
        {done ? `✓ ${copied}` : `📋 ${copy}`}
      </button>
      <a href={url} target="_blank" rel="noreferrer" className="min-h-10 rounded-xl px-3 py-2 text-sm font-bold text-purple">↗</a>
    </div>
  );
}
