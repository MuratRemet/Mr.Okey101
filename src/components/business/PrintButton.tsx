"use client";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-12 rounded-2xl bg-orange px-5 font-bold text-navy">
      {label}
    </button>
  );
}
