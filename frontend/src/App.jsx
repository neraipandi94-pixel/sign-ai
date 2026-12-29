import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, AudioLines, BookOpen, Check, ChevronDown,
  CircleHelp, Command, Download, ExternalLink, FileText, Fingerprint,
  Flame, Hand, History, Home, Info, Keyboard, LayoutDashboard, Menu, Mic, Moon,
  Play, Plus, ScanLine, Search, Settings, ShieldCheck, Sparkles, Sun,
  Trophy, Volume2, X, Zap,
} from "lucide-react";
import { api } from "./services/api";
import { computeStreak, ConfidenceRing, ConfusionMatrix, EmptyState, formatDate, formatNumber, LetterFrequencyChart, PageHeader, RecentItem, StatCard } from "./components/Shared";
import LandingPage from "./pages/LandingPage";
import { getPageTitle } from "./pages/pageMeta";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const FRONTEND_PREVIEW = import.meta.env.VITE_FRONTEND_PREVIEW === "true";
const NAV_ITEMS = [
  { id: "landing", label: "Welcome", icon: Home },
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "recognition", label: "Live recognition", icon: ScanLine },
  { id: "learning", label: "Learning center", icon: BookOpen },
  { id: "history", label: "Translation history", icon: History },
  { id: "about", label: "About project", icon: Info },
];
const initialSettings = {
  theme: localStorage.getItem("signbridge-theme") || "light",
  confidence: Number(localStorage.getItem("signbridge-confidence") || 75),
  speechRate: Number(localStorage.getItem("signbridge-speech-rate") || 1),
};

function App() {
  const [page, setPage] = useState("landing");
  const [mobileNav, setMobileNav] = useState(false);
  const [settings, setSettings] = useState(initialSettings);
  const [stats, setStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [health, setHealth] = useState(null);
  const [toast, setToast] = useState("");
  const [authUser, setAuthUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(FRONTEND_PREVIEW);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [nextStats, entries, nextHealth] = await Promise.all([
        api.statistics(), api.history(), api.health(),
      ]);
      setStats(nextStats);
      setHistory(entries);
      setHealth(nextHealth);
    } catch (error) {
      if (error.status === 401) {
        setAuthUser(null);
        setStats(null);
        setHistory([]);
      } else {
        setHealth((current) => current || { status: "offline", model_ready: false, error: error.message });
      }
    }
  }, []);

  useEffect(() => {
    if (FRONTEND_PREVIEW) return undefined;
    let active = true;
    api.me()
      .then((user) => { if (active) setAuthUser(user); })
      .catch((error) => {
        if (active && error.status !== 401) setToast(error.message);
      })
      .finally(() => { if (active) setAuthChecked(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (authUser && !FRONTEND_PREVIEW) refresh(); }, [authUser, refresh]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    localStorage.setItem("signbridge-theme", settings.theme);
    localStorage.setItem("signbridge-confidence", String(settings.confidence));
    localStorage.setItem("signbridge-speech-rate", String(settings.speechRate));
  }, [settings]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName)) {
        setShowShortcuts((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const open = useCallback((nextPage) => {
    if (FRONTEND_PREVIEW) {
      setToast("This frontend preview needs a separately hosted API for that feature.");
      return;
    }
    setPage(nextPage);
    setMobileNav(false);
  }, []);
  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
      setAuthUser(null);
      setStats(null);
      setHistory([]);
      setPage("landing");
    } catch (error) {
      setToast(error.message);
    }
  }, []);
  const common = { stats, history, health, settings, setSettings, open, refresh, notify: setToast, authUser, onLogout: handleLogout };
  const content = useMemo(() => {
    switch (page) {
      case "landing": return <LandingPage {...common} />;
      case "recognition": return <RecognitionPage {...common} />;
      case "learning": return <LearningPage {...common} />;
      case "history": return <HistoryPage {...common} />;
      case "about": return <AboutPage />;
      case "settings": return <SettingsPage {...common} />;
      default: return <DashboardPage {...common} />;
    }
  }, [page, stats, history, health, settings, authUser, open, refresh, handleLogout]);

  if (FRONTEND_PREVIEW) {
    return (
      <main className="frontend-preview">
        <div className="preview-banner" role="status">
          <ShieldCheck size={16} />
          <span>Frontend preview only. Login, camera recognition, dictation, and saved history need a separately hosted API.</span>
        </div>
        {content}
        {toast && <div role="status" className="toast"><Check size={17} />{toast}</div>}
      </main>
    );
  }

  if (!authChecked) return <div className="auth-loading" role="status">Checking your local session…</div>;
  if (!authUser) return <AuthPage onAuthenticated={setAuthUser} />;

  return (
    <div className="app-shell">
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Hand size={21} strokeWidth={2.2} /></div>
          <div><strong>signbridge<span>.</span></strong><small>AI STUDIO</small></div>
          <button className="icon-btn sidebar-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="workspace-picker">
          <div className="workspace-icon">{authUser.username[0].toUpperCase()}</div>
          <div className="workspace-name"><strong>{authUser.username}</strong><small>Local account</small></div>
          <ChevronDown size={16} className="muted-icon" />
        </div>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="primary-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => open(id)} className={`nav-item ${page === id ? "active" : ""}`}>
              <Icon size={18} /><span>{label}</span>
              {id === "recognition" && <span className="nav-live-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <strong>New to SignBridge?</strong>
            <p>Explore the learning center to get started with ASL fingerspelling.</p>
            <button onClick={() => open("learning")}>Explore guide <ArrowUpRight size={14} /></button>
          </div>
          <button onClick={() => open("settings")} className={`nav-item settings-link ${page === "settings" ? "active" : ""}`}>
            <Settings size={18} /><span>Settings</span>
          </button>
          <div className="profile-row">
            <div className="avatar">{authUser.username[0].toUpperCase()}</div>
            <div><strong>{authUser.username}</strong><small>Signed in locally</small></div>
            <button className="logout-button" onClick={handleLogout}>Log out</button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{getPageTitle(page)}</strong></div>
          <div className="topbar-actions">
            <div className="connection-state">
              <span className={`status-dot ${health?.status === "offline" ? "status-offline" : ""}`} />
              {health?.status === "offline" ? "API offline" : "API connected"}
            </div>
            <button className="icon-btn kbd-hint-btn" onClick={() => setShowShortcuts(true)} title="Keyboard shortcuts (?)">
              <Keyboard size={17} />
            </button>
            <button className="icon-btn theme-toggle" onClick={() => setSettings({ ...settings, theme: settings.theme === "light" ? "dark" : "light" })} aria-label="Toggle theme">
              {settings.theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <div className="avatar top-avatar">{authUser.username[0].toUpperCase()}</div>
          </div>
        </header>
        {content}
      </main>
      {toast && <div role="status" className="toast"><Check size={17} />{toast}</div>}
      {showShortcuts && <KeyboardShortcutsOverlay onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}

function DictationButton({ onTranscript, label = "Dictate" }) {
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const startPendingRef = useRef(false);
  const mountedRef = useRef(true);
  const [starting, setStarting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    if (startPendingRef.current || recorderRef.current) return;
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Audio recording is unavailable in this browser. You can type instead.");
      return;
    }
    startPendingRef.current = true;
    setStarting(true);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const supportedTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
      const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        recorder.onstop = null;
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (mountedRef.current) {
          setRecording(false);
          setError("Microphone recording failed. Check microphone access and try again.");
        }
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setRecording(false);
        const audio = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
        if (!audio.size) {
          setError("No audio was recorded. Try speaking for a little longer.");
          return;
        }
        setTranscribing(true);
        try {
          const result = await api.transcribe(audio);
          if (!mountedRef.current) return;
          if (!result.text?.trim()) setError("No speech was detected. Try again in a quieter place.");
          else onTranscript(result.text.trim());
        } catch (transcriptionError) {
          if (mountedRef.current) setError(transcriptionError.message);
        } finally {
          if (mountedRef.current) setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (recordingError) {
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      if (mountedRef.current) {
        setError(recordingError.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow access in browser settings and try again."
          : recordingError.message || "Unable to start microphone recording.");
      }
    } finally {
      startPendingRef.current = false;
      if (mountedRef.current) setStarting(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <span className="dictation-wrap">
      <button
        type="button"
        className={`btn btn-small btn-outline dictation-control ${recording ? "dictation-recording" : ""}`}
        onClick={recording ? () => recorderRef.current?.stop() : start}
        disabled={starting || transcribing}
        aria-pressed={recording}
        title={recording ? "Stop recording and transcribe locally" : `Dictate into ${label.toLowerCase()}`}
      >
        <Mic size={14} />{starting ? "Connecting…" : transcribing ? "Transcribing…" : recording ? "Stop recording" : label}
      </button>
      {error && <span className="dictation-error" role="alert">{error}</span>}
    </span>
  );
}

function KeyboardShortcutsOverlay({ onClose }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  const shortcuts = [
    { key: "?", desc: "Show / hide this overlay" },
    { key: "Space", desc: "Add a space in text builder" },
    { key: "⌫", desc: "Backspace last character" },
    { key: "S", desc: "Save current translation" },
    { key: "V", desc: "Speak current text aloud" },
    { key: "C", desc: "Clear text builder" },
    { key: "Esc", desc: "Dismiss this overlay" },
  ];
  return (
    <div className="kbd-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
      <div className="kbd-panel" onClick={(e) => e.stopPropagation()}>
        <div className="kbd-header">
          <Keyboard size={18} />
          <strong>Keyboard shortcuts</strong>
          <button className="icon-btn kbd-close" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="kbd-list">
          {shortcuts.map(({ key, desc }) => (
            <div className="kbd-row" key={key}>
              <kbd>{key}</kbd>
              <span>{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const registering = mode === "register";

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = registering
        ? await api.register(username, password)
        : await api.login(username, password);
      onAuthenticated(user);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand-mark auth-brand"><Hand size={22} /></div>
        <p className="eyebrow">SIGNBRIDGE AI · LOCAL WORKSPACE</p>
        <h1>{registering ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-intro">{registering ? "Create a local account to keep your translations private to you." : "Sign in to your private SignBridge workspace."}</p>
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="auth-username">Username</label>
          <div className="auth-input-row">
            <input id="auth-username" autoComplete="username" required minLength={3} maxLength={32} value={username} onChange={(event) => setUsername(event.target.value)} />
            <DictationButton label="Dictate" onTranscript={setUsername} />
          </div>
          <label htmlFor="auth-password">Password</label>
          <div className="auth-input-row">
            <input id="auth-password" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={registering ? 12 : undefined} maxLength={1024} value={password} onChange={(event) => setPassword(event.target.value)} />
            <DictationButton label="Speak password" onTranscript={setPassword} />
          </div>
          {registering && <p className="auth-hint">Use at least 12 characters. Passwords are stored as salted hashes; forgotten passwords cannot be recovered.</p>}
          <p className="auth-warning"><ShieldCheck size={15} /> Dictation records only while you press record and transcribes on this computer. Passwords are spoken aloud; use it only in a private place.</p>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="btn btn-primary auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : registering ? "Create account" : "Sign in"}</button>
        </form>
        <p className="auth-switch">
          {registering ? "Already have an account?" : "New to SignBridge?"}{" "}
          <button type="button" onClick={() => { setError(""); setMode(registering ? "login" : "register"); }}> {registering ? "Sign in" : "Create account"}</button>
        </p>
        <p className="auth-footnote">Speech model downloads once on first use. After setup, audio is transcribed locally and is not saved.</p>
      </section>
    </main>
  );
}

function DashboardPage({ stats, history, health, open }) {
  const recent = history.slice(0, 4);
  const streak = computeStreak(history);
  return (
    <div className="page-content">
      <PageHeader eyebrow={new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase()} title="Welcome back" description="Your communication workspace is ready when you are." action={<button className="btn btn-primary" onClick={() => open("recognition")}><ScanLine size={17} />Start recognizing</button>} />
      <section className="welcome-strip">
        <div className="welcome-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="glow-hand"><Hand size={39} /></div><span className="float-letter float-a">A</span><span className="float-letter float-b">S</span><span className="float-letter float-c">B</span></div>
        <div className="welcome-copy"><span className="welcome-kicker"><Sparkles size={14} /> YOUR AI WORKSPACE</span><h2>Every conversation<br />starts with a <em>gesture.</em></h2><p>Practice ASL fingerspelling, build phrases, and keep your translations in one thoughtful space.</p><button className="text-button" onClick={() => open("learning")}>Explore the learning center <ArrowUpRight size={15} /></button></div>
        <div className="welcome-side"><div className="side-label"><span className="pulse-dot" /> MODEL STATUS</div><strong>{health?.model_ready ? "Model ready" : "Setup required"}</strong><p>{health?.model_ready ? `${health.trained_classes?.length || 0} classes trained` : "Train with your own labeled samples to enable recognition."}</p><button onClick={() => open(health?.model_ready ? "recognition" : "learning")}>{health?.model_ready ? "Open camera" : "View setup guide"} <ArrowUpRight size={14} /></button></div>
      </section>

      <div className="section-heading"><div><h2>Your activity</h2><p>A snapshot of your saved translation history.</p></div><button className="text-button subtle-link" onClick={() => open("history")}>View history <ArrowUpRight size={15} /></button></div>
      <section className="stats-grid">
        <StatCard icon={Fingerprint} label="GESTURES RECOGNIZED" value={formatNumber(stats?.recognized_gestures)} note="Letters in saved translations" color="purple" />
        <StatCard icon={FileText} label="WORDS TRANSLATED" value={formatNumber(stats?.translated_words)} note="Words in saved translations" color="blue" />
        <StatCard icon={Activity} label="MODEL TEST ACCURACY" value={stats?.model_accuracy == null ? "—" : `${(stats.model_accuracy * 100).toFixed(1)}%`} note={stats?.model_accuracy == null ? "Available after training" : "Held-out test set"} color="cyan" />
        <StatCard icon={Flame} label="CURRENT STREAK" value={streak > 0 ? streak : "—"} note={streak > 0 ? `${streak === 1 ? "day" : "days"} with a saved translation` : "Save a translation to start"} color="purple" period="STREAK" />
      </section>
      <section className="dashboard-bottom">
        <div className="panel recent-panel"><div className="panel-heading"><div><h3>Recent translations</h3><p>Your latest saved phrases</p></div><button className="icon-btn" onClick={() => open("history")} aria-label="Open translation history"><ArrowUpRight size={17} /></button></div>
          {recent.length ? <div className="recent-list">{recent.map((item) => <RecentItem key={item.id} item={item} />)}</div> : <EmptyState icon={History} title="Nothing translated yet" body="Your saved words and sentences will appear here." />}
          {history.length > 1 && <LetterFrequencyChart history={history} />}
        </div>
        <div className="panel quick-panel"><div className="panel-heading"><div><h3>Quick actions</h3><p>Pick up where you left off</p></div></div>
          <button className="quick-action" onClick={() => open("recognition")}><span className="quick-icon purple-soft"><ScanLine size={18} /></span><span><strong>Open live recognition</strong><small>Use your camera to practice</small></span><ArrowUpRight size={16} /></button>
          <button className="quick-action" onClick={() => open("learning")}><span className="quick-icon cyan-soft"><BookOpen size={18} /></span><span><strong>Practice the alphabet</strong><small>Explore all 26 letters</small></span><ArrowUpRight size={16} /></button>
          <button className="quick-action" onClick={() => open("settings")}><span className="quick-icon blue-soft"><Settings size={18} /></span><span><strong>Personalize your setup</strong><small>Camera, confidence & speech</small></span><ArrowUpRight size={16} /></button>
        </div>
      </section>
      {stats?.model_ready && stats.confusion_matrix && <section className="panel evaluation-panel"><div className="panel-heading"><div><h3>Model evaluation</h3><p>Confusion matrix · held-out test set</p></div><span className="evaluation-accuracy">{(stats.model_accuracy * 100).toFixed(1)}% accuracy</span></div><ConfusionMatrix classes={stats.trained_classes} matrix={stats.confusion_matrix} /></section>}
      <MLTrainingPanel stats={stats} onRefresh={refresh} notify={notify} />
      <p className="disclaimer"><ShieldCheck size={15} /> SignBridge recognizes individual handshapes only. It does not translate complete sign languages.</p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ML Training Dashboard Panel (Phase 6)
// ─────────────────────────────────────────────────────────────────────────────
function MLTrainingPanel({ stats, onRefresh, notify }) {
  const [dataset, setDataset] = useState(null);
  const [training, setTraining] = useState(false);
  const [log, setLog] = useState([]);
  const [result, setResult] = useState(null);
  const logRef = useRef(null);

  const loadDataset = useCallback(async () => {
    try {
      const d = await api.dataset();
      setDataset(d);
    } catch { /* silently fail if not logged in */ }
  }, []);

  useEffect(() => { loadDataset(); }, [loadDataset]);

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  const startTraining = async () => {
    setTraining(true);
    setLog(["Starting training…"]);
    setResult(null);
    try {
      const response = await api.trainModel();
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || `Server error ${response.status}`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const msg = line.slice(6);
            setLog((prev) => [...prev, msg]);
            if (msg.startsWith("DONE ")) {
              const parts = Object.fromEntries(
                msg.slice(5).split(" ").map((p) => p.split("="))
              );
              setResult({
                accuracy: parseFloat(parts.accuracy || 0),
                f1: parseFloat(parts.f1 || 0),
              });
            }
          }
        }
      }
      await onRefresh();
      await loadDataset();
      notify("Model trained successfully!");
    } catch (err) {
      setLog((prev) => [...prev, `Error: ${err.message}`]);
      notify(err.message);
    } finally {
      setTraining(false);
    }
  };

  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter(l => l !== "J" && l !== "Z");

  const modelResults = stats?.all_model_results;

  return (
    <section className="ml-training-section">
      <div className="section-heading">
        <div><h2>ML Training Studio</h2><p>Train, evaluate and deploy your ASL recognition model.</p></div>
      </div>

      {/* Dataset overview */}
      <div className="ml-grid">
        <div className="panel ml-dataset-panel">
          <div className="panel-heading">
            <div><h3>Dataset</h3><p>Samples collected per letter</p></div>
            <button className="icon-btn" onClick={loadDataset} title="Refresh"><Activity size={16} /></button>
          </div>
          {dataset ? (
            <>
              <div className="ml-dataset-stats">
                <div className="ml-stat"><span className="ml-stat-val">{dataset.total ?? 0}</span><span className="ml-stat-lbl">Total samples</span></div>
                <div className="ml-stat"><span className="ml-stat-val">{dataset.sessions ?? 0}</span><span className="ml-stat-lbl">Sessions</span></div>
                <div className="ml-stat"><span className="ml-stat-val">{(dataset.classes || []).length}</span><span className="ml-stat-lbl">Letters</span></div>
              </div>
              <div className="ml-letter-grid">
                {LETTERS.map((letter) => {
                  const count = dataset.per_label?.[letter] ?? 0;
                  const level = count === 0 ? "none" : count < 5 ? "low" : count < 20 ? "mid" : "good";
                  return (
                    <div key={letter} className={`ml-letter-chip ml-chip-${level}`} title={`${letter}: ${count} samples`}>
                      <span>{letter}</span>
                      <small>{count}</small>
                    </div>
                  );
                })}
              </div>
              <div className={`ml-readiness ${dataset.ready ? "ml-ready" : "ml-not-ready"}`}>
                {dataset.ready ? <Check size={13} /> : <Info size={13} />}
                {dataset.reason}
              </div>
            </>
          ) : (
            <div className="ml-empty">No dataset info yet. Collect samples in Live Recognition.</div>
          )}
        </div>

        {/* Training controls */}
        <div className="panel ml-train-panel">
          <div className="panel-heading">
            <div><h3>Train Model</h3><p>Random Forest · SVM · MLP — best is saved</p></div>
            {result && <span className="evaluation-accuracy"><Trophy size={12} /> {(result.accuracy * 100).toFixed(1)}%</span>}
          </div>

          <div className="ml-model-badges">
            {["Random Forest", "SVM", "MLP"].map((name) => {
              const r = modelResults?.[name];
              const isBest = stats?.best_model_name === name;
              return (
                <div key={name} className={`ml-model-card ${isBest ? "ml-model-best" : ""}`}>
                  <div className="ml-model-name">{isBest && <Zap size={11} />}{name}</div>
                  {r ? (
                    <div className="ml-model-metrics">
                      <span>Acc <strong>{(r.accuracy * 100).toFixed(1)}%</strong></span>
                      <span>F1 <strong>{(r.f1_macro * 100).toFixed(1)}%</strong></span>
                      <span>{r.training_time_s}s</span>
                    </div>
                  ) : (
                    <div className="ml-model-metrics ml-model-untrained">Not trained yet</div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            className="btn btn-primary ml-train-btn"
            onClick={startTraining}
            disabled={training || !dataset?.ready}
          >
            {training ? <><span className="spinner" />Training…</> : <><Play size={16} />Train Model</>}
          </button>
          {!dataset?.ready && dataset && (
            <p className="ml-train-hint">{dataset.reason}</p>
          )}

          {/* Training log */}
          {log.length > 0 && (
            <div className="ml-log" ref={logRef}>
              {log.map((line, i) => (
                <div key={i} className={`ml-log-line ${line.startsWith("Error") ? "ml-log-error" : line.startsWith("DONE") ? "ml-log-done" : ""}`}>
                  {line}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Model comparison table */}
      {modelResults && (
        <div className="panel ml-compare-panel">
          <div className="panel-heading">
            <div><h3>Model comparison</h3><p>All three models evaluated on the same held-out test set</p></div>
            <span className="evaluation-accuracy">{stats?.best_model_name} selected</span>
          </div>
          <div className="ml-compare-table-wrap">
            <table className="ml-compare-table">
              <thead>
                <tr>
                  <th>Model</th><th>Accuracy</th><th>F1 Macro</th><th>Precision</th><th>Recall</th><th>Train time</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(modelResults).map(([name, r]) => (
                  <tr key={name} className={stats?.best_model_name === name ? "ml-best-row" : ""}>
                    <td>{stats?.best_model_name === name ? <><Zap size={12} className="ml-best-icon" />{name}</> : name}</td>
                    <td><strong>{(r.accuracy * 100).toFixed(1)}%</strong></td>
                    <td>{(r.f1_macro * 100).toFixed(1)}%</td>
                    <td>{(r.precision_macro * 100).toFixed(1)}%</td>
                    <td>{(r.recall_macro * 100).toFixed(1)}%</td>
                    <td>{r.training_time_s}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confusion matrix for best model */}
      {stats?.model_ready && stats?.confusion_matrix && (
        <div className="panel evaluation-panel">
          <div className="panel-heading">
            <div><h3>Confusion matrix</h3><p>{stats.best_model_name} · held-out test set</p></div>
            <span className="evaluation-accuracy">{(stats.model_accuracy * 100).toFixed(1)}% accuracy</span>
          </div>
          <ConfusionMatrix classes={stats.trained_classes} matrix={stats.confusion_matrix} />
        </div>
      )}
    </section>
  );
}

function RecognitionPage({ health, settings, refresh, notify }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const busyRef = useRef(false);
  const lastLetterRef = useRef("");
  const lastAcceptedRef = useRef(0);
  const candidateRef = useRef({ label: "", count: 0 });
  const [camera, setCamera] = useState("idle");
  const [cameraError, setCameraError] = useState("");
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(() => localStorage.getItem("signbridge-camera") || "");
  const [current, setCurrent] = useState(null);
  const [buffer, setBuffer] = useState("");
  const [isCollecting, setIsCollecting] = useState(false);
  const [sampleLabel, setSampleLabel] = useState("A");
  const [sampleCount, setSampleCount] = useState(0);
  const [predictionMessage, setPredictionMessage] = useState("");
  const [sessionId] = useState(() => crypto.randomUUID());
  const wpmTimerRef = useRef(null);
  const wpmStartRef = useRef(null);
  const [wpm, setWpm] = useState(0);

  const stopCamera = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    busyRef.current = false;
    setIsCollecting(false);
    setCamera("idle");
    setCurrent(null);
  }, []);

  const capture = useCallback(async () => {
    if (busyRef.current || !videoRef.current || videoRef.current.readyState < 2) return;
    busyRef.current = true;
    try {
      if (!isCollecting && !health?.model_ready) {
        setCurrent(null);
        setPredictionMessage(health?.status === "offline"
          ? "The API is offline. Reconnect it to collect samples or use recognition."
          : "Predictions are paused until a trained model is installed. You can still collect a labeled sample.");
        return;
      }
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const scale = Math.min(1, 960 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
      if (!frame) return;
      if (isCollecting) {
        await api.collectSample(frame, sampleLabel, sessionId);
        setSampleCount((count) => count + 1);
        setPredictionMessage(`Saved one ${sampleLabel} sample for this session.`);
        setIsCollecting(false);
      } else {
        const result = await api.predict(frame, settings.confidence / 100);
        setCurrent(result);
        setPredictionMessage(result.message || "");
        const now = Date.now();
        if (result.prediction && result.confidence >= settings.confidence / 100) {
          if (candidateRef.current.label === result.prediction) {
            candidateRef.current.count += 1;
          } else {
            candidateRef.current = { label: result.prediction, count: 1 };
          }
          if (candidateRef.current.count >= 2 && result.prediction !== lastLetterRef.current && now - lastAcceptedRef.current >= 1400) {
            lastLetterRef.current = result.prediction;
            lastAcceptedRef.current = now;
            setBuffer((value) => value + result.prediction);
          }
        } else {
          lastLetterRef.current = "";
          candidateRef.current = { label: "", count: 0 };
        }
      }
    } catch (error) {
      if (isCollecting) setIsCollecting(false);
      setCurrent(null);
      setPredictionMessage(error.message);
    } finally {
      busyRef.current = false;
    }
  }, [health?.model_ready, isCollecting, sampleLabel, sessionId, settings.confidence]);

  const startCamera = async () => {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is not available in this browser context. Use localhost or HTTPS and try again.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { deviceId: selectedDevice ? { exact: selectedDevice } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setCamera("starting");
      const tracks = await navigator.mediaDevices.enumerateDevices();
      setDevices(tracks.filter((device) => device.kind === "videoinput"));
      setSelectedDevice(stream.getVideoTracks()[0]?.getSettings().deviceId || selectedDevice);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamera("live");
    } catch (error) {
      setCamera("idle");
      setCameraError(error.name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser settings and try again." : error.name === "NotFoundError" ? "No camera was found. Connect a webcam and try again." : error.message);
    }
  };

  useEffect(() => {
    if (camera !== "live") return undefined;
    timerRef.current = window.setInterval(capture, 900);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [camera, capture]);

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  // Keyboard shortcuts active on this page
  useEffect(() => {
    const handler = (e) => {
      if (["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName)) return;
      if (e.key === " ") { e.preventDefault(); setBuffer((v) => `${v}${v && !v.endsWith(" ") ? " " : ""}`); }
      else if (e.key === "Backspace") { e.preventDefault(); setBuffer((v) => v.slice(0, -1)); }
      else if (e.key === "s" || e.key === "S") saveText();
      else if (e.key === "v" || e.key === "V") speak();
      else if (e.key === "c" || e.key === "C") setBuffer("");
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [buffer]);

  const trackWpm = useCallback((text) => {
    if (!wpmStartRef.current) wpmStartRef.current = Date.now();
    if (wpmTimerRef.current) clearTimeout(wpmTimerRef.current);
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const minutes = (Date.now() - wpmStartRef.current) / 60000;
    setWpm(minutes > 0.016 ? Math.round(words / minutes) : 0);
    wpmTimerRef.current = setTimeout(() => { wpmStartRef.current = null; setWpm(0); }, 4000);
  }, []);

  const insertLetter = (letter) => {
    setBuffer((value) => { const next = value + letter; trackWpm(next); return next; });
  };
  const saveText = async () => {
    if (!buffer.trim()) return;
    try {
      await api.saveHistory(buffer.trim());
      setBuffer("");
      await refresh();
      notify("Translation saved to your history.");
    } catch (error) { notify(error.message); }
  };
  const speak = () => {
    if (!buffer.trim() || !("speechSynthesis" in window)) {
      notify(buffer.trim() ? "Speech synthesis is not available in this browser." : "Build some text first.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(buffer);
    utterance.rate = settings.speechRate;
    window.speechSynthesis.speak(utterance);
  };
  const stopSpeech = () => window.speechSynthesis?.cancel();
  const startCollection = () => {
    setPredictionMessage("Capturing one labeled sample. The image is discarded after landmark extraction.");
    setIsCollecting(true);
  };

  return (
    <div className="page-content">
      <PageHeader eyebrow="CAMERA WORKSPACE" title="Live recognition" description="Practice supported ASL alphabet handshapes with your camera." action={<span className={`model-badge ${health?.model_ready ? "model-ready" : ""}`}><span className="status-dot" />{health?.model_ready ? "MODEL READY" : "MODEL NOT TRAINED"}</span>} />
      {!health?.model_ready && <div className="notice-banner"><Info size={18} /><div><strong>No trained model installed yet</strong><p>The camera can collect labeled samples, but predictions stay disabled until a real model is trained. No placeholder or random letters are shown.</p></div><button className="text-button" onClick={() => document.querySelector(".collection-panel")?.scrollIntoView({ behavior: "smooth" })}>Set up training <ArrowDownRight size={15} /></button></div>}
      <div className="recognition-layout">
        <section className="panel camera-panel">
          <div className="panel-heading"><div><h3>Camera preview</h3><p>One hand, palm visible, centered in frame</p></div><span className={`camera-state ${camera === "live" ? "is-live" : ""}`}><i />{camera === "live" ? "LIVE" : "STANDBY"}</span></div>
          <div className={`camera-stage ${camera === "live" ? "camera-on" : ""}`}>
            <video ref={videoRef} className="camera-video" playsInline muted aria-label="Live camera preview" />
            <canvas ref={canvasRef} className="hidden-canvas" />
            {camera !== "live" && <div className="camera-placeholder"><div className="camera-placeholder-icon"><ScanLine size={25} /></div><strong>Your camera preview will appear here</strong><span>Video stays on this device. Frames are sent only for recognition or when you explicitly collect a sample.</span></div>}
            {camera === "live" && <><div className="scan-frame"><span /><span /><span /><span /></div><div className="camera-overlay"><span><span className="pulse-dot" /> CAMERA ON</span><span>LANDMARKS {current?.hand_detected ? "21 / 21" : "—"}</span></div></>}
          </div>
          {cameraError && <p className="inline-error">{cameraError}</p>}
          {predictionMessage && camera === "live" && <p className="prediction-message">{predictionMessage}</p>}
          <div className="camera-controls">
            {devices.length > 1 && <label className="select-wrap camera-select"><span className="sr-only">Camera device</span><select value={selectedDevice} onChange={(event) => { setSelectedDevice(event.target.value); localStorage.setItem("signbridge-camera", event.target.value); if (camera === "live") { stopCamera(); } }}><option value="">Default camera</option>{devices.map((device, index) => <option value={device.deviceId} key={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}</select><ChevronDown size={15} /></label>}
            {camera === "live" ? <button className="btn btn-stop" onClick={stopCamera}><span className="stop-square" />Stop camera</button> : <button className="btn btn-primary" onClick={startCamera}><ScanLine size={17} />Start camera</button>}
            <span className="privacy-note"><ShieldCheck size={14} /> No video is stored</span>
          </div>
        </section>
        <section className="panel prediction-panel">
          <div className="panel-heading"><div><h3>Gesture prediction</h3><p>Only model-supported letters are shown</p></div><span className="confidence-setting">{settings.confidence}% min</span></div>
          <div className="prediction-result">{current?.prediction ? <><div className="prediction-letter">{current.prediction}</div><ConfidenceRing value={current.confidence || 0} /><div className="confidence-row" style={{width:"68%"}}><span>Confidence</span><strong>{(current.confidence * 100).toFixed(1)}%</strong></div></> : <div className="waiting-prediction"><div className="waiting-glyph"><Hand size={26} /></div><strong>{health?.model_ready ? "Waiting for a clear sign" : "No predictions yet"}</strong><span>{health?.model_ready ? "Hold one supported handshape steady in frame." : "Train a model to see real predictions here."}</span></div>}</div>
          <div className="supported-classes"><span>SUPPORTED CLASSES</span><div>{health?.trained_classes?.length ? health.trained_classes.map((letter) => <span className="class-chip" key={letter}>{letter}</span>) : <span className="not-trained">None trained yet</span>}</div></div>
        </section>
      </div>
      <div className="recognition-lower">
        <section className="panel builder-panel"><div className="panel-heading"><div><h3>Text builder</h3><p>Build and save a word or sentence</p></div><span className="live-indicator"><i /> READY</span>{wpm > 0 && <span className="wpm-badge">{wpm} WPM</span>}</div>
          <textarea className="text-builder" value={buffer} onChange={(event) => { setBuffer(event.target.value); trackWpm(event.target.value); }} placeholder="Type here or use the microphone to dictate…" aria-label="Type or dictate your text" />
          <p className="dictation-note">Record while you speak, then stop to transcribe on this computer. Audio is not stored; the model downloads on first use.</p>
          <div className="builder-actions"><div><button className="btn btn-small btn-outline" onClick={() => setBuffer((value) => `${value}${value && !value.endsWith(" ") ? " " : ""}`)}><Plus size={15} />Add space</button><button className="btn btn-small btn-outline" onClick={() => setBuffer((value) => value.slice(0, -1))}>⌫ Backspace</button><button className="btn btn-small btn-ghost" onClick={() => setBuffer("")}>Clear</button></div><div><DictationButton onTranscript={(text) => setBuffer((value) => `${value}${value && !/\s$/.test(value) ? " " : ""}${text}`)} /><button className="btn btn-small btn-outline" onClick={speak}><Volume2 size={15} />Speak</button><button className="btn btn-small btn-outline" onClick={stopSpeech}><X size={14} />Stop</button><button className="btn btn-small btn-primary" onClick={saveText}><Check size={15} />Save translation</button></div></div>
          <div className="manual-letters"><span>ADD LETTER</span>{LETTERS.map((letter) => <button key={letter} onClick={() => insertLetter(letter)} title={`Add ${letter}`}>{letter}</button>)}</div>
        </section>
        <section className="panel collection-panel"><div className="panel-heading"><div><h3>Collect training sample</h3><p>Capture one labeled landmark sample</p></div><div className="collection-icon"><Download size={17} /></div></div>        <div className="collection-note"><ShieldCheck size={16} /><span>Only normalized hand landmarks and your chosen label are saved. Camera images are discarded.</span></div><label className="field-label" htmlFor="sample-label">SIGN LABEL</label><div className="collection-controls"><select id="sample-label" value={sampleLabel} onChange={(event) => setSampleLabel(event.target.value)}>{LETTERS.map((letter) => <option key={letter} value={letter} disabled={letter === "J" || letter === "Z"}>{letter}{letter === "J" || letter === "Z" ? " — motion not supported" : ""}</option>)}</select><button className="btn btn-small btn-primary" disabled={camera !== "live" || isCollecting} onClick={startCollection}>{isCollecting ? <><span className="spinner" /> Capturing…</> : <><Plus size={15} />Capture sample</>}</button></div><div className="collection-count"><span>Samples captured this session</span><strong>{sampleCount}</strong></div><p className="collection-footnote">For reliable training, collect each supported letter across at least 3 separate camera sessions. See the project guide for the full training workflow.</p></section>
      </div>
      <p className="disclaimer"><ShieldCheck size={15} /> ASL fingerspelling only. Individual handshapes are not a substitute for complete sign-language translation.</p>
    </div>
  );
}

function LearningPage({ health, open }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const trained = health?.trained_classes || [];
  const filtered = LETTERS.filter((letter) => letter.includes(search.toUpperCase()) && (filter === "all" || (filter === "trained" ? trained.includes(letter) : !trained.includes(letter))));
  return <div className="page-content">
    <PageHeader eyebrow="LEARN & PRACTICE" title="ASL alphabet" description="Explore the fingerspelling alphabet and practice individual handshapes." action={<button className="btn btn-primary" onClick={() => open("recognition")}><ScanLine size={17} />Open recognition</button>} />
    <div className="learning-callout"><span className="callout-icon"><BookOpen size={19} /></span><div><strong>Learn from verified references</strong><p>Reference photos are not bundled. Use instructor-verified ASL alphabet materials; training class support is listed honestly below. J and Z use motion and aren't covered by this still-image model.</p></div><a href="https://www.lifeprint.com/asl101/fingerspelling/" target="_blank" rel="noreferrer">Open learning reference <ExternalLink size={14} /></a></div>
    <div className="alphabet-toolbar"><div><h2>Alphabet library <span>26 letters</span></h2><p>Only letters included in your trained model can be recognized.</p></div><div className="alphabet-filters"><div className="search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a letter" aria-label="Find a letter" /><DictationButton label="Mic" onTranscript={(text) => setSearch((value) => `${value}${text}`)} /></div><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter alphabet">{[["all", "All letters"], ["trained", "Trained"], ["untrained", "Not trained"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div></div>
    <div className="alphabet-grid">{filtered.map((letter, index) => {
      const isMotion = letter === "J" || letter === "Z";
      const description = isMotion ? "Motion-based sign; not supported by this still-image classifier." : letter === "T" ? "Typically formed with the thumb between the index and middle fingers." : "See an instructor-verified ASL fingerspelling reference for handshape and orientation.";
      return <article className={`letter-card ${trained.includes(letter) ? "letter-trained" : ""}`} key={letter}><div className="letter-card-top"><span className={`letter-tag ${trained.includes(letter) ? "tag-trained" : ""}`}>{trained.includes(letter) ? "TRAINED" : isMotion ? "MOTION" : "NOT TRAINED"}</span><span className="letter-index">{String(index + 1).padStart(2, "0")}</span></div><div className="letter-visual" aria-label={`ASL alphabet letter ${letter}`}><span>{letter}</span><div className="letter-visual-lines"><i /><i /><i /></div></div><h3>Letter {letter}</h3><p>{description}</p><div className="letter-card-bottom"><span><span className={`tiny-dot ${trained.includes(letter) ? "tiny-dot-ready" : ""}`} />{trained.includes(letter) ? "Available to practice" : "Class not included"}</span><button aria-label={`Practice letter ${letter}`} onClick={() => open("recognition")}><ArrowUpRight size={15} /></button></div></article>;
    })}</div>
    {!filtered.length && <EmptyState icon={Search} title="No letters found" body="Try another search or choose a different filter." />}
    <div className="learning-footer"><Info size={15} />This library is an alphabet overview, not a complete ASL course. Sign languages include grammar, movement, facial expressions, and regional variation.</div>
  </div>;
}

function HistoryPage({ history, refresh, notify }) {
  const [query, setQuery] = useState("");
  const entries = history.filter((entry) => entry.text.toLowerCase().includes(query.toLowerCase()));
  const remove = async (id) => {
    try { await api.deleteHistory(id); await refresh(); notify("Translation deleted."); }
    catch (error) { notify(error.message); }
  };
  const exportHistory = () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "signbridge-translations.json"; anchor.click();
    URL.revokeObjectURL(url);
  };
  return <div className="page-content">
    <PageHeader eyebrow="YOUR TRANSLATIONS" title="History" description="A private record of phrases you chose to save on this device." action={<button className="btn btn-outline" onClick={exportHistory} disabled={!history.length}><Download size={16} />Export JSON</button>} />
    <section className="panel history-panel"><div className="history-toolbar"><div className="search-field history-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search translations…" aria-label="Search translations" /><DictationButton label="Mic" onTranscript={(text) => setQuery((value) => `${value}${text}`)} /></div><span className="history-total">{history.length} {history.length === 1 ? "translation" : "translations"}</span></div>
      {entries.length ? <div className="history-list">{entries.map((item) => <RecentItem key={item.id} item={item} onDelete={remove} />)}</div> : <EmptyState icon={History} title={history.length ? "No matching translations" : "No saved translations yet"} body={history.length ? "Try a different search." : "Build a phrase in Live recognition and save it to see it here."} />}
    </section>
    <div className="privacy-footnote"><ShieldCheck size={16} /><span><strong>Your data stays local.</strong> Translation history is stored in this app's SQLite database. You can export or delete it at any time.</span></div>
  </div>;
}

function SettingsPage({ settings, setSettings, health }) {
  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState(localStorage.getItem("signbridge-camera") || "");
  const [deviceMessage, setDeviceMessage] = useState("");
  const findCameras = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const list = devices.filter((device) => device.kind === "videoinput");
      setCameras(list);
      setDeviceMessage(list.length ? `${list.length} camera${list.length === 1 ? "" : "s"} available.` : "No camera found. Grant permission from Live recognition first.");
    } catch (error) { setDeviceMessage(error.message); }
  };
  return <div className="page-content">
    <PageHeader eyebrow="PREFERENCES" title="Settings" description="Tune your local recognition and accessibility preferences." />
    <div className="settings-layout">
      <section className="panel settings-panel"><div className="settings-section-head"><span className="settings-icon purple-soft"><ScanLine size={18} /></span><div><h3>Recognition</h3><p>Control which predictions are accepted.</p></div></div><div className="setting-row"><div><strong>Minimum confidence</strong><p>Higher values make recognition more selective.</p></div><div className="range-control"><input type="range" min="50" max="99" value={settings.confidence} onChange={(event) => setSettings({ ...settings, confidence: Number(event.target.value) })} /><strong>{settings.confidence}%</strong></div></div><div className="setting-row"><div><strong>Model status</strong><p>Classes become available after training with labeled samples.</p></div><span className={`model-badge ${health?.model_ready ? "model-ready" : ""}`}>{health?.model_ready ? `${health.trained_classes?.length} CLASSES` : "NOT TRAINED"}</span></div><div className="setting-row"><div><strong>Prediction cooldown</strong><p>Limits repeated same-letter input while a sign is held.</p></div><span className="setting-value">1.4 seconds</span></div></section>
      <section className="panel settings-panel"><div className="settings-section-head"><span className="settings-icon cyan-soft"><AudioLines size={18} /></span><div><h3>Speech</h3><p>Browser speech synthesis; nothing is sent to a speech service.</p></div></div><div className="setting-row"><div><strong>Speech rate</strong><p>Adjust playback speed for spoken translations.</p></div><div className="range-control"><input type="range" min="0.6" max="1.5" step="0.1" value={settings.speechRate} onChange={(event) => setSettings({ ...settings, speechRate: Number(event.target.value) })} /><strong>{settings.speechRate.toFixed(1)}×</strong></div></div><button className="btn btn-outline speech-test" onClick={() => { if (!window.speechSynthesis) return; const speech = new SpeechSynthesisUtterance("Speech settings are ready."); speech.rate = settings.speechRate; window.speechSynthesis.cancel(); window.speechSynthesis.speak(speech); }}><Play size={15} />Test speech settings</button></section>
      <section className="panel settings-panel"><div className="settings-section-head"><span className="settings-icon blue-soft"><ScanLine size={18} /></span><div><h3>Camera</h3><p>Choose an available webcam when supported.</p></div></div><div className="camera-preferences"><button className="btn btn-outline" onClick={findCameras}>Find cameras <ChevronDown size={15} /></button>{cameras.length > 0 && <select value={cameraId} onChange={(event) => { setCameraId(event.target.value); localStorage.setItem("signbridge-camera", event.target.value); }}><option value="">Default camera</option>{cameras.map((camera, i) => <option key={camera.deviceId} value={camera.deviceId}>{camera.label || `Camera ${i + 1}`}</option>)}</select>}<span>{deviceMessage || "Camera device labels may require permission first."}</span></div></section>
      <section className="panel settings-panel"><div className="settings-section-head"><span className="settings-icon blue-soft">{settings.theme === "light" ? <Sun size={18} /> : <Moon size={18} />} </span><div><h3>Appearance</h3><p>Choose a comfortable workspace theme.</p></div></div><div className="theme-choices"><button onClick={() => setSettings({ ...settings, theme: "light" })} className={settings.theme === "light" ? "theme-choice selected" : "theme-choice"}><Sun size={17} /><span><strong>Light</strong><small>Soft, bright workspace</small></span>{settings.theme === "light" && <Check size={16} />}</button><button onClick={() => setSettings({ ...settings, theme: "dark" })} className={settings.theme === "dark" ? "theme-choice selected" : "theme-choice"}><Moon size={17} /><span><strong>Dark</strong><small>Low-light workspace</small></span>{settings.theme === "dark" && <Check size={16} />}</button></div></section>
    </div>
  </div>;
}

function AboutPage() {
  return <div className="page-content">
    <PageHeader eyebrow="PROJECT OVERVIEW" title="About SignBridge AI" description="An educational, privacy-conscious ASL alphabet recognition workspace." />
    <section className="about-hero"><div className="about-icon"><Hand size={28} /></div><div className="eyebrow">A HUMAN-CENTERED AI PROJECT</div><h2>Making fingerspelling<br />a little more <em>accessible.</em></h2><p>SignBridge AI explores real-time handshape recognition to support communication practice. It is an assistive learning tool, not a replacement for interpreters or a complete sign-language translator.</p></section>
    <div className="about-grid"><section className="panel about-panel"><span className="about-panel-icon purple-soft"><Fingerprint size={19} /></span><h3>How recognition works</h3><p>OpenCV decodes a temporary camera frame, MediaPipe detects 21 hand landmarks, and a trained TensorFlow classifier estimates a supported alphabet letter. Inference is disabled until a locally trained model is installed.</p></section><section className="panel about-panel"><span className="about-panel-icon cyan-soft"><ShieldCheck size={19} /></span><h3>Privacy by design</h3><p>Camera access is requested by your browser. Frames are used for prediction and discarded. Sample collection saves normalized landmarks only after you explicitly choose a label and capture a sample.</p></section><section className="panel about-panel"><span className="about-panel-icon blue-soft"><Command size={19} /></span><h3>Clear boundaries</h3><p>The initial scope is still-image ASL alphabet handshapes. J/Z movement, words, grammar, facial expression, regional variation, ISL, and full sign-language translation are not currently supported.</p></section></div>
    <section className="panel architecture-panel"><div><div className="eyebrow">TECHNICAL FOUNDATION</div><h3>Built for real, testable recognition</h3><p>React camera experience · FastAPI REST API · OpenCV + MediaPipe landmarks · TensorFlow classifier · SQLite history</p></div><div className="architecture-flow"><span>Webcam</span><ArrowUpRight size={15} /><span>21 landmarks</span><ArrowUpRight size={15} /><span>Trained model</span><ArrowUpRight size={15} /><span>Letter</span></div></section>
  </div>;
}

export default App;
