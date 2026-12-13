import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What ShipWatch does with the website address you submit and the reports saved in your browser.",
};

const sections = [
  {
    title: "No account needed",
    body: "You can use ShipWatch without signing up. We do not ask for your name, email address or payment details to run a check.",
  },
  {
    title: "What is sent when you start a check",
    body: "The website address you enter and the builder you choose are sent to the ShipWatch scan service so it can read the public pages of that site and prepare your report.",
  },
  {
    title: "Where reports are stored",
    body: "Completed reports, and the findings you mark as fixed, are saved in your browser's local storage on this device. Up to 20 reports are kept; older ones are removed automatically. They are not available on other devices or browsers.",
  },
  {
    title: "Deleting your reports",
    body: "Delete a single report or all reports from the home page at any time. Clearing your browser's site data also removes them. Downloaded Markdown or PDF copies stay on your device until you delete them.",
  },
  {
    title: "Only check sites you are allowed to",
    body: "Please only check websites you own or have permission to assess. ShipWatch reads public pages only and does not sign in, submit forms or change anything.",
  },
];

export default function PrivacyPage() {
  return (
    <main>
      <PageIntro eyebrow="Privacy" title="Your reports stay in your browser">
        <p>A short, plain summary of what happens to your information when you use ShipWatch.</p>
      </PageIntro>
      <section className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {sections.map((section) => (
            <div key={section.title} className="p-6">
              <h2 className="font-semibold text-ink">{section.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{section.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
