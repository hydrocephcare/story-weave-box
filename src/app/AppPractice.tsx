import { BookMarked, Brain, CalendarCheck, FlaskConical, Images, GraduationCap, ListChecks, PenLine, Pill, RotateCcw, Stethoscope, Swords, Target, Timer, Trophy } from "lucide-react";
import AppList from "./AppList";
import { useMyYear } from "@/hooks/useMyYear";

/** The Practice tab: every way to test yourself, in one list. */
export default function AppPractice() {
  const { year } = useMyYear();
  const y = year ? `?year=${encodeURIComponent(`Year ${year}`)}` : "";
  return (
    <div className="pb-10">
      <AppList title="Every day" rows={[
        { to: "/daily", label: "Today's five questions", detail: year ? `For Year ${year}` : "A short daily test", icon: CalendarCheck },
        { to: "/flashcards/today", label: "Cards due today", detail: "The ones you are about to forget", icon: Brain },
      ]} />
      <AppList title="Questions" rows={[
        { to: `/mcqs${y}`, label: "MCQ banks", detail: "The explanation opens under each answer", icon: ListChecks },
        { to: "/flashcards", label: "Flashcards", icon: GraduationCap },
        { to: "/exams", label: "Timed exams", detail: "A full paper against the clock", icon: Timer },
        { to: "/exam-revision", label: "Revise by CAT", icon: Target },
        { to: "/pharmacology/quiz", label: "Drug quiz", icon: Pill },
        { to: "/smart-practice", label: "Weak topics", detail: "Questions from what you get wrong", icon: FlaskConical },
        { to: "/mistakes", label: "My mistakes", icon: RotateCcw },
      ]} />
      <AppList title="Clinical" rows={[
        { to: "/clinical", label: "Clinical cases", detail: "Patients to work through", icon: Stethoscope },
        { to: "/clinical/osce-2019", label: "OSCE stations", detail: "With mark schemes", icon: PenLine },
        { to: "/clinical/osce-stations", label: "Image stations", detail: "X-rays, ECGs and spot tests", icon: Images },
        { to: "/must-knows", label: "Must-knows", icon: BookMarked },
      ]} />
      <AppList title="With others" rows={[
        { to: "/friend-zone", label: "Friend Zone", detail: "Race friends on real questions", icon: Swords },
        { to: "/contests", label: "Contests", icon: Trophy },
      ]} />
    </div>
  );
}
