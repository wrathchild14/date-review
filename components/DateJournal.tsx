"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Ratings = Record<string, number>;
type DateEntry = { id: string; date: string; title: string; location: string; coords: string; notes: string; mood: string; ratings: Ratings; updatedAt: string };
const FACTORS = [["conversation", "Conversation"], ["intimacy", "Intimacy"], ["food", "Food"], ["drinks", "Drinks"], ["fun", "Fun"], ["setting", "Setting"]] as const;
const STORE_KEY = "dates-logger-v1";
const blankRatings = () => Object.fromEntries(FACTORS.map(([key]) => [key, 8]));
const blankEntry = (): DateEntry => ({ id: "", date: new Date().toISOString().slice(0, 10), title: "", location: "", coords: "", notes: "", mood: "", ratings: blankRatings(), updatedAt: "" });
const average = (ratings: Ratings) => Object.values(ratings).reduce((sum, n) => sum + Number(n), 0) / Math.max(Object.values(ratings).length, 1);
const formatDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export default function DateJournal() {
  const [dates, setDates] = useState<DateEntry[]>([]);
  const [view, setView] = useState<"home" | "insights">("home");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [editing, setEditing] = useState<DateEntry | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const configured = isSupabaseConfigured();

  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2300); }, []);
  const loadCloudDates = useCallback(async (userId: string) => {
    const { data, error } = await getSupabase()!.from("dates").select("*").eq("user_id", userId).order("date", { ascending: false });
    if (error) { notify(`Cloud sync error: ${error.message}`); return; }
    setDates((data ?? []).map(row => ({ id: row.id, date: row.date, title: row.title, location: row.location ?? "", coords: row.coords ?? "", notes: row.notes ?? "", mood: row.mood ?? "", ratings: row.ratings, updatedAt: row.updated_at })));
  }, [notify]);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      Promise.resolve().then(() => {
        try { setDates(JSON.parse(localStorage.getItem(STORE_KEY) || "[]")); } catch { setDates([]); }
        setLoading(false);
      });
      return;
    }
    supabase.auth.getUser().then(({ data }) => { setUser(data.user); if (data.user) loadCloudDates(data.user.id); setLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => { setUser(session?.user ?? null); if (session?.user) loadCloudDates(session.user.id); else setDates([]); });
    return () => listener.subscription.unsubscribe();
  }, [loadCloudDates]);

  const persistLocal = (next: DateEntry[]) => { setDates(next); localStorage.setItem(STORE_KEY, JSON.stringify(next)); };
  const saveEntry = async (entry: DateEntry) => {
    const item = { ...entry, id: entry.id || crypto.randomUUID(), updatedAt: new Date().toISOString() };
    if (configured && user) {
      const row = { id: item.id, user_id: user.id, date: item.date, title: item.title, location: item.location, coords: item.coords, notes: item.notes, mood: item.mood, ratings: item.ratings, updated_at: item.updatedAt };
      const { error } = await getSupabase()!.from("dates").upsert(row);
      if (error) { notify(error.message); return; }
      setDates(old => old.some(d => d.id === item.id) ? old.map(d => d.id === item.id ? item : d) : [...old, item]);
    } else {
      persistLocal(dates.some(d => d.id === item.id) ? dates.map(d => d.id === item.id ? item : d) : [...dates, item]);
    }
    setModalOpen(false); notify(entry.id ? "Date updated" : "Date saved");
  };
  const deleteEntry = async (id: string) => {
    if (!window.confirm("Delete this memory? This cannot be undone.")) return;
    if (configured && user) { const { error } = await getSupabase()!.from("dates").delete().eq("id", id); if (error) { notify(error.message); return; } setDates(old => old.filter(d => d.id !== id)); }
    else persistLocal(dates.filter(d => d.id !== id));
    setModalOpen(false); notify("Memory deleted");
  };
  const openEditor = (entry?: DateEntry) => { setEditing(entry ? structuredClone(entry) : blankEntry()); setModalOpen(true); };

  const visibleDates = useMemo(() => dates.filter(d => [d.title, d.location, d.notes, d.mood].join(" ").toLowerCase().includes(query.toLowerCase())).sort((a, b) => sort === "highest" ? average(b.ratings) - average(a.ratings) : sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)), [dates, query, sort]);
  const avg = dates.length ? dates.reduce((sum, d) => sum + average(d.ratings), 0) / dates.length : 0;

  return <>
    <header className="topbar"><button className="wordmark" onClick={() => setView("home")}>Date Logger</button><nav><button className={view === "home" ? "active" : ""} onClick={() => setView("home")}>Date Logger</button><button className={view === "insights" ? "active" : ""} onClick={() => setView("insights")}>Insights</button></nav><button className="account" onClick={() => user ? getSupabase()!.auth.signOut() : configured ? setAuthOpen(true) : undefined}>{user ? "Sign out" : configured ? "Sign in" : "On device"}</button></header>
    <main>
      {view === "home" ? <>
        <section className="page-head"><div><h1>Date Logger</h1>{dates.length > 0 && <p>{dates.length} saved · {avg.toFixed(1)} average</p>}</div><button className="primary add-button" onClick={() => openEditor()} disabled={configured && !user}>+ Add</button></section>
        {configured && !user && <button className="status-bar" onClick={() => setAuthOpen(true)}>Sign in to view your dates <span>→</span></button>}
        <div className="toolbar"><input type="search" aria-label="Search dates" placeholder="Search" value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="Sort dates" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest</option><option value="highest">Highest rated</option><option value="oldest">Oldest</option></select></div>
        {loading ? <div className="empty-state">Loading…</div> : dates.length === 0 ? <div className="empty-state"><h2>No dates yet</h2>{configured && !user ? <button className="text-button" onClick={() => setAuthOpen(true)}>Sign in</button> : <button className="primary" onClick={() => openEditor()}>Add a date</button>}</div> : visibleDates.length === 0 ? <div className="empty-state">No results</div> : <div className="date-grid">{visibleDates.map(d => <DateCard key={d.id} entry={d} onClick={() => openEditor(d)} />)}</div>}
        {(!configured || user) && <div className="data-actions"><button onClick={() => exportData(dates, notify)}>Export</button><label>Import<input type="file" accept="application/json" onChange={e => importData(e, dates, persistLocal, notify)} /></label><span>{configured ? "Synced" : "On this device"}</span></div>}
      </> : <Insights dates={dates} />}
    </main>
    <nav className="mobile-nav"><button className={view === "home" ? "active" : ""} onClick={() => setView("home")}><span>▣</span>Date Logger</button><button className={view === "insights" ? "active" : ""} onClick={() => setView("insights")}><span>⌁</span>Insights</button></nav>
    {modalOpen && editing && <EntryModal entry={editing} onClose={() => setModalOpen(false)} onSave={saveEntry} onDelete={deleteEntry} />}
    {authOpen && <AuthModal onClose={() => setAuthOpen(false)} notify={notify} />}
    <div className={`toast ${toast ? "show" : ""}`}>{toast}</div>
  </>;
}

function DateCard({ entry, onClick }: { entry: DateEntry, onClick: () => void }) { return <article className="date-card" onClick={onClick}><div className="card-main"><div className="card-meta"><time>{formatDate(entry.date)}</time><span className="score">{average(entry.ratings).toFixed(1)}</span></div><h2>{entry.title}</h2>{entry.location && <p className="location">{entry.location}</p>}{entry.notes && <p className="note">{entry.notes}</p>}<div className="card-tags">{entry.mood && <span>{entry.mood}</span>}<span>View</span></div></div></article> }

function EntryModal({ entry, onClose, onSave, onDelete }: { entry: DateEntry, onClose: () => void, onSave: (d: DateEntry) => void, onDelete: (id: string) => void }) {
  const [form, setForm] = useState(entry); const [locationStatus, setLocationStatus] = useState(""); const set = (key: keyof DateEntry, value: string | Ratings) => setForm(old => ({ ...old, [key]: value }));
  const submit = (e: FormEvent) => { e.preventDefault(); onSave(form) };
  const locate = () => { if (!navigator.geolocation) { setLocationStatus("Location is not supported."); return } setLocationStatus("Finding your location…"); navigator.geolocation.getCurrentPosition(p => { setForm(old => ({ ...old, coords: `${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`, location: `Pinned location (${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)})` })); setLocationStatus("Location pinned. You can replace this with the venue name.") }, () => setLocationStatus("Location permission was not granted."), { enableHighAccuracy: true, timeout: 10000 }) };
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="modal"><div className="sheet-handle" /><div className="modal-head"><h2>{form.id ? "Edit date" : "New date"}</h2><button className="close-btn" onClick={onClose}>×</button></div><form onSubmit={submit}><div className="form-grid"><label>Date<input type="date" required value={form.date} onChange={e => set("date", e.target.value)} /></label><label>Name<input required maxLength={70} placeholder="Dinner downtown" value={form.title} onChange={e => set("title", e.target.value)} /></label></div><label>Location<div className="location-row"><input maxLength={100} placeholder="Optional" value={form.location} onChange={e => set("location", e.target.value)} /><button type="button" className="secondary" onClick={locate}>Use current</button></div><small>{locationStatus}</small></label><label>Notes<textarea rows={3} maxLength={800} placeholder="Optional" value={form.notes} onChange={e => set("notes", e.target.value)} /></label><div className="ratings-head"><span className="label-title">Ratings</span><div className="overall-pill">{average(form.ratings).toFixed(1)}</div></div><div className="rating-list">{FACTORS.map(([key, name]) => <label className="rating-row" key={key}><span>{name}</span><input type="range" min="1" max="10" value={form.ratings[key]} onChange={e => set("ratings", { ...form.ratings, [key]: Number(e.target.value) })} /><output>{form.ratings[key]}</output></label>)}</div><label>Mood<input maxLength={24} placeholder="Optional" value={form.mood} onChange={e => set("mood", e.target.value)} /></label><div className="form-actions">{form.id && <button type="button" className="danger" onClick={() => onDelete(form.id)}>Delete</button>}<span className="spacer" /><button type="button" className="secondary cancel-action" onClick={onClose}>Cancel</button><button className="primary">Save</button></div></form></div></div>;
}

function AuthModal({ onClose, notify }: { onClose: () => void; notify: (s: string) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const supabase = getSupabase()!;
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) { notify(error.message); return }
      notify("Welcome back ♥"); onClose();
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      setBusy(false);
      if (error) { notify(error.message); return }
      if (data.session) { notify("Account created ♥"); onClose() } else setConfirmation(true);
    }
  };
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="modal auth-modal"><button className="close-btn auth-close" onClick={onClose}>×</button>{confirmation ? <><h2>Check your email</h2><p>Confirm {email} once, then sign in.</p></> : <><h2>{mode === "signin" ? "Sign in" : "Create account"}</h2><form onSubmit={submit}><label>Email<input type="email" required autoFocus autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label><label>Password<input type="password" required minLength={6} autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder="At least 6 characters" value={password} onChange={e => setPassword(e.target.value)} /></label><button className="primary full" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button></form><button className="auth-switch" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>{mode === "signin" ? "Create account" : "I have an account"}</button></>}</div></div>
}

function Insights({ dates }: { dates: DateEntry[] }) { if (!dates.length) return <><section className="page-head"><h1>Insights</h1></section><div className="empty-state">No data yet</div></>; const avgs = Object.fromEntries(FACTORS.map(([key]) => [key, dates.reduce((s, d) => s + Number(d.ratings[key] || 0), 0) / dates.length])); return <><section className="page-head"><div><h1>Insights</h1><p>{dates.length} dates</p></div></section><div className="insights-grid"><div className="panel"><h2>Average ratings</h2>{FACTORS.map(([key, name]) => <div className="bar-row" key={key}><span>{name}</span><div className="bar"><i style={{ width: `${avgs[key] * 10}%` }} /></div><b>{avgs[key].toFixed(1)}</b></div>)}</div><div className="panel summary-panel"><span>Overall</span><strong>{(Object.values(avgs).reduce((a, b) => a + b, 0) / FACTORS.length).toFixed(1)}</strong><span>out of 10</span></div></div></> }

function exportData(dates: DateEntry[], notify: (s: string) => void) { const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), dates }, null, 2)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `dates-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href); notify("Backup exported") }
async function importData(e: React.ChangeEvent<HTMLInputElement>, current: DateEntry[], persist: (d: DateEntry[]) => void, notify: (s: string) => void) { try { const file = e.target.files?.[0]; if (!file) return; const data = JSON.parse(await file.text()); if (!Array.isArray(data.dates)) throw new Error(); if (window.confirm(`Import ${data.dates.length} memories? This replaces the ${current.length} currently stored.`)) { persist(data.dates); notify("Backup restored") } } catch { window.alert("That backup file could not be read.") } e.target.value = "" }
