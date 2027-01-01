import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Activity, AlertCircle, ArrowRight, Check, ChevronRight, Clock3, Database,
  Folder, HardDrive, LayoutDashboard, LibraryBig, LoaderCircle, LogOut,
  MonitorSmartphone, Music2, Plus, RefreshCw, ShieldCheck, Trash2, X,
} from "lucide-react";
import {
  api, apiUrl, ApiError, getSession, login, logout,
  type AdminOverview, type CurrentSession, type DatabaseCheckStatus, type DatabaseStatus,
  type Device, type Library, type LibraryRoot, type Page, type ScanError, type ScanProgress,
  type ScanRun,
} from "@music/api-client";

type View = "overview" | "libraries" | "scans" | "devices" | "database";
type Toast = { kind: "success" | "error" | "info"; message: string };

const navigation: { id: View; label: string; icon: typeof LayoutDashboard; group: string }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, group: "Workspace" },
  { id: "libraries", label: "Libraries", icon: LibraryBig, group: "Workspace" },
  { id: "scans", label: "Scan activity", icon: Activity, group: "Workspace" },
  { id: "devices", label: "Devices & sessions", icon: MonitorSmartphone, group: "Security" },
  { id: "database", label: "Database", icon: Database, group: "System" },
];

function fmtNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);
}
function fmtDate(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}
function fmtDuration(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "—";
  const seconds = Math.floor(value);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours) return hours + "h " + minutes + "m";
  if (minutes) return minutes + "m " + (seconds % 60) + "s";
  return seconds + "s";
}
function tone(value: string): string {
  if (["completed", "ok", "ready", "enabled"].includes(value)) return "pill good";
  if (["queued", "running"].includes(value)) return "pill live";
  if (["failed", "cancelled", "disabled"].includes(value)) return "pill bad";
  return "pill";
}
function errorText(reason: unknown): string {
  if (reason instanceof ApiError) {
    if (reason.status === 401) return "Your session has expired. Sign in again.";
    if (reason.status === 403) return "This account is not permitted to perform that operation.";
    return reason.message;
  }
  return reason instanceof Error ? reason.message : "An unexpected error occurred.";
}

export default function App() {
  const [session, setSession] = useState<CurrentSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [view, setView] = useState<View>("overview");
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const [accessError, setAccessError] = useState("");

  const notify = useCallback((value: Toast) => setToast(value), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let alive = true;
    getSession().then((value) => {
      if (!alive) return;
      if (value.user.role !== "owner") {
        setAccessError("This Admin application is restricted to the server owner.");
        setSession(null);
      } else setSession(value);
    }).catch(() => {
      if (alive) setSession(null);
    }).finally(() => {
      if (alive) setBooting(false);
    });
    return () => { alive = false; };
  }, []);

  const signIn = async (username: string, password: string) => {
    const result = await login(username, password);
    if (result.user.role !== "owner") {
      await logout();
      throw new Error("This Admin application is restricted to the server owner.");
    }
    setSession(await getSession());
    setAccessError("");
    setView("overview");
  };
  const signOut = async () => {
    try { await logout(); } finally { setSession(null); }
  };

  if (booting) return <div className="boot"><span className="brand-mark"><Music2 /></span><LoaderCircle className="spin" /><span>Connecting to Music Server…</span></div>;
  if (!session) return <LoginScreen onLogin={signIn} accessError={accessError} />;

  const activeTitle = navigation.find((item) => item.id === view)?.label || "Overview";
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Music2 size={20} /></span><div><b>music</b><small>ADMIN CONSOLE</small></div></div>
      <div className="server-chip"><i /><div><b>Private server</b><small>Owner workspace</small></div></div>
      <nav>
        {["Workspace", "Security", "System"].map((group) => <div className="nav-group" key={group}>
          <span className="nav-caption">{group}</span>
          {navigation.filter((item) => item.group === group).map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={view === item.id ? "nav-link active" : "nav-link"} onClick={() => setView(item.id)}><Icon size={17} /><span>{item.label}</span>{view === item.id && <i />}</button>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="owner"><span className="avatar">{session.user.username.slice(0, 1).toUpperCase()}</span><div><b>{session.user.username}</b><small>Server owner</small></div><ShieldCheck size={16} /></div>
        <button className="signout" onClick={signOut}><LogOut size={16} /> Sign out</button>
        <small className="sidebar-version">Music Server · Admin preview</small>
      </div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="crumb">MUSIC <ChevronRight size={12} /> ADMIN <ChevronRight size={12} /> <b>{activeTitle.toUpperCase()}</b></div><h1>{activeTitle}</h1><p>{subtitle(view)}</p></div><button className="icon-btn" onClick={() => setRefreshKey((key) => key + 1)} title="Refresh data"><RefreshCw size={17} /></button></header>
      <div className="content">
        {view === "overview" && <OverviewView refreshKey={refreshKey} onNavigate={setView} />}
        {view === "libraries" && <LibrariesView refreshKey={refreshKey} notify={notify} />}
        {view === "scans" && <ScansView refreshKey={refreshKey} notify={notify} />}
        {view === "devices" && <DevicesView refreshKey={refreshKey} notify={notify} />}
        {view === "database" && <DatabaseView refreshKey={refreshKey} notify={notify} />}
      </div>
    </main>
    {toast && <div className={"toast toast-" + toast.kind} role="status"><span>{toast.kind === "success" ? <Check size={17} /> : <AlertCircle size={17} />}</span><p>{toast.message}</p><button className="icon-btn" onClick={() => setToast(null)} aria-label="Dismiss"><X size={15} /></button></div>}
  </div>;
}

function subtitle(view: View): string {
  const descriptions: Record<View, string> = {
    overview: "A live view of your self-hosted music server.",
    libraries: "Manage the folders that make up your music collection.",
    scans: "Run scans and inspect progress, history, and errors.",
    devices: "Review signed-in clients and revoke access.",
    database: "Inspect schema migrations and run integrity checks.",
  };
  return descriptions[view];
}

function LoginScreen({ onLogin, accessError }: { onLogin: (username: string, password: string) => Promise<void>; accessError: string }) {
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(accessError);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await onLogin(username.trim(), password); }
    catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  };
  return <div className="login-page"><div className="login-glow" /><form className="login-card" onSubmit={submit}>
    <div className="login-brand"><span className="brand-mark"><Music2 size={24} /></span><div><b>music</b><small>PRIVATE SERVER</small></div></div>
    <span className="eyebrow">OWNER ACCESS</span><h1>Welcome back.</h1>
    <p>Sign in with the owner account provisioned on your Music Server.</p>
    <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
    <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>
    {error && <div className="form-error"><AlertCircle size={16} />{error}</div>}
    <button className="button primary wide" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <ShieldCheck size={16} />}{busy ? "Signing in…" : "Sign in as owner"}</button>
    <div className="login-foot"><ShieldCheck size={14} /> Private server · Public registration disabled</div>
  </form><small className="login-version">MUSIC / ADMIN · PREVIEW</small></div>;
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"panel " + className}>{children}</section>;
}
function Heading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="panel-heading"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>;
}
function Loading() { return <div className="loading"><LoaderCircle className="spin" size={22} /> Loading server data…</div>; }
function ErrorBox({ error, retry }: { error: string; retry: () => void }) {
  return <Panel className="error-box"><AlertCircle size={21} /><div><b>Could not load this section</b><p>{error}</p><button className="button secondary small" onClick={retry}><RefreshCw size={14} /> Try again</button></div></Panel>;
}
function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="empty"><span><Folder size={20} /></span><b>{title}</b><p>{detail}</p></div>;
}
function Stat({ label, value, note, icon: Icon, toneName }: { label: string; value: string; note: string; icon: typeof Database; toneName: string }) {
  return <div className="stat"><div><span>{label}</span><i className={toneName}><Icon size={18} /></i></div><strong>{value}</strong><small>{note}</small></div>;
}
function Detail({ label, value }: { label: string; value: ReactNode }) {
  return <div className="detail-row"><span>{label}</span><div>{value}</div></div>;
}

function OverviewView({ refreshKey, onNavigate }: { refreshKey: number; onNavigate: (view: View) => void }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const results = await Promise.all([
        api.get<AdminOverview>("/admin/overview"),
        api.get<{ items: Library[] }>("/admin/libraries"),
      ]);
      setData(results[0]); setLibraries(results[1].items); setError("");
    } catch (reason) { setError(errorText(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, refreshKey]);
  useEffect(() => { const timer = window.setInterval(() => void load(), 15000); return () => window.clearInterval(timer); }, [load]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={load} />;
  if (!data) return null;
  return <>
    <div className="welcome"><div><span className="eyebrow">SERVER STATUS</span><h2>Your music, under your control.</h2><p>Administrative status for this Music Server instance.</p></div><span className="online-pill"><i /> Operational</span></div>
    <div className="stats">
      <Stat label="Indexed audio files" value={fmtNumber(data.libraries.indexed_files)} note="Across all library roots" icon={HardDrive} toneName="violet" />
      <Stat label="Libraries" value={fmtNumber(data.libraries.count)} note="Configured collections" icon={LibraryBig} toneName="blue" />
      <Stat label="Active scans" value={fmtNumber(data.active_scans)} note="Queued or running" icon={Activity} toneName="amber" />
      <Stat label="Database schema" value={"v" + data.database.schema_version} note={data.database.ready ? "Ready for queries" : "Not ready"} icon={Database} toneName="green" />
    </div>
    <div className="two-col">
      <Panel><Heading title="Server instance" description="Identity and runtime details" /><div className="details">
        <Detail label="Application version" value={data.server.application_version || "—"} />
        <Detail label="API version" value={data.server.api_version} />
        <Detail label="Server ID" value={<code>{data.server.server_id}</code>} />
        <Detail label="Uptime" value={fmtDuration(data.uptime_seconds)} />
        <Detail label="Database" value={<span className="inline-good"><i />{data.database.ready ? "Ready" : "Unavailable"}</span>} />
      </div></Panel>
      <Panel><Heading title="Quick actions" description="Common administration tasks" />
        <button className="quick" onClick={() => onNavigate("libraries")}><span className="quick-icon violet"><LibraryBig size={18} /></span><span><b>Manage libraries</b><small>Add or update library roots</small></span><ArrowRight size={16} /></button>
        <button className="quick" onClick={() => onNavigate("scans")}><span className="quick-icon blue"><Activity size={18} /></span><span><b>Start a scan</b><small>Index new or changed files</small></span><ArrowRight size={16} /></button>
        <button className="quick" onClick={() => onNavigate("devices")}><span className="quick-icon green"><MonitorSmartphone size={18} /></span><span><b>Review devices</b><small>Manage access and sessions</small></span><ArrowRight size={16} /></button>
      </Panel>
    </div>
    <Panel><Heading title="Your libraries" description="Configured music collections" action={<button className="text-button" onClick={() => onNavigate("libraries")}>View all <ArrowRight size={14} /></button>} />
      {!libraries.length ? <Empty title="No libraries configured" detail="Initialize a library through the server CLI before adding roots." /> :
        <div className="library-list">{libraries.map((item) => <div className="library-row" key={item.id}><span className="list-icon"><LibraryBig size={17} /></span><div><b>{item.name}</b><small>{item.root_count} {item.root_count === 1 ? "root" : "roots"}</small></div><code>{item.id.slice(0, 8)}</code></div>)}</div>}
    </Panel>
  </>;
}

function LibrariesView({ refreshKey, notify }: { refreshKey: number; notify: (value: Toast) => void }) {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [selectedID, setSelectedID] = useState("");
  const [roots, setRoots] = useState<LibraryRoot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [path, setPath] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const loadLibraries = useCallback(async () => {
    try {
      const result = await api.get<{ items: Library[] }>("/admin/libraries");
      setLibraries(result.items);
      setSelectedID((current) => result.items.some((item) => item.id === current) ? current : (result.items[0]?.id || ""));
      setError("");
    } catch (reason) { setError(errorText(reason)); }
    finally { setLoading(false); }
  }, []);
  const loadRoots = useCallback(async () => {
    if (!selectedID) { setRoots([]); return; }
    try {
      const result = await api.get<{ items: LibraryRoot[] }>("/admin/libraries/" + selectedID + "/roots");
      setRoots(result.items);
    } catch (reason) { setError(errorText(reason)); }
  }, [selectedID]);
  useEffect(() => { void loadLibraries(); }, [loadLibraries, refreshKey]);
  useEffect(() => { void loadRoots(); }, [loadRoots]);
  const addRoot = async (event: FormEvent) => {
    event.preventDefault(); if (!selectedID) return; setBusy(true);
    try {
      await api.post<LibraryRoot>("/admin/libraries/" + selectedID + "/roots", { path: path.trim(), display_name: name.trim() });
      setPath(""); setName(""); setShowAdd(false);
      await loadRoots(); await loadLibraries(); notify({ kind: "success", message: "Library root added." });
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
    finally { setBusy(false); }
  };
  const toggle = async (root: LibraryRoot) => {
    try {
      await api.patch("/admin/libraries/" + selectedID + "/roots/" + root.id, { is_enabled: !root.is_enabled });
      await loadRoots(); notify({ kind: "success", message: root.is_enabled ? "Root disabled." : "Root enabled." });
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
  };
  const remove = async (root: LibraryRoot) => {
    const confirmed = window.confirm("Remove “" + root.display_name + "” from this library? Indexed records and scan history will be removed. Original music files will not be deleted.");
    if (!confirmed) return;
    try {
      await api.delete("/admin/libraries/" + selectedID + "/roots/" + root.id, { "X-Confirm-Action": "remove-library-root" });
      await loadRoots(); await loadLibraries();
      notify({ kind: "success", message: "Root removed. Original files were left untouched." });
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
  };
  if (loading) return <Loading />;
  if (error && !libraries.length) return <ErrorBox error={error} retry={() => { setError(""); void loadLibraries(); }} />;
  return <>
    <div className="toolbar"><label>Selected library<select value={selectedID} onChange={(event) => setSelectedID(event.target.value)} disabled={!libraries.length}>{libraries.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button className="button primary" disabled={!selectedID} onClick={() => setShowAdd(true)}><Plus size={16} /> Add root</button></div>
    {!libraries.length ? <Panel><Empty title="No libraries" detail="Initialize a library through the server CLI before managing its roots here." /></Panel> :
      <Panel><Heading title="Library roots" description="Folders visible to the Music Server container. Absolute paths are not returned by the API." />
        {!roots.length ? <Empty title="No roots in this library" detail="Add a folder path that exists inside the Music Server container." /> :
          <div className="table-scroll"><table><thead><tr><th>ROOT</th><th>STATUS</th><th className="right">ACTIONS</th></tr></thead><tbody>
            {roots.map((root) => <tr key={root.id}><td><div className="root-name"><Folder size={17} /><span><b>{root.display_name}</b><small>{root.id.slice(0, 12)}</small></span></div></td><td><span className={tone(root.is_enabled ? "enabled" : "disabled")}>{root.is_enabled ? "Enabled" : "Disabled"}</span></td><td className="right"><div className="row-actions"><button className="button secondary small" onClick={() => void toggle(root)}>{root.is_enabled ? "Disable" : "Enable"}</button><button className="button danger small" onClick={() => void remove(root)}><Trash2 size={14} /> Remove</button></div></td></tr>)}
          </tbody></table></div>}
      </Panel>}
    {showAdd && <Modal title="Add a library root" onClose={() => setShowAdd(false)}><form className="form-stack" onSubmit={addRoot}>
      <label>Absolute path inside the server container<input placeholder="/music/Classical" value={path} onChange={(event) => setPath(event.target.value)} required /></label>
      <label>Display name<input placeholder="Classical collection" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></label>
      <p className="note"><AlertCircle size={15} /> The path must exist inside the Music Server container, be a directory, and not be a symbolic link. It will not be returned to browser clients.</p>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setShowAdd(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />} Add root</button></div>
    </form></Modal>}
  </>;
}

function ScansView({ refreshKey, notify }: { refreshKey: number; notify: (value: Toast) => void }) {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [libraryID, setLibraryID] = useState("");
  const [roots, setRoots] = useState<LibraryRoot[]>([]);
  const [rootID, setRootID] = useState("");
  const [runs, setRuns] = useState<ScanRun[]>([]);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [errors, setErrors] = useState<ScanError[]>([]);
  const [errorRun, setErrorRun] = useState<ScanRun | null>(null);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadLibraries = useCallback(async () => {
    try {
      const result = await api.get<{ items: Library[] }>("/admin/libraries");
      setLibraries(result.items);
      setLibraryID((current) => result.items.some((item) => item.id === current) ? current : (result.items[0]?.id || ""));
      setError("");
    } catch (reason) { setError(errorText(reason)); }
    finally { setLoading(false); }
  }, []);
  const loadRoots = useCallback(async () => {
    if (!libraryID) { setRoots([]); setRootID(""); return; }
    try {
      const result = await api.get<{ items: LibraryRoot[] }>("/admin/libraries/" + libraryID + "/roots");
      const enabled = result.items.filter((item) => item.is_enabled);
      setRoots(enabled);
      setRootID((current) => enabled.some((item) => item.id === current) ? current : (enabled[0]?.id || ""));
    } catch (reason) { setError(errorText(reason)); }
  }, [libraryID]);
  const loadRuns = useCallback(async () => {
    if (!libraryID) { setRuns([]); setProgress(null); return; }
    try {
      const result = await api.get<Page<ScanRun>>("/admin/libraries/" + libraryID + "/scans?limit=50&offset=0");
      setRuns(result.items);
      const active = result.items.find((run) => run.status === "running" || run.status === "queued");
      setProgress(active?.live_progress || null);
    } catch (reason) { setError(errorText(reason)); }
  }, [libraryID]);
  useEffect(() => { void loadLibraries(); }, [loadLibraries, refreshKey]);
  useEffect(() => { void loadRoots(); void loadRuns(); }, [loadRoots, loadRuns]);
  const activeRun = useMemo(() => runs.find((run) => run.status === "queued" || run.status === "running") || null, [runs]);

  useEffect(() => {
    if (!activeRun) return;
    const source = new EventSource(apiUrl("/admin/scans/" + activeRun.id + "/events"), { withCredentials: true });
    const onProgress = (event: Event) => {
      try { setProgress(JSON.parse((event as MessageEvent<string>).data) as ScanProgress); } catch { /* polling fallback */ }
    };
    const onTerminal = () => { void loadRuns(); };
    source.addEventListener("scan.progress", onProgress);
    source.addEventListener("scan.completed", onTerminal);
    source.addEventListener("scan.failed", onTerminal);
    source.addEventListener("scan.cancelled", onTerminal);
    return () => source.close();
  }, [activeRun?.id, loadRuns]);
  useEffect(() => {
    if (!activeRun) return;
    const timer = window.setInterval(() => { void loadRuns(); }, 2500);
    return () => window.clearInterval(timer);
  }, [activeRun?.id, loadRuns]);

  const start = async () => {
    if (!libraryID || !rootID) return;
    setBusy(true);
    try {
      await api.post<ScanRun>("/admin/libraries/" + libraryID + "/scans", { root_id: rootID, force, workers: 0 });
      await loadRuns(); notify({ kind: "success", message: "Library scan queued." });
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
    finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!activeRun || !window.confirm("Request cancellation of the active library scan?")) return;
    try {
      await api.delete<ScanRun>("/admin/scans/" + activeRun.id);
      await loadRuns(); notify({ kind: "info", message: "Scan cancellation requested." });
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
  };
  const showErrors = async (run: ScanRun) => {
    setErrorRun(run); setErrors([]);
    try {
      const result = await api.get<Page<ScanError>>("/admin/scans/" + run.id + "/errors?limit=100&offset=0");
      setErrors(result.items);
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
  };

  if (loading) return <Loading />;
  if (error && !libraries.length) return <ErrorBox error={error} retry={() => { setError(""); void loadLibraries(); }} />;
  const seen = progress?.files_seen ?? activeRun?.files_seen ?? 0;
  const discovered = progress?.files_discovered ?? seen;
  const percent = discovered > 0 ? Math.min(100, (seen / discovered) * 100) : 0;
  return <>
    <Panel className="scan-launch"><Heading title="Start a library scan" description="Scan one enabled root for new, changed, and missing audio files." />
      <div className="scan-controls">
        <label>Library<select value={libraryID} onChange={(event) => setLibraryID(event.target.value)} disabled={!libraries.length}>{libraries.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>Enabled root<select value={rootID} onChange={(event) => setRootID(event.target.value)} disabled={!roots.length}>{roots.map((item) => <option value={item.id} key={item.id}>{item.display_name}</option>)}</select></label>
        <label className="check-label"><input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} /> Force reread</label>
        <button className="button primary" onClick={() => void start()} disabled={busy || !rootID || !!activeRun}>{busy ? <LoaderCircle className="spin" size={15} /> : <Activity size={15} />} Start scan</button>
      </div>
      {force && <p className="warning"><AlertCircle size={15} /> Force mode rereads metadata for every supported audio file and may take considerably longer.</p>}
    </Panel>
    {activeRun && <Panel className="active-scan">
      <div className="active-heading"><div><span className="eyebrow">LIVE SCAN</span><h2>{roots.find((item) => item.id === activeRun.root_id)?.display_name || "Library root"}</h2></div><div className="active-actions"><span className={tone(activeRun.status)}>{activeRun.status}</span><button className="button danger" onClick={() => void cancel()}>Cancel scan</button></div></div>
      <div className="progress-card">
        <div className="progress-title"><b>{fmtNumber(seen)} <small>/ {fmtNumber(discovered)} files discovered</small></b><strong>{percent.toFixed(1)}%</strong></div>
        <div className="progress-track"><div style={{ width: percent + "%" }} /></div>
        <div className="progress-facts"><span><Activity size={14} /> {(progress?.rate_files_per_second ?? 0).toFixed(1)} files/s</span><span><Clock3 size={14} /> {fmtDuration(progress?.elapsed_seconds ?? 0)}</span><span><AlertCircle size={14} /> {fmtNumber(progress?.errors_count ?? activeRun.errors_count)} errors</span></div>
        {progress?.current_relative_path && <div className="current-path"><small>Current file</small><code>{progress.current_relative_path}</code></div>}
      </div>
      <div className="mini-stats"><Mini label="Seen" value={activeRun.files_seen} /><Mini label="Added" value={activeRun.files_added} /><Mini label="Skipped" value={activeRun.files_skipped} /><Mini label="Errors" value={activeRun.errors_count} /></div>
    </Panel>}
    <Panel><Heading title="Scan history" description="Recent scan runs for the selected library" action={<button className="icon-btn" onClick={() => void loadRuns()} aria-label="Refresh history"><RefreshCw size={15} /></button>} />
      {!runs.length ? <Empty title="No scan history yet" detail="Start a scan to see its status and results here." /> :
        <div className="table-scroll"><table><thead><tr><th>STATUS</th><th>STARTED</th><th>SEEN</th><th>ADDED</th><th>SKIPPED</th><th>ERRORS</th><th></th></tr></thead><tbody>
          {runs.map((run) => <tr key={run.id}><td><span className={tone(run.status)}>{run.status}</span></td><td>{fmtDate(run.started_at)}</td><td>{fmtNumber(run.files_seen)}</td><td>{fmtNumber(run.files_added)}</td><td>{fmtNumber(run.files_skipped)}</td><td>{fmtNumber(run.errors_count)}</td><td className="right"><button className="text-button" onClick={() => void showErrors(run)}>View errors</button></td></tr>)}
        </tbody></table></div>}
    </Panel>
    {errorRun && <Modal title={"Scan errors · " + errorRun.id.slice(0, 8)} onClose={() => setErrorRun(null)}>
      {!errors.length ? <Empty title="No recorded errors" detail="This scan has no per-file errors, or its error list is empty." /> :
        <div className="error-list">{errors.map((item) => <div className="scan-error" key={item.id}><b>{item.error_code}</b><p>{item.message}</p>{item.relative_path && <code>{item.relative_path}</code>}</div>)}</div>}
    </Modal>}
  </>;
}
function Mini({ label, value }: { label: string; value: number }) {
  return <div><small>{label}</small><b>{fmtNumber(value)}</b></div>;
}

function DevicesView({ refreshKey, notify }: { refreshKey: number; notify: (value: Toast) => void }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setDevices((await api.get<{ items: Device[] }>("/admin/devices")).items); setError(""); }
    catch (reason) { setError(errorText(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const revoke = async (device: Device, sessionID: string) => {
    if (!window.confirm("Revoke this session for " + device.device_name + "? The client will need to sign in again.")) return;
    try {
      await api.delete("/admin/devices/" + device.id + "/sessions/" + sessionID);
      await load(); notify({ kind: "success", message: "Device session revoked." });
    } catch (reason) { notify({ kind: "error", message: errorText(reason) }); }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={load} />;
  return <Panel><Heading title="Registered devices" description="Revoke sessions for devices you no longer trust." />
    {!devices.length ? <Empty title="No devices yet" detail="Signed-in clients will appear here." /> :
      <div className="device-list">{devices.map((device) => <div className="device-row" key={device.id}><span className="device-icon"><MonitorSmartphone size={19} /></span><div className="device-info"><b>{device.device_name}</b><small>{device.platform} · Last active {fmtDate(device.last_seen_at)}</small><div className="session-list">{device.sessions.length ? device.sessions.map((session) => <span className="session" key={session.id}><i />{session.current ? "Current session" : "Expires " + fmtDate(session.expires_at)}<button onClick={() => void revoke(device, session.id)} title="Revoke session" aria-label="Revoke session"><X size={13} /></button></span>) : <small>No active sessions</small>}</div></div><code>{device.id.slice(0, 8)}</code></div>)}</div>}
  </Panel>;
}

function DatabaseView({ refreshKey, notify }: { refreshKey: number; notify: (value: Toast) => void }) {
  const [status, setStatus] = useState<DatabaseStatus | null>(null);
  const [checkState, setCheckState] = useState<DatabaseCheckStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setStatus(await api.get<DatabaseStatus>("/admin/database/status"));
      setError("");
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, []);
  const loadCheck = useCallback(async () => {
    const result = await api.get<DatabaseCheckStatus>("/admin/database/check");
    setCheckState(result);
    setChecking(result.running);
    return result;
  }, []);
  useEffect(() => {
    void load();
    void loadCheck().catch((reason) => setError(errorText(reason)));
  }, [load, loadCheck, refreshKey]);
  useEffect(() => {
    if (!checking) return;
    const timer = window.setInterval(() => {
      void loadCheck().catch(() => {
        // Keep polling after a transient network failure; the server owns the job.
      });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [checking, loadCheck]);
  const runCheck = async () => {
    setChecking(true);
    try {
      const result = await api.post<DatabaseCheckStatus>("/admin/database/check");
      setCheckState(result);
      notify({ kind: "info", message: "Database integrity check started." });
    } catch (reason) {
      setChecking(false);
      notify({ kind: "error", message: errorText(reason) });
    }
  };
  if (loading) return <Loading />;
  if (error || !status) return <ErrorBox error={error || "Database status unavailable."} retry={() => { setError(""); void load(); void loadCheck().catch((reason) => setError(errorText(reason))); }} />;
  const lastResult = checkState?.last_result || null;
  return <>
    <div className="db-summary">
      <div className="db-version"><span className="quick-icon green"><Database size={20} /></span><div><small>SCHEMA VERSION</small><b>v{status.schema_version}</b></div></div>
      <div className="db-check"><div><b>Integrity check</b><small>Runs in the background; large libraries may take several minutes.</small></div><button className="button secondary" onClick={() => void runCheck()} disabled={checking || !!checkState?.running}>{checking ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} {checking ? "Checking…" : "Run check"}</button></div>
    </div>
    {checkState?.running && <div className="check-result check-running"><LoaderCircle className="spin" size={17} /><div><b>Integrity check running</b><small>Started {fmtDate(checkState.started_at)}. You can leave this page; the server will continue the check.</small></div></div>}
    {lastResult && <div className={lastResult.status === "ok" ? "check-result check-ok" : "check-result check-failed"}>
      <span>{lastResult.status === "ok" ? <Check size={17} /> : <AlertCircle size={17} />}</span>
      <div>
        <b>Latest check: {lastResult.status}</b>
        {lastResult.messages.map((message, index) => <small key={index}>{message}</small>)}
        <small>Duration: {fmtDuration(lastResult.duration_ms / 1000)}</small>
        <small>Last successful check: {fmtDate(lastResult.last_success_at)}</small>
      </div>
      <small>{fmtDate(lastResult.checked_at)}</small>
    </div>}
    {!lastResult && !checkState?.running && <p className="notice"><AlertCircle size={15} /> No integrity check has been completed yet.</p>}
    <Panel><Heading title="Database migrations" description="Schema migrations embedded in this server build." />
      <div className="table-scroll"><table><thead><tr><th>VERSION</th><th>MIGRATION</th><th>STATE</th></tr></thead><tbody>
        {status.migrations.map((item) => <tr key={item.version}><td><code>{String(item.version).padStart(4, "0")}</code></td><td>{item.name}</td><td><span className={tone(item.applied ? "completed" : "pending")}>{item.applied ? "Applied" : "Pending"}</span></td></tr>)}
      </tbody></table></div>
    </Panel>
    <p className="notice"><AlertCircle size={15} /> Backup and restore controls are intentionally absent until the server has a tested recovery procedure. Do not copy only the live SQLite database file while the server is running.</p>
  </>;
}
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></div>{children}</section></div>;
}
