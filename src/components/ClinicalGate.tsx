import { Link, Outlet } from "react-router-dom";
import PageBand from "@/components/PageBand";
import { useMyYear } from "@/hooks/useMyYear";
import { useAuth } from "@/hooks/useAuth";

/** Clinical rotations (the simulator, ward rounds, OSCE stations) start in Year 4. A student in Year 1 to 3 is shown what is for their year instead. Students without a chosen year, and admins who preview it, see everything. */
export default function ClinicalGate() {
  const { year, ready } = useMyYear();
  const { isAdmin } = useAuth();
  // an admin can look at the clinical area on purpose (?preview=1); it is remembered for the rest of the visit
  const preview = isAdmin && (() => { try { if (new URLSearchParams(window.location.search).get("preview") === "1") sessionStorage.setItem("ompath_clin_preview", "1"); return sessionStorage.getItem("ompath_clin_preview") === "1"; } catch { return false; } })();
  if (!ready) return <div className="min-h-[40dvh]" />;
  if (year && year < 4 && !preview) {
    return (
      <div>
        <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Clinical cases" }]} title="Clinical rotations start in Year 4" lead={`Ward cases, OSCE stations and the simulator open then. You are in Year ${year}, so here is what is ready for you.`} />
        <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
          <ul className="grid gap-x-10 border-t border-border sm:grid-cols-2">
            {[[`/year/${year}`, `Year ${year} units and notes`, "Everything for your year"], ["/mcqs", `Year ${year} MCQs`, "The explanation opens under each answer"], ["/daily", "Daily dose", "Five questions a day from your year"], ["/friend-zone", "Friend Zone", "Race a friend on your year's topics"]].map(([to, name, text]) => <li key={to} className="border-b border-border"><Link to={to} className="group block py-3.5"><span className="block font-bold group-hover:text-primary group-hover:underline">{name}</span><span className="block text-sm text-muted-foreground">{text}</span></Link></li>)}
          </ul>
          <p className="mt-5 text-sm text-muted-foreground">Wrong year? Change it in <Link to="/account" className="font-bold text-primary hover:underline">your account</Link>.{isAdmin && <> Admin: <Link to="/clinical?preview=1" className="font-bold text-primary hover:underline">preview the clinical area</Link>.</>}</p>
        </div>
      </div>
    );
  }
  return <Outlet />;
}
