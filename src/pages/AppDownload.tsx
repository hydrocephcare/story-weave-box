import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import PageBand from "@/components/PageBand";
import { updateMetaTags } from "@/lib/seo";

const APK_URL = "https://github.com/2023mkumbchb-source/ompathstudy-mobile/releases/latest/download/OmpathStudy.apk";
const RELEASES_API = "https://api.github.com/repos/2023mkumbchb-source/ompathstudy-mobile/releases/latest";

export default function AppDownload() {
  const [started, setStarted] = useState(false);
  const [version, setVersion] = useState("");
  const [releaseDate, setReleaseDate] = useState("");

  useEffect(() => {
    updateMetaTags({
      title: "Download OmpathStudy Android App",
      description: "Download the latest OmpathStudy Android application directly from the official release.",
      url: "https://www.ompathstudy.com/download-app",
    });

    const loadLatestRelease = async () => {
      try {
        const response = await fetch(RELEASES_API, {
          headers: { Accept: "application/vnd.github+json" },
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`GitHub release lookup failed: ${response.status}`);
        const release = await response.json();
        const tag = typeof release.tag_name === "string" ? release.tag_name : "";
        const cleanVersion = tag.replace(/-apk$/i, "").replace(/^v/i, "");
        if (cleanVersion) setVersion(`v${cleanVersion}`);
        if (typeof release.published_at === "string") {
          setReleaseDate(
            new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
              new Date(release.published_at),
            ),
          );
        }
      } catch {
        setVersion("Latest release");
      }
    };

    void loadLatestRelease();
  }, []);

  const downloadApk = () => {
    setStarted(true);
    const link = document.createElement("a");
    link.href = APK_URL;
    link.download = "OmpathStudy.apk";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <main className="pb-16">
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Get the app" }]} title="Ompath Study on your phone" lead="The Android app opens your notes, questions and cards without a browser. It is free."
        links={[{ to: "/about-us", label: "About" }, { to: "/contact", label: "Contact" }, { to: "/partners", label: "Partners" }, { to: "/privacy", label: "Privacy and terms" }, { to: "/download-app", label: "Get the app" }]} here="/download-app" />
      <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-10 px-5 py-6 sm:py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <section>
          <h2 className="font-serif text-2xl font-bold">Android app</h2>
          <dl className="mt-3 border-t border-border">
            {[["Version", version], ["Released", releaseDate], ["Works on", "Android 7 or newer"], ["Size", "Under 1 MB"]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-border py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}
          </dl>
          <button type="button" onClick={downloadApk} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90"><Download className="h-5 w-5" aria-hidden /> Download the app</button>
          {started && <p role="status" className="mt-3 text-sm text-primary">Download started. Open the file when it finishes.</p>}
        </section>
        <section>
          <h2 className="font-serif text-2xl font-bold">How to install it</h2>
          <ol className="mt-3 border-t border-border">
            {["Tap Download the app and wait for OmpathStudy.apk to finish.", "Open the file from your notifications or Downloads.", "If Android asks, allow your browser to install apps, then tap Install.", "If you have the old app, the new one replaces it. There is nothing to remove first.", "Sign in with the same account, and your progress follows you."].map((x, i) => <li key={x} className="flex gap-3 border-b border-border py-3"><span className="w-5 shrink-0 font-serif text-lg font-bold leading-6 text-primary">{i + 1}</span><span>{x}</span></li>)}
          </ol>
          <h2 className="mt-8 font-serif text-2xl font-bold">On an iPhone or a computer</h2>
          <p className="mt-2 text-muted-foreground">Open this site in Safari or Chrome, then choose Add to Home Screen or Install from the share or browser menu. It opens like an app.</p>
        </section>
      </div>
    </main>
  );
}
