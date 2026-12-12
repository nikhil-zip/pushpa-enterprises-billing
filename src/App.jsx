import React, { useState, useEffect, useMemo } from "react";
import { createClient } from "@supabase/supabase-js";
import { Plus, Trash2, FileText, RotateCcw, Download, Printer, Search, LogOut, Cloud, Copy, Pencil, X, Save, Eye, EyeOff, LayoutDashboard, Settings as SettingsIcon, Clock3, Menu } from "lucide-react";
import { amountInWords, lineAmount, money } from "./invoice-calculations.js";
import { makeInvoicePdf } from "./invoice-pdf.js";

const COMPANY = { name: "PUSHPA ENTERPRISES", address: "Mohanapur, Padari Bazar, Gorakhpur, Uttar Pradesh - 273014", phone: "7985971200", gstin: "09QEOPS0689F1ZG" };
const supabase = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY) : null;
const today = () => new Date().toLocaleDateString("en-CA");
const blankItem = () => ({ description: "", size: "", qty: "1", unit: "Pcs", rate: "" });
function InvoicePaper({ invoiceNo, date, clientName, clientAddress, items, total }) {
  return <article className="invoice-paper" id="invoice-paper">
    <h2 className="invoice-title">INVOICE</h2><h3>{COMPANY.name}</h3><p>{COMPANY.address}</p><p>Mob. No.: {COMPANY.phone}</p><p>GSTIN: {COMPANY.gstin}</p>
    <div className="paper-rule" /><div className="paper-meta"><span><b>Invoice No.:</b> {invoiceNo || "Connect database"}</span><span><b>Date:</b> {date ? new Date(`${date}T00:00:00`).toLocaleDateString("en-IN") : "—"}</span></div>
    <div className="customer-block"><b>Bill To:</b><br />{clientName || "Customer name"}{clientAddress && <><br />{clientAddress}</>}</div>
    <table className="invoice-table"><thead><tr><th>S.No.</th><th>Description of Goods</th><th>Size</th><th>Qty.</th><th>Rate ({"\u20B9"})</th><th>Amount ({"\u20B9"})</th></tr></thead><tbody>{items.map((it, i) => <tr key={i}><td>{i + 1}</td><td>{it.description || "\u2014"}</td><td>{it.size || "\u2014"}</td><td>{it.qty} {it.unit}</td><td>{money(it.rate)}</td><td>{money(lineAmount(it.qty, it.rate))}</td></tr>)}</tbody><tfoot><tr><td colSpan="5">TOTAL</td><td>{"\u20B9"} {money(total)}</td></tr></tfoot></table>
    <div className="amount-words"><b>Total Amount:</b> {"\u20B9"} {money(total)}<br /><b>Amount in Words:</b> {amountInWords(total)}</div><div className="signatory"><b>For {COMPANY.name}</b><span>Authorized Signatory</span><span>(Sign &amp; Stamp)</span></div>
  </article>;
}

function InvoiceList({ invoices, onView, onEdit, onDownload, onDuplicate, onDelete }) {
  const actions = inv => <div className="invoice-actions">
    <button className="icon-button" title="View invoice" aria-label={`View ${inv.invoice_no}`} onClick={() => onView(inv)}><Eye size={18} /></button>
    <button className="icon-button" title="Edit invoice" aria-label={`Edit ${inv.invoice_no}`} onClick={() => onEdit(inv)}><Pencil size={18} /></button>
    <button className="icon-button" title="Download PDF" aria-label={`Download ${inv.invoice_no}`} onClick={() => onDownload(inv)}><Download size={18} /></button>
    <button className="icon-button" title="Duplicate invoice" aria-label={`Duplicate ${inv.invoice_no}`} onClick={() => onDuplicate(inv)}><Copy size={18} /></button>
    <button className="icon-button danger" title="Delete invoice" aria-label={`Delete ${inv.invoice_no}`} onClick={() => onDelete(inv)}><Trash2 size={18} /></button>
  </div>;
  return <>
    <div className="desktop-invoice-table"><table className="list-table"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Total</th><th>Actions</th></tr></thead>
      <tbody>{invoices.map(inv => <tr key={inv.id}><td><b>{inv.invoice_no}</b></td><td>{new Date(`${inv.invoice_date}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{inv.customer_name}</td><td>₹ {money(inv.total)}</td><td>{actions(inv)}</td></tr>)}
        {!invoices.length && <tr><td colSpan="5" className="empty">No invoices found.</td></tr>}</tbody>
    </table></div>
    <div className="mobile-invoice-cards">{invoices.map(inv => <article className="invoice-card" key={inv.id}>
      <div className="invoice-card-head"><b>{inv.invoice_no}</b><span>{new Date(`${inv.invoice_date}T00:00:00`).toLocaleDateString("en-IN")}</span></div>
      <strong className="invoice-card-customer">{inv.customer_name}</strong>
      <div className="invoice-card-foot"><b>₹ {money(inv.total)}</b>{actions(inv)}</div>
    </article>)}{!invoices.length && <p className="empty">No invoices found.</p>}</div>
  </>;
}

async function googleToken() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID; if (!clientId) throw new Error("Set VITE_GOOGLE_CLIENT_ID to enable Google Drive uploads.");
  if (!window.google?.accounts?.oauth2) await new Promise((resolve, reject) => { const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
  return new Promise((resolve, reject) => { const tokenClient = window.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: "https://www.googleapis.com/auth/drive.file", callback: r => r.error ? reject(new Error(r.error_description || r.error)) : resolve(r.access_token) }); tokenClient.requestAccessToken(); });
}
async function uploadDrive(blob, filename, token, existingId, persistDriveId) {
  const headers = { Authorization: `Bearer ${token}` }; const q = encodeURIComponent("name='Pushpa Enterprises' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  let res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, { headers }); if (!res.ok) throw new Error(`Drive folder lookup failed (${res.status}).`); let data = await res.json(); let parent = data.files?.[0]?.id;
  if (!parent) { res = await fetch("https://www.googleapis.com/drive/v3/files", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Pushpa Enterprises", mimeType: "application/vnd.google-apps.folder" }) }); if (!res.ok) throw new Error(`Drive folder creation failed (${res.status}).`); parent = (await res.json()).id; }
  const q2 = encodeURIComponent(`name='Invoices' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`); res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q2}&fields=files(id,name)`, { headers }); if (!res.ok) throw new Error(`Drive subfolder lookup failed (${res.status}).`); data = await res.json(); let folder = data.files?.[0]?.id;
  if (!folder) { res = await fetch("https://www.googleapis.com/drive/v3/files", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Invoices", mimeType: "application/vnd.google-apps.folder", parents: [parent] }) }); if (!res.ok) throw new Error(`Drive subfolder creation failed (${res.status}).`); folder = (await res.json()).id; }
  let fileId = existingId;
  if (!fileId) {
    res = await fetch("https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive", { headers });
    if (!res.ok) throw new Error(`Drive could not reserve an upload ID (${res.status}).`);
    fileId = (await res.json()).ids?.[0];
    if (!fileId) throw new Error("Drive did not return an upload ID.");
    fileId = await persistDriveId(fileId);
    if (!fileId) throw new Error("The invoice record did not reserve a Drive upload ID.");
  }
  res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,webViewLink`, { headers });
  if (res.ok) {
    res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,webViewLink`, { method: "PATCH", headers: { ...headers, "Content-Type": "application/pdf" }, body: blob });
  } else if (res.status === 404) {
    const body = new FormData(); body.append("metadata", new Blob([JSON.stringify({ id: fileId, name: filename, parents: [folder], mimeType: "application/pdf" })], { type: "application/json" })); body.append("file", blob);
    res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", { method: "POST", headers, body });
    if (res.status === 409) res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,webViewLink`, { method: "PATCH", headers: { ...headers, "Content-Type": "application/pdf" }, body: blob });
  } else throw new Error(`Drive file check failed (${res.status}).`);
  if (!res.ok) throw new Error(`Drive upload failed (${res.status}). Please retry; no success was recorded.`); return await res.json();
}

export default function App() {
  const [session, setSession] = useState(null); const [authReady, setAuthReady] = useState(false); const [ownerAccess, setOwnerAccess] = useState(null);
  const [authBusy, setAuthBusy] = useState(false); const [authError, setAuthError] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [showPassword, setShowPassword] = useState(false);
  const [page, setPage] = useState("dashboard"); const [invoices, setInvoices] = useState([]); const [invoiceLoading, setInvoiceLoading] = useState(false); const [invoiceNo, setInvoiceNo] = useState(""); const [editingId, setEditingId] = useState(null); const [driveToken, setDriveToken] = useState(""); const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [date, setDate] = useState(today()); const [clientName, setClientName] = useState(""); const [clientAddress, setClientAddress] = useState(""); const [items, setItems] = useState([blankItem()]); const [query, setQuery] = useState(""); const [dateFilter, setDateFilter] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const total = useMemo(() => items.reduce((sum, it) => sum + lineAmount(it.qty, it.rate), 0), [items]);
  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(`Could not restore your session: ${error.message}`);
      setSession(data?.session || null); setAuthReady(true);
    }).catch(error => { if (active) { setAuthError(`Could not restore your session: ${error.message}`); setAuthReady(true); } });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setOwnerAccess(null); setInvoices([]); setSession(nextSession); setAuthReady(true);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!supabase || !session) { setOwnerAccess(false); setInvoices([]); return; }
    let active = true; setOwnerAccess(null); setInvoices([]); setInvoiceLoading(true);
    (async () => {
      const { data: allowed, error: accessError } = await supabase.rpc("is_billing_owner", { p_user: session.user.id });
      if (!active) return;
      if (accessError || allowed !== true) {
        setOwnerAccess(false); setInvoiceLoading(false);
        if (accessError) setAuthError(`Could not verify the admin account: ${accessError.message}`);
        return;
      }
      setOwnerAccess(true);
      const { data, error } = await supabase.from("invoices").select("*, invoice_items(*)").order("created_at", { ascending: false });
      if (!active) return;
      if (error) setNotice(`Could not load invoices: ${error.message}`); else setInvoices(data || []);
      setInvoiceLoading(false);
    })().catch(error => { if (active) { setOwnerAccess(false); setInvoiceLoading(false); setAuthError(`Could not verify the admin account: ${error.message}`); } });
    return () => { active = false; };
  }, [session]);
  async function loadInvoices() {
    if (!supabase || !session || ownerAccess !== true) return;
    setInvoiceLoading(true); const { data, error } = await supabase.from("invoices").select("*, invoice_items(*)").order("created_at", { ascending: false });
    if (error) setNotice(`Could not load invoices: ${error.message}`); else setInvoices(data || []); setInvoiceLoading(false);
  }
  async function auth() {
    if (!supabase) return;
    setAuthBusy(true); setAuthError("");
    try { const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password }); if (error) setAuthError(error.message); }
    catch (error) { setAuthError(`Sign in failed: ${error.message}`); }
    finally { setAuthBusy(false); }
  }
  function fresh() { setInvoiceNo(""); setEditingId(null); setDate(today()); setClientName(""); setClientAddress(""); setItems([blankItem()]); setPage("editor"); setNotice(""); }
  function edit(inv) { setInvoiceNo(inv.invoice_no); setEditingId(inv.id); setDate(inv.invoice_date); setClientName(inv.customer_name || ""); setClientAddress(inv.customer_address || ""); setItems((inv.invoice_items || []).map(x => ({ description: x.description || "", size: x.size || "", qty: String(x.quantity), unit: x.unit || "Pcs", rate: String(x.rate) }))); setPage("editor"); }
  function view(inv) { edit(inv); setPage("view"); }
  function downloadSaved(inv) { const pdf = makeInvoicePdf({ invoice_no: inv.invoice_no, date: inv.invoice_date, customer_name: inv.customer_name, customer_address: inv.customer_address, items: (inv.invoice_items || []).map(x => ({ description: x.description, size: x.size, qty: x.quantity, unit: x.unit, rate: x.rate })), total: inv.total }, COMPANY); pdf.save(`${inv.invoice_no.replaceAll("/", "-")}.pdf`); }
  function draft() { return { invoice_no: invoiceNo || "DRAFT", date, customer_name: clientName, customer_address: clientAddress, items, total }; }
  async function saveInvoice() {
    if (!supabase || !session) return setNotice("Configure Supabase and sign in to save invoices and assign a permanent serial number.");
    if (!clientName.trim()) return setNotice("Enter a customer name before saving.");
    setBusy(true); setNotice("");
    const payload = { p_invoice_id: editingId, p_invoice_date: date, p_customer_name: clientName.trim(), p_customer_address: clientAddress.trim(), p_items: items.map(i => ({ description: i.description, size: i.size, quantity: Number(i.qty || 0), unit: i.unit, rate: Number(i.rate || 0) })) };
    const { data, error } = await supabase.rpc("save_invoice", payload);
    if (error) setNotice(`Invoice was not saved: ${error.message}`); else {
      setInvoiceNo(data.invoice_no); setEditingId(data.id); setNotice(`Saved ${data.invoice_no}.`);
      if (driveToken) {
        try { const pdf = makeInvoicePdf({ invoice_no: data.invoice_no, date, customer_name: clientName, customer_address: clientAddress, items, total }, COMPANY); const filename = `${data.invoice_no.replaceAll("/", "-")}-${(clientName || "invoice").replace(/[^\w-]+/g, "-")}.pdf`; const previousId = editingId ? invoices.find(x => x.id === editingId)?.drive_file_id : null; const persistId = async id => { const { data: savedId, error: idError } = await supabase.rpc("set_invoice_drive_file", { p_invoice_id: data.id, p_drive_file_id: id, p_drive_url: null }); if (idError) throw new Error(`Could not safely prepare Drive upload: ${idError.message}`); return savedId; }; const uploaded = await uploadDrive(pdf.output("blob"), filename, driveToken, previousId, persistId); const { data: linkedId, error: linkError } = await supabase.rpc("set_invoice_drive_file", { p_invoice_id: data.id, p_drive_file_id: uploaded.id, p_drive_url: uploaded.webViewLink || null }); if (linkError || linkedId !== uploaded.id) throw new Error(`PDF uploaded, but its Drive link could not be saved${linkError ? `: ${linkError.message}` : "."}`); setNotice(`Saved ${data.invoice_no} and uploaded its PDF to Drive.`); }
        catch (e) { setNotice(`Saved ${data.invoice_no}, but Drive upload failed: ${e.message}. Use Retry Drive upload.`); }
      }
      await loadInvoices();
    }
    setBusy(false);
  }
  async function connectDrive() { setBusy(true); try { const token = await googleToken(); setDriveToken(token); setNotice("Google Drive connected for this session. New invoice saves will upload their PDFs automatically."); } catch (e) { setNotice(`Google Drive connection failed: ${e.message}`); } finally { setBusy(false); } }
  async function removeInvoice(inv) { if (!window.confirm(`Delete ${inv.invoice_no}? This cannot be undone.`)) return; const { data, error } = await supabase.rpc("delete_invoice", { p_invoice_id: inv.id }); setNotice(error ? `Delete failed: ${error.message}` : data ? `${inv.invoice_no} deleted.` : "Invoice was not found."); if (!error && data) loadInvoices(); }
  async function duplicate(inv) { edit(inv); setInvoiceNo(""); setEditingId(null); setNotice("Duplicate ready. Save it to assign the next serial number."); }
  async function download(upload = false) {
    const inv = draft(); const pdf = makeInvoicePdf(inv, COMPANY); const filename = `${inv.invoice_no.replaceAll("/", "-")}-${(clientName || "invoice").replace(/[^\w-]+/g, "-")}.pdf`; const blob = pdf.output("blob");
    if (upload) { setBusy(true); setNotice("Uploading to Drive…"); try { if (!editingId) throw new Error("Save this invoice first so the PDF is tied to a permanent invoice record."); const token = driveToken || await googleToken(); if (!driveToken) setDriveToken(token); const existingId = invoices.find(x => x.id === editingId)?.drive_file_id; const persistId = async id => { const { data: savedId, error } = await supabase.rpc("set_invoice_drive_file", { p_invoice_id: editingId, p_drive_file_id: id, p_drive_url: null }); if (error) throw new Error(`Could not safely prepare Drive upload: ${error.message}`); return savedId; }; const result = await uploadDrive(blob, filename, token, existingId, persistId); const { data: linkedId, error } = await supabase.rpc("set_invoice_drive_file", { p_invoice_id: editingId, p_drive_file_id: result.id, p_drive_url: result.webViewLink || null }); if (error || linkedId !== result.id) throw new Error(`Uploaded to Drive, but invoice record was not updated${error ? `: ${error.message}` : "."}`); setNotice("PDF uploaded to Google Drive."); await loadInvoices(); } catch (e) { setNotice(e.message); } finally { setBusy(false); } return; }
    pdf.save(filename);
  }
  async function share() { const pdf = makeInvoicePdf(draft(), COMPANY); const file = new File([pdf.output("blob")], `${(invoiceNo || "Pushpa-Invoice").replaceAll("/", "-")}.pdf`, { type: "application/pdf" }); if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) { try { await navigator.share({ files: [file], title: `Invoice ${invoiceNo || "Draft"}` }); } catch (e) { if (e.name !== "AbortError") setNotice(`Share failed: ${e.message}`); } } else { await download(false); setNotice("PDF downloaded. Attach it in WhatsApp or another sharing app."); } }
  const filtered = invoices.filter(i => `${i.invoice_no} ${i.customer_name} ${i.invoice_date}`.toLowerCase().includes(query.toLowerCase()) && (!dateFilter || i.invoice_date === dateFilter));
  const totalBilled = invoices.reduce((s, i) => s + Number(i.total || 0), 0);
  const navigation = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "editor", label: "Create Invoice", icon: Plus, action: fresh },
    { id: "history", label: "Invoice History", icon: Clock3 },
    { id: "settings", label: "Settings", icon: SettingsIcon },
  ];
  function navigate(to) { setPage(to); setMobileNavOpen(false); setNotice(""); }
  function signOut() { setDriveToken(""); setOwnerAccess(false); setInvoices([]); supabase?.auth.signOut(); }
  function invoiceFilters() { return <div className="history-filters"><label className="search"><Search size={17} /><input placeholder="Search invoice, customer or date" value={query} onChange={e => setQuery(e.target.value)} /></label><label className="date-search">Date<input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} /></label></div>; }
  const listProps = { invoices: filtered, onView: view, onEdit: edit, onDownload: downloadSaved, onDuplicate: duplicate, onDelete: removeInvoice };

  if (!authReady || (session && ownerAccess === null)) return <main className="auth-page"><section className="auth-card auth-loading"><div className="brand-mark">PE</div><h1>Pushpa Enterprises</h1><p>Verifying secure admin access…</p><span className="loading-dot" aria-label="Loading" /></section></main>;
  if (session && ownerAccess === false) return <main className="auth-page"><section className="auth-card"><div className="brand-mark">PE</div><p className="eyebrow">ADMIN ACCESS</p><h1>Pushpa Enterprises</h1>{authError ? <div className="setup-alert" role="alert"><b>Could not verify billing owner access.</b><br />{authError}</div> : <div className="setup-alert" role="alert">This account is not registered as the billing owner. Invoice access is blocked.</div>}<button className="primary full-btn" onClick={signOut}>Sign out</button></section></main>;
  if (!session) return <main className="auth-page"><form className="auth-card" onSubmit={e => { e.preventDefault(); auth(); }}>
    <div className="brand-mark">PE</div><p className="eyebrow">ADMIN ACCESS</p><h1>Pushpa Enterprises</h1><p>Sign in to manage billing and invoices.</p>
    {!supabase && <div className="setup-alert" role="alert"><b>Supabase configuration required</b><br />Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env.local</code>, apply <code>supabase/schema.sql</code>, then restart the app. No local or fake login is available.</div>}
    <label>Email<input type="email" name="email" autoComplete="username" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} required disabled={!supabase} /></label>
    <label>Password<span className="password-field"><input type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} minLength="6" required disabled={!supabase} /><button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? "Hide password" : "Show password"} disabled={!supabase}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button></span></label>
    {authError && <p className="notice" role="alert">{authError}</p>}
    <button className="primary full-btn" disabled={authBusy || !supabase}>{authBusy ? "Signing in…" : "Sign in"}</button>
  </form></main>;

  return <div className="app-layout">
    <aside className="sidebar" aria-label="Main navigation"><div className="sidebar-brand"><div className="brand-mark">PE</div><div><b>Pushpa Enterprises</b><span>Billing</span></div></div>
      <nav>{navigation.map(({ id, label, icon: Icon, action }) => <button key={id} className={`nav-link ${page === id ? "active" : ""}`} onClick={action || (() => navigate(id))}><Icon size={19} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-footer"><span>Admin</span><small>{session.user?.email}</small></div>
    </aside>
    <main className="app-shell app-content">
      <header className="topbar"><button className="mobile-menu" aria-label="Open navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(v => !v)}><Menu size={22} /></button><div className="topbar-brand"><div className="brand-mark">PE</div><div><strong>Pushpa Enterprises</strong><span>Billing workspace</span></div></div><button className="secondary new-button" onClick={fresh}><Plus size={17} /> New invoice</button><button className="icon-button logout" aria-label="Sign out" onClick={signOut}><LogOut size={19} /></button></header>
      {mobileNavOpen && <div className="mobile-nav-backdrop" onClick={() => setMobileNavOpen(false)} />}
      {mobileNavOpen && <nav className="mobile-nav-panel" aria-label="Mobile navigation">{navigation.map(({ id, label, icon: Icon, action }) => <button key={id} className="nav-link" onClick={action || (() => navigate(id))}><Icon size={20} />{label}</button>)}<button className="nav-link" onClick={signOut}><LogOut size={20} />Sign out</button></nav>}
      {notice && <div className="notice-bar" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={18} /></button></div>}
      {page === "dashboard" && <><section className="page-heading"><div><p className="eyebrow">OVERVIEW</p><h1>Dashboard</h1><p className="muted">Your billing activity at a glance.</p></div><button className="primary" onClick={fresh}><Plus size={18} /> Create Invoice</button></section>
        <div className="stats"><div><span>Total invoices</span><b>{invoiceLoading ? "…" : invoices.length}</b></div><div><span>Total billing amount</span><b>{invoiceLoading ? "…" : `₹ ${money(totalBilled)}`}</b></div><div><span>Google Drive</span><b className="drive-state">{driveToken ? "Connected" : import.meta.env.VITE_GOOGLE_CLIENT_ID ? "Not connected" : "Not configured"}</b></div></div>
        <section className="list-panel"><div className="list-heading"><div><h2>Recent invoices</h2><p className="muted">Latest saved billing records.</p></div><button className="secondary history-shortcut" onClick={() => navigate("history")}>Invoice History</button></div>{invoiceLoading ? <p className="empty">Loading invoices…</p> : <InvoiceList {...listProps} invoices={filtered.slice(0, 5)} />}</section>
      </>}
      {page === "history" && <><section className="page-heading"><div><p className="eyebrow">RECORDS</p><h1>Invoice History</h1><p className="muted">Find, view and manage saved invoices.</p></div><button className="primary" onClick={fresh}><Plus size={18} /> Create Invoice</button></section><section className="list-panel"><div className="list-heading history-heading"><h2>All invoices</h2>{invoiceFilters()}</div>{invoiceLoading ? <p className="empty">Loading invoices…</p> : <InvoiceList {...listProps} />}</section></>}
      {page === "settings" && <><section className="page-heading"><div><p className="eyebrow">PREFERENCES</p><h1>Settings</h1><p className="muted">Manage your account and connected services.</p></div></section><section className="settings-grid">
        <article className="settings-card"><div className="section-title"><LogOut size={19} /><h2>Admin account</h2></div><p>Signed in as</p><b className="settings-value">{session.user?.email}</b><button className="secondary" onClick={signOut}>Sign out</button></article>
        <article className="settings-card"><div className="section-title"><Cloud size={20} /><h2>Google Drive</h2></div><p>Invoice PDFs are uploaded after saving when your Drive session is connected.</p><div className="connection-status"><span className={`status-dot ${driveToken ? "online" : ""}`} />{driveToken ? "Connected for this session" : import.meta.env.VITE_GOOGLE_CLIENT_ID ? "Not connected" : "OAuth client ID required"}</div>{driveToken ? <button className="secondary" onClick={() => { setDriveToken(""); setNotice("Google Drive disconnected for this session."); }}>Disconnect Drive</button> : <button className="primary" disabled={busy || !import.meta.env.VITE_GOOGLE_CLIENT_ID} onClick={connectDrive}><Cloud size={18} /> Connect Google Drive</button>}{!import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="integration-note">Configure <code>VITE_GOOGLE_CLIENT_ID</code> to connect your account.</p>}</article>
      </section></>}
      {page === "view" && <><section className="page-heading"><div><p className="eyebrow">SAVED RECORD</p><h1>{invoiceNo}</h1><p className="muted">Invoice view.</p></div><button className="secondary" onClick={() => navigate("history")}>Back to history</button></section><div className="view-actions"><button className="secondary" onClick={() => edit(invoices.find(x => x.id === editingId) || { invoice_no: invoiceNo, invoice_date: date, customer_name: clientName, customer_address: clientAddress, invoice_items: items })}><Pencil size={17} /> Edit</button><button className="secondary" onClick={() => download(false)}><Download size={17} /> Download PDF</button><button className="secondary" onClick={() => window.print()}><Printer size={17} /> Print</button><button className="secondary" onClick={share}>Share PDF</button></div><section className="preview-panel"><div className="preview-toolbar"><div><b>Invoice preview</b><span>A4 portrait</span></div></div><InvoicePaper invoiceNo={invoiceNo} date={date} clientName={clientName} clientAddress={clientAddress} items={items} total={total} /></section></>}
      {page === "editor" && <><section className="page-heading"><div><p className="eyebrow">INVOICE GENERATOR</p><h1>{editingId ? `Edit ${invoiceNo}` : "Create invoice"}</h1><p className="muted">Enter details, then save to reserve a permanent invoice number.</p></div><div className="serial-chip"><span>INVOICE NUMBER</span><b>{invoiceNo || "Assigned on save"}</b></div></section>
        <div className="workspace"><section className="form-panel"><div className="section-title"><FileText size={19} /><h2>Invoice details</h2></div><div className="form-grid"><label>Invoice number<input value={invoiceNo || "Assigned when saved"} readOnly /></label><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label className="full">Client / customer name<input autoComplete="name" value={clientName} onChange={e => setClientName(e.target.value)} placeholder="Enter customer name" /></label><label className="full">Client address <span className="optional">(optional)</span><input autoComplete="street-address" value={clientAddress} onChange={e => setClientAddress(e.target.value)} placeholder="Enter customer address" /></label></div>
          <div className="products-heading"><div><h2>Products / goods</h2><p className="muted">Add one row for each product.</p></div><button className="primary small" onClick={() => setItems(old => [...old, blankItem()])}><Plus size={18} /> Add product</button></div>
          <div className="items-list">{items.map((item, index) => <div className="item-card" key={index}><div className="item-top"><b>Product {index + 1}</b><button className="icon-button remove-product" onClick={() => setItems(old => old.filter((_, i) => i !== index))} aria-label={`Remove product ${index + 1}`} disabled={items.length === 1}><Trash2 size={18} /><span>Remove</span></button></div><div className="item-grid"><label className="wide">Description<input value={item.description} onChange={e => setItems(old => old.map((x, i) => i === index ? { ...x, description: e.target.value } : x))} placeholder="Product description" /></label><label>Size<input value={item.size} onChange={e => setItems(old => old.map((x, i) => i === index ? { ...x, size: e.target.value } : x))} placeholder="8 × 4 ft" /></label><label>Quantity<input type="number" inputMode="decimal" min="0" step="0.001" value={item.qty} onChange={e => setItems(old => old.map((x, i) => i === index ? { ...x, qty: e.target.value } : x))} /></label><label>Unit<input list="units" value={item.unit} onChange={e => setItems(old => old.map((x, i) => i === index ? { ...x, unit: e.target.value } : x))} /><datalist id="units"><option value="Pcs" /><option value="Kg" /><option value="Mtr" /><option value="Box" /><option value="Set" /></datalist></label><label>Rate (₹)<input type="number" inputMode="decimal" min="0" step="0.01" value={item.rate} onChange={e => setItems(old => old.map((x, i) => i === index ? { ...x, rate: e.target.value } : x))} placeholder="0.00" /></label></div><div className="line-total">Amount <strong>₹ {money(lineAmount(item.qty, item.rate))}</strong></div></div>)}</div>
          <div className="total-strip"><span>Grand total</span><b>₹ {money(total)}</b></div>
          <div className="button-row editor-actions"><button className="primary" onClick={saveInvoice} disabled={busy || ownerAccess !== true}><Save size={18} />{busy ? "Saving…" : editingId ? "Save changes" : "Save invoice"}</button><button className="secondary" onClick={() => download(false)}><Download size={18} /> Download PDF</button><button className="secondary" onClick={() => window.print()}><Printer size={18} /> Print</button><button className="secondary" onClick={share}>Share PDF</button><button className="secondary" onClick={connectDrive} disabled={busy || !import.meta.env.VITE_GOOGLE_CLIENT_ID}><Cloud size={18} />{driveToken ? "Drive connected" : "Connect Drive"}</button><button className="secondary" onClick={() => download(true)} disabled={busy || !driveToken}><RotateCcw size={18} /> Retry Drive upload</button><button className="link-button" onClick={() => navigate("history")}>Back to invoices</button></div>
          {!import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="integration-note">Drive uploads need <code>VITE_GOOGLE_CLIENT_ID</code>. Connect once per session; saved invoices then upload automatically.</p>}
        </section><section className="preview-panel"><div className="preview-toolbar"><div><b>Live preview</b><span>Document layout</span></div><span className="preview-label">A4 · PORTRAIT</span></div><InvoicePaper invoiceNo={invoiceNo} date={date} clientName={clientName} clientAddress={clientAddress} items={items} total={total} /></section></div>
      </>}
      <footer>Pushpa Enterprises Billing</footer>
    </main>
    <nav className="mobile-bottom-nav" aria-label="Quick navigation">{navigation.map(({ id, label, icon: Icon, action }) => <button key={id} className={page === id ? "active" : ""} onClick={action || (() => navigate(id))}><Icon size={20} /><span>{label === "Invoice History" ? "History" : label.replace(" Invoice", "")}</span></button>)}</nav>
  </div>;
}
