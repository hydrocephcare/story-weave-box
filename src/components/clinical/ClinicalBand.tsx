import type { ReactNode } from "react";
import PageBand from "@/components/PageBand";

const PAGES = [["/clinical", "Cases"], ["/clinical/consultant", "Consultant"], ["/clinical/reason", "Reasoning"], ["/clinical/cards", "Recall cards"], ["/clinical/stations", "ECG and imaging"], ["/clinical/osce", "OSCE practice"], ["/clinical/osce-stations", "Photo stations"], ["/clinical/osce-2019", "OSCE 2019"], ["/clinical/mistakes", "My mistakes"]].map(([to, label]) => ({ to, label }));

/** The header of every page in the clinical area, with one menu between them. */
export default function ClinicalBand({ title, lead, here, aside }: { title: string; lead?: ReactNode; here: string; aside?: ReactNode }) {
  return <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Clinical cases", to: "/clinical" }, { label: title }]} title={title} lead={lead} links={PAGES} here={here} aside={aside} />;
}
