import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-5 py-20 text-center">
      <p className="text-sm font-semibold tracking-wide text-brand">SHIPWATCH</p>
      <p className="mt-5 text-6xl font-semibold tracking-tight text-ink">404</p>
      <h1 className="mt-3 text-2xl font-semibold text-ink">That page could not be found</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted">
        The address may be incorrect, or the page may have moved. Your saved scan reports remain in this browser.
      </p>
      <Link href="/" className="button-primary mt-7">Back to ShipWatch</Link>
    </main>
  );
}
