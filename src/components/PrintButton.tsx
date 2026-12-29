'use client';

import { Printer } from 'lucide-react';

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-lg bg-neutral-100 px-3.5 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-200 transition cursor-pointer"
    >
      <Printer className="h-4 w-4" />
      Print to PDF
    </button>
  );
}
