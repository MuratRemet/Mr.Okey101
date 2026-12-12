"use client";

import { useSearchParams } from "next/navigation";

/** Toont een melding als ?<param>=1 in de adresbalk staat (bijv. na het wijzigen van een wachtwoord). */
export function QueryNotice({ param, message }: { param: string; message: string }) {
  if (useSearchParams().get(param) !== "1") return null;
  return (
    <p role="status" className="mb-4 rounded-2xl bg-green-50 px-4 py-3 text-green-900">
      {message}
    </p>
  );
}
