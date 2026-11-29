import React, { useEffect, useState } from "react";
import ShelfLink from "./components/ShelfLink.jsx";
import VerifyMark from "./components/VerifyMark.jsx";
// Opened from Customer Agent LAB (UC6 routes here): strip + header Back only, nothing preselected.
import ReturnLink from "./return-link/ReturnLink.jsx";
import Connect from "./pages/Connect.jsx";
import Decisions from "./pages/Decisions.jsx";
import Diagram from "./pages/Diagram.jsx";
import Rules from "./pages/Rules.jsx";
import Try from "./pages/Try.jsx";
import ModeModal from "./mode-modal/ModeModal.jsx";
import { get, post } from "./lib/api.js";
import TopMenu, { applyFontSize } from "./top-menu/TopMenu.jsx";
import TalkTrackDialog from "./talk-track/TalkTrackDialog.jsx";
import talkMd from "../../docs/talk-track.md?raw";
import stories from "../../content/stories.json";

import fs from "node:fs";
const LAB_VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version || null; } catch { return null; } })();

const PAGES = [["rules", "Rules"], ["try", "Try"], ["decisions", "Decisions"], ["connect", "Connect"], ["diagram", "How it fits"]];
// Presenter mode shows the talk-track line for the page. The lines are the stories in content/stories.json, the same data docs/talk-track.md is generated from.
const PRESENTER_STORY = { rules: "S01", try: "S02", decisions: "S03", connect: "S03", diagram: "S04" };
const LIVE_FALLBACK = "Live mode is not available: Mock Authorize is itself the mock server. It has no live backend and never calls PingOne. Use mock.";
// The real-or-mock modal (shared mode-modal): it waits for /api/info (mode={null} until then, and if the call fails). Mock is the only mode this lab has; the Real line is here so the modal never falls back to a tenant claim.
const MODE_LINES = {
  mock: "Mock Authorize answers from rules on this machine. It is not PingOne, and nothing here reaches a real tenant. Its answer shapes are UNVERIFIED against PingOne.",
  real: "Mock Authorize has no real backend. It never calls PingOne, and its answer shapes are UNVERIFIED against PingOne.",
};
const store = {
  read(k) { try { return localStorage.getItem(k); } catch { return null; } },
  write(k, v) { try { localStorage.setItem(k, v); } catch { /* storage may be blocked */ } },
};

export default function App() {
  const [page, setPage] = useState(() => (PAGES.some(([id]) => id === window.location.hash.slice(1)) ? window.location.hash.slice(1) : "rules"));
  const [talkOpen, setTalkOpen] = useState(false);
  const talkSteps = (() => {
    const steps = []; let n = 0;
    for (const line of talkMd.split("\n")) {
      const m = line.match(/^\d+\.\s+(?:"(.+?)"|\*\*(.+?)\.\*\*\s*(.*))$/);
      if (m) { n += 1; steps.push({ id: `s${n}`, title: (m[1] || m[2]).slice(0, 60), say: m[1] || m[3] }); }
    }
    return steps.length ? steps : [{ id: "s1", title: "Talk track", say: talkMd.slice(0, 600) }];
  })();
  const [theme, setTheme] = useState(() => store.read("mockaz-theme") || "system");
  const [fontStep, setFontStep] = useState(() => (["S", "M", "L"].includes(store.read("mockaz-font")) ? store.read("mockaz-font") : "M"));
  const [epoch, setEpoch] = useState(0); // bumped by Reset: remounts the pages, so the diagram boxes and form fields start over
  const [resetNote, setResetNote] = useState("");
  const [info, setInfo] = useState(null);
  const [liveNote, setLiveNote] = useState("");
  const [presenter, setPresenter] = useState(false);
  useEffect(() => { get("/api/info").then((r) => r.ok && setInfo(r.data)); }, []);
  const reset = async () => {
    const r = await post("/api/reset");
    setEpoch((n) => n + 1);
    setResetNote(r.ok ? "Reset: rules back to defaults, decisions cleared, issued tokens ended. Worker credentials kept." : "Reset failed: could not reach the server.");
  };
  // Mock is the only mode this lab has. Real asks the server, which refuses with 409 and the honest reason (rule 19).
  const mode = info?.mode || "mock";
  const pickMode = (m) => {
    if (m === "mock") return setLiveNote("");
    post("/api/mode", { source: "real" }).then((r) => {
      if (r.ok && r.data?.mode) setInfo(r.data);
      else setLiveNote(r.data?.message || LIVE_FALLBACK);
    }).catch(() => setLiveNote(LIVE_FALLBACK));
  };

  useEffect(() => {
    if (theme === "system") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", theme);
    store.write("mockaz-theme", theme);
  }, [theme]);
  useEffect(() => { applyFontSize(fontStep); store.write("mockaz-font", fontStep); }, [fontStep]);
  useEffect(() => { window.location.hash = page; }, [page]);
  // Back, Forward or a typed fragment switches the page too (review finding: it did not).
  useEffect(() => {
    const onHash = () => { const h = window.location.hash.slice(1); if (PAGES.some(([id]) => id === h)) setPage(h); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => { document.title = `${PAGES.find(([id]) => id === page)?.[1] || "Rules"} · Mock Authorize LAB`; }, [page]);
  // P toggles presenter mode and Esc leaves it. A key typed into a field, or pressed with Ctrl, Cmd or Alt, is not ours.
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key === "p" || e.key === "P") setPresenter((v) => !v);
      else if (e.key === "Escape") setPresenter(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const say = stories.find((s) => s.id === PRESENTER_STORY[page]);
  return (
    <div className="app" data-presenter={presenter ? "on" : "off"}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <header className="shell-bar">
        <span className="shell-brand">
          <span className="shell-logo" aria-hidden="true">MA</span>
          <h1>Mock Authorize LAB</h1>
          <span className={`shell-badge${mode === "mock" ? "" : " shell-badge--real"}`} data-testid="mode-badge">{mode === "mock" ? "Mock" : "Real"}</span>
        </span>
        <nav className="shell-nav" aria-label="Pages">
          {PAGES.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? "page" : undefined} onClick={(e) => { e.preventDefault(); setPage(id); }}>{label}</a>
          ))}
        </nav>
        <TopMenu
          postman={{ repo: "curtismu7/mock-authorize-LAB", slug: "mock-authorize-lab" }}
          mode={{ value: mode, onChange: pickMode, realAvailable: info ? info.realAvailable : null, realHint: info?.realReason || LIVE_FALLBACK }}
          theme={{ value: theme === "system" ? "auto" : theme, onChange: (v) => setTheme(v === "auto" ? "system" : v) }}
          fontSize={{ value: fontStep, onChange: setFontStep }}
          present={{ active: presenter, onToggle: () => setPresenter((v) => !v), label: "Presenter (P)" }}
          talkTrack={{ active: talkOpen, onToggle: () => setTalkOpen((v) => !v) }}
          help={{ href: "https://github.com/curtismu7/mock-authorize-LAB#readme" }}
          version={LAB_VERSION}
          onReset={reset}
        >
          <ReturnLink app="mock-authorize" variant="header" />
          <ShelfLink />
          <VerifyMark id="mock-authorize" />
        </TopMenu>
      </header>
      <main className="page" id="main" tabIndex={-1}>
        <ReturnLink app="mock-authorize" />
        <div role="status" data-testid="live-note" className="live-note">{liveNote && <p className="alert">{liveNote}</p>}</div>
        <p className="sr-only" role="status">{resetNote}</p>
        {/* Reset bumps the key: the page remounts, so the diagram boxes and form fields start over. */}
        <React.Fragment key={epoch}>
          {presenter && say && <aside className="presenter-say" aria-label="Talk track"><p><strong>{say.title}.</strong> {say.say}</p></aside>}
          {page === "rules" && <Rules />}
          {page === "try" && <Try />}
          {page === "decisions" && <Decisions />}
          {page === "connect" && <Connect />}
          {page === "diagram" && <Diagram theme={theme} />}
        </React.Fragment>
      <TalkTrackDialog isOpen={talkOpen} onClose={() => setTalkOpen(false)} talk={talkSteps} />

      </main>
      <ModeModal mode={info ? mode : null} lines={MODE_LINES} storageKey="mockaz-mode" />
    </div>
  );
}
