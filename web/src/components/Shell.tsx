import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { API_VERSION } from "../../../shared/apiVersion";
import { cefrForBand } from "../../../shared/bands";
import type { FinderItem } from "../lib/finder";
import { band } from "../lib/format";
import { useIndicator } from "../lib/motion";
import { useProfiles } from "../lib/profiles";
import { Link, useRouter } from "../lib/router";
import { useTheme } from "../lib/theme";
import { useApi } from "../lib/useApi";
import { Finder } from "./Finder";
import { IconBook, IconChart, IconCheck, IconChevronDown, IconChevronRight, IconChevrons, IconGrid, IconLayers, IconLibrary, IconMenu, IconMoon, IconScan, IconSearch, IconSettings, IconSun, IconTimer, IconX, type IconComponent } from "./icons";
import { IconBtn, Logo, Modal } from "./studio";
import { Notice } from "./ui";

const MENU: Array<[label: string, path: string, icon: IconComponent, also?: string]> = [
  ["Today", "", IconGrid],
  ["Practice", "/practice", IconLayers],
  ["Focus", "/focus", IconScan],
  ["Reading", "/library", IconBook],
  ["Vocabulary", "/vocab", IconLibrary],
  ["Simulation", "/simulate", IconTimer, "/sim/"],
  ["Progress", "/progress", IconChart],
];
/** Pages without a tab of their own, still found by the search. */
const EXTRA_PAGES = [
  ["Settings", "/settings"],
  ["Shadowing", "/shadowing"],
  ["Today's session", "/session"],
  ["Vocabulary: daily session", "/vocab/session"],
  ["Vocabulary: triage", "/vocab/triage"],
  ["Vocabulary: statistics", "/vocab/stats"],
] as const;

const isActive = (path: string, home: string, to: string, also?: string) => (to === "" ? path === home : path.startsWith(home + to) || (!!also && path.startsWith(home + also)));

/** Navigation, search and profile switch around every page except the full-screen exercises. */
export function Shell({ user, children }: { user: string; children: ReactNode }) {
  const { path } = useRouter();
  const home = `/u/${user}`;
  const [menu, setMenu] = useState(false);
  const [popup, setPopup] = useState<"search" | "profile" | null>(null);
  const closePopup = useCallback(() => setPopup(null), []);
  const pages = useMemo<FinderItem[]>(
    () => [...MENU.map(([label, to]) => [label, to] as const), ...EXTRA_PAGES].map(([label, to]) => ({ id: label, label, detail: "Page", to: home + to, group: "page" })),
    [home],
  );

  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== "k") return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setMenu(false);
      setPopup("search");
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  return (
    <div className={`shell ${menu ? "expanded" : ""}`}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <Masthead user={user} path={path} home={home} menu={menu} setMenu={setMenu} open={setPopup} />
      <main id="main" tabIndex={-1} inert={menu}>
        <ServerVersionNotice />
        {path === home ? (
          <div className="home homein" key={path}>
            {children}
          </div>
        ) : (
          <div className="frame interior">
            <div className="pageenter" key={path}>
              {children}
            </div>
          </div>
        )}
      </main>
      {popup === "search" && <Finder user={user} pages={pages} close={closePopup} />}
      {popup === "profile" && <ProfileSwitch user={user} close={closePopup} />}
    </div>
  );
}

function Masthead({ user, path, home, menu, setMenu, open }: { user: string; path: string; home: string; menu: boolean; setMenu: (v: boolean) => void; open: (p: "search" | "profile") => void }) {
  const [theme, setTheme] = useTheme(user);
  const nav = useIndicator<HTMLElement>(path);
  const opener = useRef<HTMLButtonElement>(null);
  const target = useProfiles().profiles?.find((p) => p.id === user)?.target_band;
  const settings = path.startsWith(`${home}/settings`) ? ("page" as const) : undefined;

  // The drawer: Escape closes it, the focus moves in and back out, the page behind does not scroll.
  useEffect(() => {
    if (!menu) return;
    const wide = window.matchMedia("(min-width: 1001px)");
    const close = () => setMenu(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const overflow = document.body.style.overflow;
    const button = opener.current;
    document.body.style.overflow = "hidden";
    nav.current?.querySelector<HTMLElement>("button")?.focus();
    wide.addEventListener("change", close);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      wide.removeEventListener("change", close);
      window.removeEventListener("keydown", onKey);
      button?.focus({ preventScroll: true });
    };
  }, [menu, setMenu, nav]);

  const pick = (p: "search" | "profile") => {
    setMenu(false);
    open(p);
  };
  return (
    <header className={`masthead ${path === home ? "over" : ""}`}>
      <div className="barwidth">
        <button type="button" ref={opener} title="Open menu" aria-label="Open menu" aria-expanded={menu} aria-controls="sections" className="iconbtn mob" onClick={() => setMenu(true)}>
          <IconMenu />
        </button>
        <Link to={home} aria-label="TOEFL iBT trainer, today">
          <Logo />
        </Link>
        {menu && <button type="button" className="veil" tabIndex={-1} aria-label="Dismiss navigation" onClick={() => setMenu(false)} />}
        <nav ref={nav} id="sections" className="slides" data-open={menu} aria-label="Sections">
          <div className="sidehead">
            <Logo />
            <IconBtn label="Close menu" onClick={() => setMenu(false)}>
              <IconX />
            </IconBtn>
          </div>
          {MENU.map(([label, to, Icon, also]) => (
            <Link key={label} to={home + to} className="navlink" aria-current={isActive(path, home, to, also) ? "page" : undefined} onClick={() => setMenu(false)}>
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          ))}
          <Link to={`${home}/settings`} className="navlink navsettings" aria-current={settings} onClick={() => setMenu(false)}>
            <IconSettings size={18} />
            <span>Settings</span>
          </Link>
          <button type="button" className="profile" title="Switch profile" onClick={() => pick("profile")}>
            <span className="avatar" aria-hidden>
              {user[0]}
            </span>
            <span>
              <b>{user}</b>
              <small>{target != null ? `Target ${band(target)} · ${cefrForBand(target)}` : "Profile"}</small>
            </span>
            <IconChevrons size={16} />
          </button>
        </nav>
        <div className="utilities" inert={menu}>
          <IconBtn label="Search (Ctrl+K)" onClick={() => pick("search")}>
            <IconSearch />
          </IconBtn>
          <IconBtn label={theme === "dark" ? "Light mode" : "Dark mode"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <IconSun /> : <IconMoon />}
          </IconBtn>
          <Link to={`${home}/settings`} className="iconbtn seticon" title="Settings" aria-label="Settings" aria-current={settings}>
            <IconSettings />
          </Link>
          <button type="button" className="identity" aria-label={`Switch profile (${user})`} title={`Switch profile · ${user}`} onClick={() => pick("profile")}>
            <span className="avatar" aria-hidden>
              {user[0]}
            </span>
            <IconChevronDown size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}

export function ProfileSwitch({ user, close }: { user: string; close: () => void }) {
  const { profiles, error } = useProfiles();
  const { navigate } = useRouter();
  return (
    <Modal title="Switch profile" close={close}>
      {!profiles && <p>{error ? "The profiles could not be loaded." : "Loading…"}</p>}
      {profiles?.map((p) => (
        <button
          key={p.id}
          type="button"
          className="row"
          aria-current={p.id === user ? "true" : undefined}
          onClick={() => {
            close();
            navigate(`/u/${p.id}`);
          }}
        >
          <span className="avatar" aria-hidden>
            {p.display_name[0]}
          </span>
          <span className="grow">
            {p.display_name}
            <small>
              Target {band(p.target_band)} · {cefrForBand(p.target_band)}
            </small>
          </span>
          {p.id === user ? <IconCheck /> : <IconChevronRight />}
        </button>
      ))}
    </Modal>
  );
}

/**
 * The page and the API come from the same `npm start`, but an older server process left running on the
 * same port keeps answering with its old API. Say so instead of letting new pages break.
 */
function ServerVersionNotice() {
  const { data } = useApi<{ api_version?: number }>("/api/health");
  if (!data || data.api_version === API_VERSION) return null;
  return (
    <div className="frame py-5">
      <Notice tone="warn">
        The server answering this page is older than the page itself (API {data.api_version ?? 1}, page expects {API_VERSION}): an old process is probably still running on the same port. Stop
        it (close its terminal, or end the Node.js process), then run <code>npm start</code> again. Some cards may stay empty until then.
      </Notice>
    </div>
  );
}
