import { useEffect, useLayoutEffect } from "react";
import { RouterProvider, useRouter, match, Link } from "./lib/router";
import { UserSelect } from "./pages/UserSelect";
import { Today } from "./pages/Today";
import { Session } from "./pages/Session";
import { Practice, PracticeTask } from "./pages/Practice";
import { Drill } from "./pages/Drill";
import { ReviewPage } from "./pages/ReviewPage";
import { Focus } from "./pages/Focus";
import { SimulationLauncher, SimulationRunner, SimulationResults } from "./pages/Simulation";
import { Progress } from "./pages/Progress";
import { Settings } from "./pages/Settings";
import { Shadowing } from "./pages/Shadowing";
import { VocabBank, VocabEntryPage, VocabSession, VocabStats, VocabTriage } from "./pages/Vocabulary";
import { Library, LibraryReader } from "./pages/Library";
import { applyTheme, readTheme } from "./lib/theme";
import { applyStill, readStill, useMagnify } from "./lib/motion";
import { ProfilesProvider } from "./lib/profiles";
import { Shell } from "./components/Shell";
import { ToastProvider } from "./components/studio";

const USERS = ["Virgile", "Mathias"];

function Routes() {
  const { path, navigate } = useRouter();
  const userMatch = path.match(/^\/u\/([^/]+)/);
  const user = userMatch ? decodeURIComponent(userMatch[1]!) : null;
  const known = !!user && USERS.includes(user);
  // Each profile has its own theme and motion setting: apply them when the profile changes, before paint.
  useLayoutEffect(() => {
    applyTheme(readTheme(known ? user : null));
    applyStill(readStill(known ? user : null));
  }, [user, known]);
  useEffect(() => {
    if (known) {
      try {
        localStorage.setItem("toefl.lastUser", user);
      } catch {
        /* storage unavailable */
      }
    } else if (user) navigate("/", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, known]);
  if (!user) return <UserSelect />;
  if (!known) return null;

  // Full screen: no Shell, no navigation.
  let m: Record<string, string> | null;
  if (match("/u/:user/session", path)) return <Session key={user} user={user} />;
  if ((m = match("/u/:user/drill/:ex", path))) return <Drill key={m.ex} user={user} exerciseId={m.ex!} />;
  if ((m = match("/u/:user/sim/:sim", path))) return <SimulationRunner key={m.sim} user={user} simId={m.sim!} />;

  // The page is keyed by profile, so nothing of one profile stays on screen for the other.
  return (
    <Shell user={user}>
      <Page key={user} user={user} path={path} />
    </Shell>
  );
}

function Page({ user, path }: { user: string; path: string }) {
  let m: Record<string, string> | null;
  if (match("/u/:user", path)) return <Today user={user} />;
  if (match("/u/:user/practice", path)) return <Practice user={user} />;
  if ((m = match("/u/:user/practice/:task", path))) return <PracticeTask key={m.task} user={user} task={m.task!} />;
  if ((m = match("/u/:user/review/:attempt", path))) return <ReviewPage key={m.attempt} user={user} attemptId={m.attempt!} />;
  if (match("/u/:user/focus", path)) return <Focus user={user} />;
  if (match("/u/:user/vocab", path)) return <VocabBank user={user} />;
  if (match("/u/:user/vocab/triage", path)) return <VocabTriage user={user} />;
  if (match("/u/:user/vocab/session", path)) return <VocabSession user={user} />;
  if (match("/u/:user/vocab/stats", path)) return <VocabStats user={user} />;
  if ((m = match("/u/:user/vocab/entry/:entry", path))) return <VocabEntryPage key={m.entry} user={user} entryId={m.entry!} />;
  if (match("/u/:user/shadowing", path)) return <Shadowing user={user} />;
  if (match("/u/:user/library", path)) return <Library user={user} />;
  if ((m = match("/u/:user/library/:text", path))) return <LibraryReader key={m.text} user={user} textId={m.text!} />;
  if (match("/u/:user/simulate", path)) return <SimulationLauncher user={user} />;
  if ((m = match("/u/:user/sim/:sim/results", path))) return <SimulationResults key={m.sim} user={user} simId={m.sim!} />;
  if (match("/u/:user/progress", path)) return <Progress user={user} />;
  if (match("/u/:user/settings", path)) return <Settings user={user} />;
  return (
    <p className="text-sm text-dim">
      Page not found.{" "}
      <Link to={`/u/${user}`} className="font-semibold text-text underline underline-offset-4">
        Today
      </Link>
    </p>
  );
}

export function App() {
  useMagnify();
  return (
    <RouterProvider>
      <ProfilesProvider>
        <ToastProvider>
          <Routes />
        </ToastProvider>
      </ProfilesProvider>
    </RouterProvider>
  );
}
