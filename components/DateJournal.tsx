"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Ratings = Record<string, number>;
type DateEntry = { id: string; date: string; title: string; location: string; coords: string; notes: string; mood: string; ratings: Ratings; updatedAt: string };
const FACTORS = [["conversation","Conversation","💬"],["intimacy","Intimacy","♡"],["food","Food","🍝"],["drinks","Drinks","🍷"],["fun","Fun","✦"],["setting","Setting","⌖"]] as const;
const STORE_KEY = "us-lately-dates-v1";
const blankRatings = () => Object.fromEntries(FACTORS.map(([key]) => [key, 8]));
const blankEntry = (): DateEntry => ({ id: "", date: new Date().toISOString().slice(0,10), title: "", location: "", coords: "", notes: "", mood: "", ratings: blankRatings(), updatedAt: "" });
const average = (ratings: Ratings) => Object.values(ratings).reduce((sum, n) => sum + Number(n), 0) / Math.max(Object.values(ratings).length, 1);
const formatDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export default function DateJournal() {
  const [dates, setDates] = useState<DateEntry[]>([]);
  const [view, setView] = useState<"home"|"insights">("home");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [editing, setEditing] = useState<DateEntry|null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<User|null>(null);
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
    setModalOpen(false); notify(entry.id ? "Memory updated" : "Memory saved ♥");
  };
  const deleteEntry = async (id: string) => {
    if (!window.confirm("Delete this memory? This cannot be undone.")) return;
    if (configured && user) { const { error } = await getSupabase()!.from("dates").delete().eq("id", id); if (error) { notify(error.message); return; } setDates(old => old.filter(d => d.id !== id)); }
    else persistLocal(dates.filter(d => d.id !== id));
    setModalOpen(false); notify("Memory deleted");
  };
  const openEditor = (entry?: DateEntry) => { setEditing(entry ? structuredClone(entry) : blankEntry()); setModalOpen(true); };

  const visibleDates = useMemo(() => dates.filter(d => [d.title,d.location,d.notes,d.mood].join(" ").toLowerCase().includes(query.toLowerCase())).sort((a,b) => sort === "highest" ? average(b.ratings)-average(a.ratings) : sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)), [dates,query,sort]);
  const avg = dates.length ? dates.reduce((sum,d) => sum + average(d.ratings),0)/dates.length : 0;
  const best = [...dates].sort((a,b) => average(b.ratings)-average(a.ratings))[0];

  return <>
    <div className="ambient one"/><div className="ambient two"/>
    <header className="topbar"><button className="brand" onClick={() => setView("home")}><span className="brand-mark">♥</span><span>Us, Lately</span></button><nav><button className={view==="home"?"active":""} onClick={() => setView("home")}>Journal</button><button className={view==="insights"?"active":""} onClick={() => setView("insights")}>Insights</button></nav><button className={`account ${user?"signed":""}`} onClick={() => user ? getSupabase()!.auth.signOut() : setAuthOpen(true)}>{user ? "Sign out" : configured ? "Sign in" : "Local mode"}</button></header>
    <main>
      {view === "home" ? <>
        <section className="hero"><div><p className="eyebrow">OUR LITTLE ARCHIVE</p><h1>The best nights deserve<br/><em>to be remembered.</em></h1><p className="hero-copy">Keep the places, feelings, and tiny details that made each date yours.</p></div><button className="primary" onClick={() => openEditor()} disabled={configured&&!user}><span>＋</span> Log a new date</button></section>
        {configured&&!user && <button className="sync-banner" onClick={() => setAuthOpen(true)}>☁ Sign in with email to access your private cloud journal <span>Continue →</span></button>}
        {!configured && <div className="sync-banner local">◉ Local mode — your entries stay in this browser. <span>Configure Supabase for cloud sync.</span></div>}
        <section className="stats"><div className="stat"><span>Dates remembered</span><strong>{dates.length}</strong><small>♥</small></div><div className="stat"><span>Average rating</span><strong>{avg?avg.toFixed(1):"—"}</strong><small>/ 10</small></div><div className="stat"><span>Favorite so far</span><strong className="favorite">{best?.title||"Waiting for it…"}</strong></div><div className="stat"><span>Months of memories</span><strong>{new Set(dates.map(d=>d.date.slice(0,7))).size}</strong><small>and counting</small></div></section>
        <div className="section-heading"><div><p className="eyebrow">THE STORY SO FAR</p><h2>Recent dates</h2></div><div className="filters"><input type="search" placeholder="Search memories…" value={query} onChange={e=>setQuery(e.target.value)}/><select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="highest">Highest rated</option><option value="oldest">Oldest first</option></select></div></div>
        {loading ? <div className="empty-state"><p>Opening your journal…</p></div> : dates.length===0 ? <div className="empty-state"><div className="empty-icon">♡</div><h3>Your story starts here</h3><p>{configured&&!user?"Sign in to open your private journal.":"Log your first date and keep the little details close."}</p>{(!configured||user)&&<button className="primary" onClick={()=>openEditor()}>Log our first date</button>}</div> : <div className="date-grid">{visibleDates.map((d,i)=><DateCard key={d.id} entry={d} index={i} onClick={()=>openEditor(d)}/>)}</div>}
      </> : <Insights dates={dates}/>} 
    </main>
    <footer><div><span className="brand-mark">♥</span> Made for the two of you.</div><div className="footer-actions">{(!configured||user)&&<><button onClick={()=>exportData(dates,notify)}>Export backup</button><label>Import backup<input type="file" accept="application/json" onChange={e=>importData(e,dates,persistLocal,notify)}/></label></>}<span>{configured?(user?"Synced privately with Supabase":"Private cloud ready"):"Stored privately on this device"}</span></div></footer>
    {modalOpen&&editing&&<EntryModal entry={editing} onClose={()=>setModalOpen(false)} onSave={saveEntry} onDelete={deleteEntry}/>} 
    {authOpen&&<AuthModal onClose={()=>setAuthOpen(false)} notify={notify}/>} 
    <div className={`toast ${toast?"show":""}`}>{toast}</div>
  </>;
}

function DateCard({entry,index,onClick}:{entry:DateEntry,index:number,onClick:()=>void}) { const top=Object.entries(entry.ratings).sort((a,b)=>b[1]-a[1])[0]; const factor=FACTORS.find(([k])=>k===top?.[0]); return <article className="date-card" onClick={onClick}><div className={`card-top gradient-${index%4}`}><span className="date-badge">{formatDate(entry.date)}</span><span className="score">{average(entry.ratings).toFixed(1)}</span></div><div className="card-body"><h3>{entry.title}</h3><div className="location">{entry.location?`⌖ ${entry.location}`:"A location kept between you"}</div><p className="note">{entry.notes||"A memory worth keeping."}</p><div className="card-foot"><span className="mood">{entry.mood||"memorable"}</span><span className="mini-ratings">{factor&&`${factor[2]} ${factor[1]} ${top[1]}`}</span></div></div></article> }

function EntryModal({entry,onClose,onSave,onDelete}:{entry:DateEntry,onClose:()=>void,onSave:(d:DateEntry)=>void,onDelete:(id:string)=>void}) {
  const [form,setForm]=useState(entry); const [locationStatus,setLocationStatus]=useState(""); const set=(key:keyof DateEntry,value:string|Ratings)=>setForm(old=>({...old,[key]:value}));
  const submit=(e:FormEvent)=>{e.preventDefault();onSave(form)};
  const locate=()=>{if(!navigator.geolocation){setLocationStatus("Location is not supported.");return}setLocationStatus("Finding your location…");navigator.geolocation.getCurrentPosition(p=>{setForm(old=>({...old,coords:`${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`,location:`Pinned location (${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)})`}));setLocationStatus("Location pinned. You can replace this with the venue name.")},()=>setLocationStatus("Location permission was not granted."),{enableHighAccuracy:true,timeout:10000})};
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="modal"><div className="modal-head"><div><p className="eyebrow">ADD TO YOUR STORY</p><h2>{form.id?"Edit this memory":"How was the date?"}</h2></div><button className="close-btn" onClick={onClose}>×</button></div><form onSubmit={submit}><div className="form-grid"><label>Date<input type="date" required value={form.date} onChange={e=>set("date",e.target.value)}/></label><label>Title<input required maxLength={70} placeholder="The pasta place downtown" value={form.title} onChange={e=>set("title",e.target.value)}/></label></div><label>Location<div className="location-row"><input maxLength={100} placeholder="Where did you go?" value={form.location} onChange={e=>set("location",e.target.value)}/><button type="button" className="secondary" onClick={locate}>⌖ Use my location</button></div><small>{locationStatus}</small></label><label>What do you want to remember?<textarea rows={4} maxLength={800} placeholder="That joke, the rainy walk home, the dessert you shared…" value={form.notes} onChange={e=>set("notes",e.target.value)}/></label><div className="ratings-head"><div><span className="label-title">Rate the ingredients</span><small>1 = could be better · 10 = perfect</small></div><div className="overall-pill">Overall <b>{average(form.ratings).toFixed(1)}</b></div></div><div className="rating-list">{FACTORS.map(([key,name,emoji])=><label className="rating-row" key={key}><span>{emoji} {name}</span><input type="range" min="1" max="10" value={form.ratings[key]} onChange={e=>set("ratings",{...form.ratings,[key]:Number(e.target.value)})}/><output>{form.ratings[key]}</output></label>)}</div><label>One word for the night<input maxLength={24} placeholder="Cozy, electric, silly…" value={form.mood} onChange={e=>set("mood",e.target.value)}/></label><div className="form-actions">{form.id&&<button type="button" className="danger" onClick={()=>onDelete(form.id)}>Delete</button>}<span className="spacer"/><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save this memory</button></div></form></div></div>;
}

function AuthModal({onClose,notify}:{onClose:()=>void;notify:(s:string)=>void}) {
  const [mode,setMode]=useState<"signin"|"signup">("signin");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false);
  const [confirmation,setConfirmation]=useState(false);
  const submit=async(e:FormEvent)=>{
    e.preventDefault();
    setBusy(true);
    const supabase=getSupabase()!;
    if(mode==="signin"){
      const {error}=await supabase.auth.signInWithPassword({email,password});
      setBusy(false);
      if(error){notify(error.message);return}
      notify("Welcome back ♥");onClose();
    }else{
      const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}});
      setBusy(false);
      if(error){notify(error.message);return}
      if(data.session){notify("Account created ♥");onClose()}else setConfirmation(true);
    }
  };
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="modal auth-modal"><button className="close-btn auth-close" onClick={onClose}>×</button><div className="auth-heart">♥</div><p className="eyebrow">YOUR PRIVATE JOURNAL</p>{confirmation?<><h2>Confirm your email once</h2><p>We sent a confirmation to <b>{email}</b>. After that, sign in with your password and this device will remember you.</p></>:<><h2>{mode==="signin"?"Welcome back":"Create your journal"}</h2><p>{mode==="signin"?"Sign in once and you'll stay signed in on this device.":"Choose a password for your private date journal."}</p><form onSubmit={submit}><label>Email address<input type="email" required autoFocus autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required minLength={6} autoComplete={mode==="signin"?"current-password":"new-password"} placeholder="At least 6 characters" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary full" disabled={busy}>{busy?"One moment…":mode==="signin"?"Sign in":"Create account"}</button></form><button className="auth-switch" onClick={()=>setMode(mode==="signin"?"signup":"signin")}>{mode==="signin"?"New here? Create an account":"Already have an account? Sign in"}</button></>}</div></div>
}

function Insights({dates}:{dates:DateEntry[]}) { if(!dates.length)return <section className="insights-hero"><p className="eyebrow">YOUR CHEMISTRY, IN NUMBERS</p><h1>A lovely little <em>pattern.</em></h1><div className="empty-state"><div className="empty-icon">♡</div><h3>Insights grow with your story</h3><p>Once you log a date, your patterns will appear here.</p></div></section>; const avgs=Object.fromEntries(FACTORS.map(([key])=>[key,dates.reduce((s,d)=>s+Number(d.ratings[key]||0),0)/dates.length]));const strongest=Object.entries(avgs).sort((a,b)=>b[1]-a[1])[0];const label=FACTORS.find(([k])=>k===strongest[0])!;return <><section className="insights-hero"><p className="eyebrow">YOUR CHEMISTRY, IN NUMBERS</p><h1>A lovely little <em>pattern.</em></h1><p>Private insights from the moments you&apos;ve saved.</p></section><div className="insights-grid"><div className="panel"><h3>Your date-night recipe</h3>{FACTORS.map(([key,name,emoji])=><div className="bar-row" key={key}><span>{emoji} {name}</span><div className="bar"><i style={{width:`${avgs[key]*10}%`}}/></div><b>{avgs[key].toFixed(1)}</b></div>)}</div><div className="panel highlight"><p className="eyebrow">YOUR SWEET SPOT</p><strong>{label[2]} {strongest[1].toFixed(1)}</strong><h3>{label[1]} is your magic ingredient</h3><p>It&apos;s the highest-rated part of your dates. Whatever you&apos;re doing there, keep it close.</p></div></div></> }

function exportData(dates:DateEntry[],notify:(s:string)=>void){const blob=new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),dates},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`us-lately-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(a.href);notify("Backup exported")}
async function importData(e:React.ChangeEvent<HTMLInputElement>,current:DateEntry[],persist:(d:DateEntry[])=>void,notify:(s:string)=>void){try{const file=e.target.files?.[0];if(!file)return;const data=JSON.parse(await file.text());if(!Array.isArray(data.dates))throw new Error();if(window.confirm(`Import ${data.dates.length} memories? This replaces the ${current.length} currently stored.`)){persist(data.dates);notify("Backup restored")}}catch{window.alert("That backup file could not be read.")}e.target.value=""}
