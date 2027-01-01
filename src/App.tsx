import { Suspense, lazy, useEffect, useState } from "react";
import { useVisitCounter } from "@/lib/analytics";
import { inApp } from "@/lib/phoneApp";
import RailLayout from "@/components/RailLayout";
import SearchGate from "@/components/SearchGate";
import UpdateNotifier from "@/components/UpdateNotifier";
import ReminderWatcher from "@/components/ReminderWatcher";
import AiFailureWatcher from "@/components/AiFailureWatcher";
import AIGate from "@/components/ai/AIGate";
import AIPill from "@/components/ai/AIPill";
import AnnouncementBar from "@/components/AnnouncementBar";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const Stories = lazy(() => import("./pages/Stories"));
const StoryRead = lazy(() => import("./pages/StoryRead"));
const ShareYourStory = lazy(() => import("./pages/ShareYourStory"));
const WrapPage = lazy(() => import("./pages/WrapPage"));
const News = lazy(() => import("./pages/News"));
const Questions = lazy(() => import("./pages/Questions"));
const CoursesHome = lazy(() => import("./pages/CoursesHome"));
const CoursePapers = lazy(() => import("./pages/CoursePapers"));
const NextHome = lazy(() => import("./pages/next/NextHome"));
const OpportunityPage = lazy(() => import("./pages/next/OpportunityPage"));
const HealthDays = lazy(() => import("./pages/next/HealthDays"));
const HealthGroups = lazy(() => import("./pages/next/HealthGroups"));
const AddOpportunity = lazy(() => import("./pages/next/AddOpportunity"));
const AdminDoctors = lazy(() => import("./pages/AdminDoctors"));
const AdminOpportunities = lazy(() => import("./pages/AdminOpportunities"));
const HealthHub = lazy(() => import("./pages/health/HealthHub"));
const Symptoms = lazy(() => import("./pages/health/Symptoms"));
const SymptomPage = lazy(() => import("./pages/health/Symptoms").then((m) => ({ default: m.SymptomPage })));
const Conditions = lazy(() => import("./pages/health/Conditions"));
const ConditionPage = lazy(() => import("./pages/health/Conditions").then((m) => ({ default: m.ConditionPage })));
const FirstAid = lazy(() => import("./pages/health/FirstAid"));
const Medicines = lazy(() => import("./pages/health/Medicines"));
const HealthCalculators = lazy(() => import("./pages/health/HealthCalculators"));
const Wellbeing = lazy(() => import("./pages/health/Wellbeing"));
const GetHelp = lazy(() => import("./pages/health/GetHelp"));
const Outbreaks = lazy(() => import("./pages/health/Outbreaks"));
const AskDoctor = lazy(() => import("./pages/health/AskDoctor"));
const ReadPrescription = lazy(() => import("./pages/health/ReadPrescription"));
const LabResults = lazy(() => import("./pages/health/LabResults"));
const Vaccines = lazy(() => import("./pages/health/Vaccines"));
const VisitPlan = lazy(() => import("./pages/health/VisitPlan"));
const HowWeWrite = lazy(() => import("./pages/health/HowWeWrite"));
const MedicinePage = lazy(() => import("./pages/health/Medicines").then((m) => ({ default: m.MedicinePage })));
const NewsRead = lazy(() => import("./pages/NewsRead"));
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/hooks/useAuth";
import ImageLightbox from "@/components/ImageLightbox";
import AccountSync from "@/components/AccountSync";
import SelectionAsk from "@/components/SelectionAsk";
import TrackWatcher from "@/components/TrackWatcher";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import ScrollToTop from "@/components/ScrollToTop";
import ReturnToNote from "@/components/ReturnToNote";
import { ScrollProgressBar, BackToTopButton } from "@/components/ScrollFX";
import ContentProtection from "@/components/ContentProtection";
import PurchaseResume from "@/components/PurchaseResume";
import { Loader2 } from "lucide-react";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";
import LearnerProfileGate from "@/components/LearnerProfileGate";
import PlanRoute from "@/components/PlanRoute";
import { HealthFooter, HealthHeader } from "@/components/health/HealthFrame";
import { CoursesFooter, CoursesHeader } from "@/components/CoursesFrame";
import { NextFooter, NextHeader } from "@/components/next/NextFrame";
import SiteLinks from "@/components/SiteLinks";
import { hereSite, openSite } from "@/lib/here";
import { siteOf } from "@/lib/hosts.js";
import AccessibilityTools from "@/components/AccessibilityTools";
import PageQualityMonitor from "@/components/PageQualityMonitor";
import { AdminRoute, SignedInRoute, StudentRoute } from "@/components/AccessRoute";
import AdminShell from "@/components/admin/AdminShell";
import MaintenanceGate from "@/components/MaintenanceGate";

const ContestStrip = lazy(() => import("@/components/ContestStrip"));
const TopicPeekHost = lazy(() => import("@/components/TopicPeek"));

/** Parts that are not needed to read the page. They are fetched once it has been drawn. */
function Later({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setNow(true), 1500); return () => window.clearTimeout(t); }, []);
  return now ? <Suspense fallback={null}>{children}</Suspense> : null;
}

/** A short exam link, /exams/<slug>, opens the exam. */
const ExamLinkRedirect = () => { const { id } = useParams(); return <Navigate to={`/exams/${id}/start`} replace />; };
const Index = lazy(() => import("./pages/Index"));
const Brand = lazy(() => import("./pages/Brand"));
const NewNotes = lazy(() => import("./pages/NewNotes"));
const RecentlyAdded = lazy(() => import("./pages/RecentlyAdded"));
const FlashcardsToday = lazy(() => import("./pages/FlashcardsToday"));
const AdminCopilot = lazy(() => import("@/components/AdminCopilot"));

/** The admin assistant (about 90 KB with its tools) is only fetched once someone opens an admin page, never for ordinary readers. */
function AdminCopilotGate() {
  const { pathname } = useLocation();
  const [started, setStarted] = useState(false);
  useEffect(() => { if (pathname.startsWith("/admin")) setStarted(true); }, [pathname]);
  return started ? <Suspense fallback={null}><AdminCopilot /></Suspense> : null;
}
const ResearchHub = lazy(() => import("./pages/ResearchHub"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const FlashcardStudy = lazy(() => import("./pages/FlashcardStudy"));
const GeneratedFlashcardStudy = lazy(() => import("./pages/GeneratedFlashcardStudy"));
const Exams = lazy(() => import("./pages/Exams"));
const ExamStart = lazy(() => import("./pages/ExamStart"));
const McqSet = lazy(() => import("./pages/McqSet"));
const McqHub = lazy(() => import("./pages/McqHub"));
const AdminEditor = lazy(() => import("./pages/AdminEditor"));
const EssayStudy = lazy(() => import("./pages/EssayStudy"));
const Login = lazy(() => import("./pages/Login"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Account = lazy(() => import("./pages/Account"));
const Admin = lazy(() => import("./pages/Admin"));
const SourceLibrary = lazy(() => import("./pages/SourceLibrary"));
const YearHub = lazy(() => import("./pages/YearHub"));
const Library = lazy(() => import("./pages/Library"));
const LegacyLibraryRedirect = lazy(() => import("./pages/LegacyLibraryRedirect"));
const CourseOutlines = lazy(() => import("./pages/CourseOutlines"));
const AdminOutlineSync = lazy(() => import("./pages/AdminOutlineSync"));
const Review = lazy(() => import("./pages/Review"));
const AdminMonetise = lazy(() => import("./pages/AdminMonetise"));
const AdminAnalytics = lazy(() => import("./pages/AdminAnalytics"));
const AdminIntelligence = lazy(() => import("./pages/AdminIntelligence"));
const AdminTools = lazy(() => import("./pages/AdminTools"));
const AdminContentHealth = lazy(() => import("./pages/AdminContentHealth"));
const AdminPolish = lazy(() => import("./pages/AdminPolish"));
const Imed = lazy(() => import("./pages/Imed"));
const MyWeek = lazy(() => import("./pages/MyWeek"));
const AdminDuplicates = lazy(() => import("./pages/AdminDuplicates"));
const AdminThinTopics = lazy(() => import("./pages/AdminThinTopics"));
const AdminContentChecks = lazy(() => import("./pages/AdminContentChecks"));
const AdminAccess = lazy(() => import("./pages/AdminAccess"));
const OsceStations = lazy(() => import("./pages/OsceStations"));
const OsceBank2019 = lazy(() => import("./pages/OsceBank2019"));
const AdminPaywall = lazy(() => import("./pages/AdminPaywall"));
const AdminBilling = lazy(() => import("./pages/AdminBilling"));
const AdminOneKitty = lazy(() => import("./pages/AdminOneKitty"));
const AdminComments = lazy(() => import("./pages/AdminComments"));
const AdminDrafts = lazy(() => import("./pages/AdminDrafts"));
const AdminPaperFixes = lazy(() => import("./pages/AdminPaperFixes"));
const AdminActivity = lazy(() => import("./pages/AdminActivity"));
const YearTimetable = lazy(() => import("./pages/YearTimetable"));
const UnitPage = lazy(() => import("./pages/UnitPage"));
const MyPerformance = lazy(() => import("./pages/MyPerformance"));
const MyMistakes = lazy(() => import("./pages/MyMistakes"));
const SmartPractice = lazy(() => import("./pages/SmartPractice"));
const Challenge = lazy(() => import("./pages/Challenge"));
const FriendZone = lazy(() => import("./pages/FriendZone"));
const GamesLanding = lazy(() => import("./pages/GamesLanding"));
const ZoneRoom = lazy(() => import("./pages/ZoneRoom"));
const RevisionPlanner = lazy(() => import("./pages/RevisionPlanner"));
const RevisionPack = lazy(() => import("./pages/RevisionPack"));
const SmartRevision = lazy(() => import("./pages/SmartRevision"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const StudyMap = lazy(() => import("./pages/StudyMap"));
const ClinicalHub = lazy(() => import("./pages/ClinicalHub"));
const ClinicalCase = lazy(() => import("./pages/ClinicalCase"));
const ClinicalPractice = lazy(() => import("./pages/ClinicalPractice"));
const ClinicalLab = lazy(() => import("./pages/ClinicalLab"));
const Pharmacology = lazy(() => import("./pages/Pharmacology"));
const PharmQuiz = lazy(() => import("./pages/PharmQuiz"));
import { SECTIONS } from "@/lib/sections";
const DentalHome = lazy(() => import("./pages/dental/DentalHome"));
const DentalPapers = lazy(() => import("./pages/dental/DentalPapers"));
const DentalPaperPage = lazy(() => import("./pages/dental/DentalPaperPage"));
const DentalCategory = lazy(() => import("./pages/dental/DentalHub").then((m) => ({ default: m.DentalCategory })));
const DentalUnit = lazy(() => import("./pages/dental/DentalHub").then((m) => ({ default: m.DentalUnit })));
const MustKnows = lazy(() => import("./pages/MustKnows"));
const DailyDose = lazy(() => import("./pages/DailyDose"));
const WeekReview = lazy(() => import("./pages/WeekReview"));
import DailyReminder from "./components/DailyReminder";
import ClinicalGate from "./components/ClinicalGate";
const Books = lazy(() => import("./pages/Books"));
const StaticNote = lazy(() => import("./pages/StaticNote"));
const StaticNotesIndex = lazy(() => import("./pages/StaticNotesIndex"));
const PastPapers = lazy(() => import("./pages/PastPapers"));
const PapersLibrary = lazy(() => import("./pages/PapersLibrary"));
const FullPaperPage = lazy(() => import("./components/admin/FullPaperAdmin"));
const GlobalSearch = lazy(() => import("./pages/GlobalSearch"));
const StudySystemAdmin = lazy(() => import("./pages/StudySystemAdmin"));
const AdminRevisionMappings = lazy(() => import("./pages/AdminRevisionMappings"));
const AdminRevisionResourceMappings = lazy(() => import("./pages/AdminRevisionResourceMappings"));
const CategoryManager = lazy(() => import("./pages/CategoryManager"));
const Partners = lazy(() => import("./pages/Partners"));
const AboutUs = lazy(() => import("./pages/InfoPages").then((m) => ({ default: m.AboutUs })));
const Contact = lazy(() => import("./pages/InfoPages").then((m) => ({ default: m.Contact })));
const Privacy = lazy(() => import("./pages/InfoPages").then((m) => ({ default: m.Privacy })));
const TopicPage = lazy(() => import("./pages/TopicPage"));
const TopicsIndex = lazy(() => import("./pages/TopicsIndex"));
const SavedPages = lazy(() => import("./pages/SavedPages"));
const Contests = lazy(() => import("./pages/Contests"));
const ContestBriefing = lazy(() => import("./pages/ContestBriefing"));
const ContestRegistration = lazy(() => import("./pages/ContestRegistration"));
const ContestLobby = lazy(() => import("./pages/ContestLobby"));
const ContestRound = lazy(() => import("./pages/ContestRound"));
const ContestAdmin = lazy(() => import("./pages/ContestAdmin"));
const ContestSetup = lazy(() => import("./pages/ContestSetup"));
const ContestQuick = lazy(() => import("./pages/ContestQuick"));
const AdminAutopilot = lazy(() => import("./pages/AdminAutopilot"));
const ContestQuestionAdmin = lazy(() => import("./pages/ContestQuestionAdmin"));
const ContestOperations = lazy(() => import("./pages/ContestOperations"));
const ContestLeaderboard = lazy(() => import("./pages/ContestLeaderboard"));
const ContestRehearsal = lazy(() => import("./pages/ContestRehearsal"));
const ContestProgress = lazy(() => import("./pages/ContestProgress"));
const ContestCertificate = lazy(() => import("./pages/ContestCertificate"));
const ContestAppealsAdmin = lazy(() => import("./pages/ContestAppealsAdmin"));
const AppDownload = lazy(() => import("./pages/AppDownload"));
const AnkiCardMaker = lazy(() => import("./pages/AnkiCardMaker"));
const AnkiForMedicalStudents = lazy(() => import("./pages/AnkiForMedicalStudents"));
const ExamRevisionHub = lazy(() => import("./pages/ExamRevisionHub"));
const Contribute = lazy(() => import("./pages/Contribute"));
const MyUploads = lazy(() => import("./pages/MyUploads"));
const LearningIntelligence = lazy(() => import("./pages/LearningIntelligence"));
const LearningIntelligenceAbout = lazy(() => import("./pages/LearningIntelligenceAbout"));
const ContributedPaper = lazy(() => import("./pages/ContributedPaper"));
const AnkiCardMakerBlog = lazy(() => import("./pages/AnkiCardMakerBlog"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Avoid refetching large Supabase payloads every time a component remounts.
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

/** Takes away the first-open cover (index.html) once the first page has loaded and drawn. */
const BootDone = () => {
  useEffect(() => { document.getElementById("boot")?.remove(); }, []);
  return null;
};

/** A paper that was still going up when the site was closed carries on from any page, once the page itself is ready. */
const UploadsCarryOn = () => {
  useEffect(() => {
    let open = false;
    try { open = localStorage.getItem("ompath_uploads_open") === "1"; } catch { /* private window */ }
    if (!open) return;
    const t = window.setTimeout(() => { void import("@/lib/upload-queue").then((q) => q.initQueue()).catch(() => undefined); }, 4000);
    return () => window.clearTimeout(t);
  }, []);
  return null;
};

const RouteLoader = () => {
  const [takingTooLong, setTakingTooLong] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setTakingTooLong(true), 12000);
    return () => window.clearTimeout(timer);
  }, []);

  const recover = async () => {
    try {
      // Remove stale app caches and unregister the old worker before requesting a clean page.
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch (error) {
      console.warn("[ompath] cache recovery was incomplete", error);
    } finally {
      window.location.reload();
    }
  };

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-5 text-center">
      {!takingTooLong ? (
        <>
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </>
      ) : (
        <div role="status" className="max-w-sm">
          <h2 className="font-serif text-lg font-semibold text-foreground">This page is taking longer than expected</h2>
          <p className="mt-2 text-sm text-muted-foreground">Please reload it. Your work is safe.</p>
          <button
            type="button"
            onClick={recover}
            className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground"
          >
            <Loader2 className="h-4 w-4" /> Reload
          </button>
        </div>
      )}
    </div>
  );
};

const AnimatedRoutes = () => {
  const location = useLocation();
  useVisitCounter();
  return (
    <RouteErrorBoundary key={location.pathname}>
      <main className="relative isolate min-h-[100svh]">
        <Suspense fallback={<RouteLoader />}>
          <Routes location={location}>
            <Route path="/" element={inApp ? <AppHome /> : hereSite === "health" ? <HealthHub /> : hereSite === "courses" ? <CoursesHome /> : hereSite === "pulse" ? <NextHome /> : <Index />} />
            <Route path="/courses" element={<CoursesHome />} />
            <Route path="/course/:course" element={<CoursePapers />} />
            {/* the Android app's own tabs; on the web they lead to the matching pages */}
            <Route path="/practice" element={inApp ? <AppPractice /> : <Navigate to="/mcqs" replace />} />
            <Route path="/me" element={inApp ? <AppMe /> : <Navigate to="/account" replace />} />
            <Route path="/timetable-2026" element={<Navigate to="/timetable" replace />} />
            <Route path="/library/:year/*" element={<RailLayout><Library /></RailLayout>} />
            <Route path="/year-1-library" element={<LegacyLibraryRedirect slug="year-1" />} />
            <Route path="/year-2-library" element={<LegacyLibraryRedirect slug="year-2" />} />
            <Route path="/year-3-library" element={<LegacyLibraryRedirect slug="year-3" />} />
            <Route path="/year-4-library" element={<LegacyLibraryRedirect slug="year-4" />} />
            <Route path="/course-outlines" element={<PlanRoute to="/topics"><RailLayout><CourseOutlines /></RailLayout></PlanRoute>} />
            <Route path="/timetable/:year" element={<StudentRoute what="The timetable"><RailLayout><YearTimetable /></RailLayout></StudentRoute>} />
            <Route path="/timetable" element={<Navigate to="/timetable/year-1" replace />} />
            <Route path="/course-outlines/:dept" element={<PlanRoute to="/topics"><RailLayout><CourseOutlines /></RailLayout></PlanRoute>} />
            <Route path="/year/:yearNumber" element={<PlanRoute to="/blog"><RailLayout><YearHub /></RailLayout></PlanRoute>} />
            <Route path="/year/:yearNumber/unit/:unitSlug" element={<PlanRoute to="/blog"><UnitPage /></PlanRoute>} />
            <Route path="/my-revision" element={<Navigate to="/dashboard" replace />} />
            <Route path="/performance" element={<SignedInRoute><MyPerformance /></SignedInRoute>} />
            <Route path="/mistakes" element={<SignedInRoute><MyMistakes /></SignedInRoute>} />
            <Route path="/smart-practice" element={<SignedInRoute><SmartPractice /></SignedInRoute>} />
            <Route path="/challenge" element={<Navigate to="/friend-zone" replace />} />
            <Route path="/games" element={<GamesLanding />} />
            <Route path="/friend-zone" element={<SignedInRoute><FriendZone /></SignedInRoute>} />
            <Route path="/zone/:code" element={<SignedInRoute><ZoneRoom /></SignedInRoute>} />
            <Route path="/challenge/:id" element={<SignedInRoute><Challenge /></SignedInRoute>} />
            <Route path="/revision-pack" element={<RevisionPack />} />
            <Route path="/revision-planner" element={<SignedInRoute><RevisionPlanner /></SignedInRoute>} />
            <Route path="/supplementary-revision" element={<Navigate to="/revision-planner" replace />} />
            <Route path="/revision-index" element={<Navigate to="/revision-planner" replace />} />
            <Route path="/imed" element={<RailLayout><Imed /></RailLayout>} />
            <Route path="/year-4/semester-one-exam-hub" element={<Navigate to="/exam-revision" replace />} />
            <Route path="/my-week" element={<SignedInRoute><MyWeek /></SignedInRoute>} />
            <Route path="/revise" element={<SignedInRoute><SmartRevision /></SignedInRoute>} />
            <Route path="/dashboard" element={<SignedInRoute><Dashboard /></SignedInRoute>} />
            <Route path="/study-map" element={<SignedInRoute><StudyMap /></SignedInRoute>} />
            <Route element={<SignedInRoute><ClinicalGate /></SignedInRoute>}>
            <Route path="/clinical" element={<ClinicalHub />} />
            <Route path="/clinical/case/:id" element={<ClinicalCase />} />
            <Route path="/clinical/consultant" element={<ClinicalPractice />} />
            <Route path="/clinical/reason" element={<ClinicalPractice />} />
            <Route path="/clinical/cards" element={<ClinicalPractice />} />
            <Route path="/clinical/stations" element={<ClinicalLab />} />
            <Route path="/clinical/stations/:id" element={<ClinicalLab />} />
            <Route path="/clinical/why" element={<ClinicalLab />} />
            <Route path="/clinical/why/:id" element={<ClinicalLab />} />
            <Route path="/clinical/traps" element={<ClinicalLab />} />
            <Route path="/clinical/drugs" element={<ClinicalLab />} />
            <Route path="/clinical/drugs/:id" element={<ClinicalLab />} />
            <Route path="/clinical/findings" element={<ClinicalLab />} />
            <Route path="/clinical/quiz" element={<ClinicalLab />} />
            <Route path="/clinical/tools" element={<ClinicalLab />} />
            <Route path="/clinical/osce-2019" element={<OsceBank2019 />} />
            <Route path="/clinical/osce-stations" element={<OsceStations />} />
            <Route path="/clinical/osce" element={<ClinicalLab />} />
            <Route path="/clinical/counsel" element={<ClinicalLab />} />
            <Route path="/clinical/counsel/:id" element={<ClinicalLab />} />
            <Route path="/clinical/mistakes" element={<ClinicalLab />} />
            </Route>
            {SECTIONS.flatMap((sec) => [
              <Route key={`${sec.slug}-home`} path={`/${sec.slug}`} element={<DentalHome />} />,
              <Route key={`${sec.slug}-papers`} path={`/${sec.slug}/papers`} element={<DentalPapers />} />,
              <Route key={`${sec.slug}-paper`} path={`/${sec.slug}/papers/:slug`} element={<DentalPaperPage />} />,
              <Route key={`${sec.slug}-cat`} path={`/${sec.slug}/category/:cat`} element={<DentalCategory />} />,
              <Route key={`${sec.slug}-unit`} path={`/${sec.slug}/units/:unit`} element={<DentalUnit />} />,
            ])}
            <Route path="/pharmacology/quiz" element={<SignedInRoute><PharmQuiz /></SignedInRoute>} />
            <Route path="/pharmacology" element={<Pharmacology />} />
            <Route path="/pharmacology/drug/:id" element={<Pharmacology />} />
            <Route path="/must-knows" element={<SignedInRoute><MustKnows /></SignedInRoute>} />
            <Route path="/must-knows/:unit" element={<SignedInRoute><MustKnows /></SignedInRoute>} />
            <Route path="/daily" element={<SignedInRoute><DailyDose /></SignedInRoute>} />
            <Route path="/daily/week" element={<SignedInRoute><WeekReview /></SignedInRoute>} />
            <Route path="/papers/archive" element={<SignedInRoute><PastPapers /></SignedInRoute>} />
            <Route path="/papers/:slug" element={<FullPaperPage />} />
            <Route path="/full-papers/:slug" element={<FullPaperPage />} />
            <Route path="/papers" element={<PapersLibrary />} />
            <Route path="/brand" element={<Brand />} />
            <Route path="/new-notes" element={<RailLayout><NewNotes /></RailLayout>} />
            <Route path="/recent" element={<RailLayout><RecentlyAdded /></RailLayout>} />
            <Route path="/ai" element={<SignedInRoute><AIPage /></SignedInRoute>} />
            <Route path="/notes" element={<StaticNotesIndex />} />
            <Route path="/notes/:slug" element={<StaticNote />} />
            <Route path="/books" element={<StudentRoute what="Books"><Books /></StudentRoute>} />
            <Route path="/books/:shelf" element={<StudentRoute what="Books"><Books /></StudentRoute>} />
            <Route path="/books/:shelf/:subject" element={<StudentRoute what="Books"><Books /></StudentRoute>} />
            <Route path="/study-map/:system" element={<SignedInRoute><StudyMap /></SignedInRoute>} />
            <Route path="/search" element={<SignedInRoute><RailLayout><GlobalSearch /></RailLayout></SignedInRoute>} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/flashcards" element={<SignedInRoute><RailLayout><Flashcards /></RailLayout></SignedInRoute>} />
            <Route path="/flashcards/today" element={<SignedInRoute><FlashcardsToday /></SignedInRoute>} />
            <Route path="/generated-flashcards/:id" element={<SignedInRoute><GeneratedFlashcardStudy /></SignedInRoute>} />
            <Route path="/flashcards/:id" element={<SignedInRoute><FlashcardStudy /></SignedInRoute>} />
            <Route path="/mcqs" element={<RailLayout><McqHub /></RailLayout>} />
            <Route path="/mcqs/:id/question/:questionNumber" element={<SignedInRoute><McqSet /></SignedInRoute>} />
            <Route path="/mcqs/:id" element={<SignedInRoute><McqSet /></SignedInRoute>} />
            <Route path="/exams" element={<SignedInRoute><RailLayout><Exams /></RailLayout></SignedInRoute>} />
            <Route path="/exam-challenge" element={<Navigate to="/friend-zone" replace />} />
            <Route path="/exams/:id" element={<SignedInRoute><ExamLinkRedirect /></SignedInRoute>} />
            <Route path="/exams/:id/start" element={<SignedInRoute><ExamStart /></SignedInRoute>} />
            <Route path="/contests" element={<RailLayout><Contests /></RailLayout>} />
            <Route path="/contests/:slug" element={<ContestBriefing />} />
            <Route path="/contests/:slug/briefing" element={<ContestBriefing />} />
            <Route path="/contests/:slug/register" element={<SignedInRoute><ContestRegistration /></SignedInRoute>} />
            <Route path="/contests/:slug/lobby" element={<SignedInRoute><ContestLobby /></SignedInRoute>} />
            <Route path="/contests/:slug/round/:roundId" element={<SignedInRoute><ContestRound /></SignedInRoute>} />
            <Route path="/contests/:slug/leaderboard" element={<ContestLeaderboard />} />
            <Route path="/contests/:slug/progress" element={<SignedInRoute><ContestProgress /></SignedInRoute>} />
            <Route path="/contests/:slug/certificate/:attemptId" element={<SignedInRoute><ContestCertificate /></SignedInRoute>} />
            <Route path="/review" element={<SignedInRoute><Review /></SignedInRoute>} />
            <Route path="/admin/monetise" element={<AdminPage><AdminMonetise /></AdminPage>} />
            <Route path="/admin/analytics" element={<AdminPage><AdminAnalytics /></AdminPage>} />
            <Route path="/admin/intelligence" element={<AdminPage><AdminIntelligence /></AdminPage>} />
            <Route path="/admin/tools" element={<AdminPage><AdminTools /></AdminPage>} />
            <Route path="/admin/doctors" element={<AdminPage><AdminDoctors /></AdminPage>} />
            <Route path="/admin/opportunities" element={<AdminPage><AdminOpportunities /></AdminPage>} />
            <Route path="/admin/content-health" element={<AdminPage><AdminContentHealth /></AdminPage>} />
            <Route path="/admin/duplicates" element={<AdminPage><AdminDuplicates /></AdminPage>} />
            <Route path="/admin/thin-topics" element={<AdminPage><AdminThinTopics /></AdminPage>} />
            <Route path="/admin/content-checks" element={<AdminPage><AdminContentChecks /></AdminPage>} />
            <Route path="/admin/paywall" element={<AdminPage><AdminPaywall /></AdminPage>} />
            <Route path="/admin/billing" element={<AdminPage><AdminBilling /></AdminPage>} />
            <Route path="/admin/onekitty" element={<AdminPage><AdminOneKitty /></AdminPage>} />
            <Route path="/admin/access" element={<AdminPage><AdminAccess /></AdminPage>} />
            <Route path="/admin/comments" element={<AdminPage><AdminComments /></AdminPage>} />
            <Route path="/admin/drafts" element={<AdminPage><AdminDrafts /></AdminPage>} />
            <Route path="/admin/paper-fixes" element={<AdminPage><AdminPaperFixes /></AdminPage>} />
            <Route path="/admin/activity" element={<AdminPage><AdminActivity /></AdminPage>} />
            <Route path="/admin/polish" element={<AdminPage><AdminPolish /></AdminPage>} />
            <Route path="/admin/outline-sync" element={<AdminPage><AdminOutlineSync /></AdminPage>} />
            <Route path="/admin/editor" element={<AdminPage><AdminEditor /></AdminPage>} />
            <Route path="/admin/categories" element={<AdminPage><CategoryManager /></AdminPage>} />
            <Route path="/admin/study-system" element={<AdminPage><StudySystemAdmin /></AdminPage>} />
            <Route path="/admin/revision-mappings" element={<AdminPage><AdminRevisionMappings /></AdminPage>} />
            <Route path="/admin/revision-resource-mappings" element={<AdminPage><AdminRevisionResourceMappings /></AdminPage>} />
            <Route path="/admin/autopilot" element={<AdminPage><AdminAutopilot /></AdminPage>} />
            <Route path="/admin/contests" element={<AdminPage><ContestAdmin /></AdminPage>} />
            <Route path="/admin/contests/new" element={<AdminPage><ContestQuick /></AdminPage>} />
            <Route path="/admin/contests/setup" element={<AdminPage><ContestSetup /></AdminPage>} />
            <Route path="/admin/contests/questions" element={<AdminPage><ContestQuestionAdmin /></AdminPage>} />
            <Route path="/admin/contests/operations" element={<AdminPage><ContestOperations /></AdminPage>} />
            <Route path="/admin/contests/rehearsal" element={<AdminPage><ContestRehearsal /></AdminPage>} />
            <Route path="/admin/contests/appeals" element={<AdminPage><ContestAppealsAdmin /></AdminPage>} />
            <Route path="/wrap" element={<WrapPage />} />
            <Route path="/wrap/:year" element={<WrapPage />} />
            <Route path="/news" element={<News />} />
            <Route path="/news/:slug" element={<NewsRead />} />
            <Route path="/questions" element={<Questions />} />
            <Route path="/pulse" element={<NextHome />} />
            <Route path="/opportunities" element={<Navigate to="/pulse" replace />} />
            <Route path="/opportunities/:slug" element={<OpportunityPage />} />
            <Route path="/health-days" element={<HealthDays />} />
            <Route path="/health-groups" element={<HealthGroups />} />
            <Route path="/add-opportunity" element={<AddOpportunity />} />
            <Route path="/health" element={<HealthHub />} />
            <Route path="/symptom-checker" element={<Symptoms />} />
            <Route path="/symptoms" element={<Symptoms />} />
            <Route path="/symptoms/:slug" element={<SymptomPage />} />
            <Route path="/conditions" element={<Conditions />} />
            <Route path="/conditions/:slug" element={<ConditionPage />} />
            <Route path="/first-aid" element={<FirstAid />} />
            <Route path="/medicines" element={<Medicines />} />
            <Route path="/health-calculators" element={<HealthCalculators />} />
            <Route path="/wellbeing" element={<Wellbeing />} />
            <Route path="/get-help" element={<GetHelp />} />
            <Route path="/vaccines" element={<Vaccines />} />
            <Route path="/outbreaks" element={<Outbreaks />} />
            <Route path="/ask-a-doctor" element={<AskDoctor />} />
            <Route path="/read-prescription" element={<ReadPrescription />} />
            <Route path="/lab-results" element={<LabResults />} />
            <Route path="/visit-plan" element={<VisitPlan />} />
            <Route path="/how-we-write" element={<HowWeWrite />} />
            <Route path="/medicines/:slug" element={<MedicinePage />} />
            <Route path="/questions/:slug" element={<NewsRead questions />} />
            <Route path="/maswali" element={<Questions swahili />} />
            <Route path="/maswali/:slug" element={<NewsRead questions swahili />} />
            <Route path="/stories" element={<Stories />} />
            <Route path="/stories/:id" element={<StoryRead />} />
            <Route path="/share-your-story" element={<ShareYourStory />} />
            <Route path="/finalists" element={<ShareYourStory audience="finalist" />} />
            <Route path="/share-your-story/:who" element={<ShareYourStory />} />
            <Route path="/submit-story" element={<Navigate to="/stories?write=1" replace />} />
            <Route path="/essays" element={<Navigate to="/mcqs" replace />} />
            <Route path="/essays/:slug" element={<EssayStudy />} />
            <Route path="/login" element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/account" element={<SignedInRoute><Account /></SignedInRoute>} />
            <Route path="/admin/payments" element={<AdminRoute><Navigate to="/admin#payments" replace /></AdminRoute>} />
            <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
            <Route path="/admin/unedited-uploads" element={<AdminRoute><Navigate to="/source-library" replace /></AdminRoute>} />
            <Route path="/unedited-uploads" element={<AdminRoute><Navigate to="/source-library" replace /></AdminRoute>} />
            <Route path="/source-library" element={<AdminRoute><SourceLibrary /></AdminRoute>} />
            <Route path="/source-library/:slug" element={<AdminRoute><SourceLibrary /></AdminRoute>} />
            <Route path="/research/*" element={<ResearchHub />} />
            <Route path="/about" element={<Navigate to="/about-us" replace />} />
            <Route path="/partners" element={<Partners />} />
            <Route path="/about-us" element={<AboutUs />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/topics" element={<TopicsIndex />} />
            <Route path="/saved" element={<SignedInRoute><SavedPages /></SignedInRoute>} />
            <Route path="/topic/:slug" element={<TopicPage />} />
            <Route path="/download-app" element={<AppDownload />} />
            <Route path="/exam-revision" element={<RailLayout><ExamRevisionHub /></RailLayout>} />
            <Route path="/contribute" element={<Contribute />} />
            <Route path="/my-uploads" element={<MyUploads />} />
            <Route path="/learning" element={<LearningIntelligence />} />
            <Route path="/learning-intelligence" element={<LearningIntelligenceAbout />} />
            <Route path="/contributed/:slug" element={<ContributedPaper />} />
            <Route path="/anki-for-medical-students" element={<AnkiForMedicalStudents />} />
            <Route path="/anki-card-maker" element={<AnkiCardMaker />} />
            <Route path="/anki-card-maker/blog" element={<AnkiCardMakerBlog />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <UploadsCarryOn />
          <BootDone />
        </Suspense>
      </main>
    </RouteErrorBoundary>
  );
};

const AppFrame = lazy(() => import("@/app/AppFrame"));
const AppHome = lazy(() => import("@/app/AppHome"));
const AppPractice = lazy(() => import("@/app/AppPractice"));
const AppMe = lazy(() => import("@/app/AppMe"));

const AIPage = lazy(() => import("@/pages/OmpathAIPage"));

const AdminPage = ({ children }: { children: React.ReactNode }) => <AdminRoute><AdminShell>{children}</AdminShell></AdminRoute>;

/** Which site the page on screen belongs to. On our own addresses the address decides; on a preview the page does. */
const useSite = () => { const { pathname } = useLocation(); return inApp ? "study" : pathname === "/" && hereSite ? hereSite : siteOf(pathname); };
/** Study tools that only belong beside study pages. Health and the other courses stay free of them. */
const StudyOnly = ({ children }: { children: React.ReactNode }) => (useSite() === "study" ? <>{children}</> : null);
const Header = () => { const site = useSite(); return site === "health" ? <HealthHeader /> : site === "courses" ? <CoursesHeader /> : site === "pulse" ? <NextHeader /> : <Navbar />; };
const Footer = () => { const site = useSite(); return site === "health" ? <HealthFooter /> : site === "courses" ? <CoursesFooter /> : site === "pulse" ? <NextFooter /> : <SiteFooter />; };

const App = () => {
  return (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <MaintenanceGate>
            <ScrollToTop />
            <ReturnToNote />
            <SiteLinks />
            {!inApp && <StudyOnly><ScrollProgressBar /></StudyOnly>}
            {!inApp && <BackToTopButton />}
            <ContentProtection />
            {!openSite && <PurchaseResume />}
            <StudyOnly><LearnerProfileGate /></StudyOnly>
            <AccessibilityTools />
            <Later><TopicPeekHost /></Later>
            <PageQualityMonitor />
            <StudyOnly><AnnouncementBar /></StudyOnly>
            <StudyOnly><Later><ContestStrip /></Later></StudyOnly>
            <SearchGate />
            <UpdateNotifier />
            <ReminderWatcher />
            <ImageLightbox />
            <AccountSync />
            <StudyOnly><SelectionAsk /></StudyOnly>
            <TrackWatcher />
            <AiFailureWatcher />
            <AIGate />
            <StudyOnly><AIPill /></StudyOnly>
            {inApp ? <Suspense fallback={<div className="h-14 bg-[hsl(174,62%,22%)]" />}><AppFrame /></Suspense> : <Header />}
            {!inApp && <StudyOnly><DailyReminder /></StudyOnly>}
            <AnimatedRoutes />
            <AdminCopilotGate />
            {!inApp && <Footer />}
            </MaintenanceGate>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
  );
};

export default App;
