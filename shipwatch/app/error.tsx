"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep the error available to the framework's error reporting without exposing details to visitors.
    console.error("ShipWatch application error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-5 py-20 text-center">
      <p className="text-sm font-semibold tracking-wide text-brand">SHIPWATCH</p>
      <h1 className="mt-4 text-2xl font-semibold text-ink">Something went wrong</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted">
        This page did not load as expected. Your saved reports are stored separately in this browser and are not intentionally changed by this error.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => reset()} className="button-primary">Try again</button>
        <a href="/" className="button-secondary">Go to home</a>
      </div>
    </main>
  );
}
