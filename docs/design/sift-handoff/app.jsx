// app.jsx — main email triage dashboard
const { useState: useStateA, useEffect: useEffectA, useMemo, useRef: useRefA } = React;

// ---------- Tweak defaults ----------
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accent": "#dd5a3f",
  "density": "comfortable",
  "confidenceStyle": "bar",
  "showAvatars": true,
  "zebra": false
}/*EDITMODE-END*/;

const ACCENTS = ["#dd5a3f", "#3f63dd", "#1f9268", "#7a52d8", "#1b1916"];

// ---------- Theme injector ----------
function ThemeVars({ accent }) {
  const css = `:root{
    --canvas:#f7f5f1; --surface:#ffffff;
    --ink:#211d18; --ink-soft:#6c6357; --ink-faint:#9d9488;
    --line:#ece8e0; --line-faint:#f3f0ea; --line-strong:#dcd6cb; --chip:#f3f1eb; --track:#ebe8e1;
    --mono:'JetBrains Mono',ui-monospace,monospace;
    --accent:${accent};
    --accent-ink:#ffffff;
    --accent-wash:color-mix(in oklab, ${accent} 9%, #fff);
    --accent-line:color-mix(in oklab, ${accent} 26%, #fff);
    --safe:#1f9268; --safe-wash:color-mix(in oklab,#1f9268 10%,#fff);
    --danger:#d23f2c; --danger-ink:#fff;
    --danger-text:color-mix(in oklab,#d23f2c 78%,#2a0d07);
    --danger-wash:color-mix(in oklab,#d23f2c 8%,#fff);
    --danger-line:color-mix(in oklab,#d23f2c 24%,#fff);
  }`;
  return <style>{css}</style>;
}

// ---------- Sidebar ----------
function Sidebar({ view, setView, counts, onOpen, ledgerOpen, ledgerLive }) {
  const nav = [
    ["spam", "Spam Review", I.Shield, counts.spam],
    ["allow", "Allowlist", I.Check, counts.allow],
    ["cleared", "Cleared", I.Archive, counts.cleared],
  ];
  const setup = [
    ["integration", "Setup Email Integration", I.Plug],
    ["cull", "Setup Email Cull Flag", I.Flag],
    ["cron", "Set Personal Scheduled cron jobs", I.Clock],
  ];
  return (
    <aside style={{
      width: 256, flexShrink: 0, borderRight: "1px solid var(--line)", background: "var(--surface)",
      display: "flex", flexDirection: "column", height: "100%",
    }}>
      {/* brand */}
      <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "18px 18px 16px" }}>
        <span style={{ width: 34, height: 34, borderRadius: 10, background: "var(--accent)", color: "var(--accent-ink)", display: "grid", placeItems: "center", boxShadow: "0 2px 6px -1px color-mix(in oklab,var(--accent) 50%,transparent)" }}>
          <I.Shield size={19} />
        </span>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: "-.02em", color: "var(--ink)" }}>SIFT</div>
          <div style={{ fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".01em", lineHeight: 1.35, marginTop: 1 }}>Spam Identification<br />& Filtering Tool</div>
        </div>
      </div>

      {/* primary nav */}
      <nav style={{ padding: "4px 10px", display: "flex", flexDirection: "column", gap: 2 }}>
        {nav.map(([id, label, Ic, count]) => {
          const active = view === id;
          return (
            <button key={id} onClick={() => setView(id)} style={navBtn(active)}>
              <Ic size={17} /> <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
              {count != null ? <span style={{ fontFamily: "var(--mono)", fontSize: 11, fontWeight: 600, padding: "1px 7px", borderRadius: 99, background: active ? "var(--accent)" : "var(--chip)", color: active ? "var(--accent-ink)" : "var(--ink-faint)" }}>{count}</span> : null}
            </button>
          );
        })}
      </nav>

      <div style={{ padding: "16px 22px 7px", fontFamily: "var(--mono)", fontSize: 10, fontWeight: 700, letterSpacing: ".14em", color: "var(--ink-faint)" }}>SETUP</div>
      <nav style={{ padding: "0 10px", display: "flex", flexDirection: "column", gap: 2 }}>
        {setup.map(([id, label, Ic]) => (
          <button key={id} onClick={() => onOpen(id)} style={navBtn(false)}>
            <Ic size={17} /> <span style={{ flex: 1, textAlign: "left", fontWeight: 500 }}>{label}</span>
          </button>
        ))}
        {/* SSE ledger toggle */}
        <button onClick={() => onOpen("ledger")} style={{ ...navBtn(ledgerOpen), marginTop: 2 }}>
          <I.Activity size={17} />
          <span style={{ flex: 1, textAlign: "left", fontWeight: 500 }}>Email-triage SSE ledger</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 9, fontWeight: 700, letterSpacing: ".06em", color: ledgerLive ? "var(--safe)" : "var(--ink-faint)" }}>
            <span style={{ position: "relative", width: 6, height: 6 }}>
              <span style={{ position: "absolute", inset: 0, borderRadius: 99, background: ledgerLive ? "var(--safe)" : "var(--ink-faint)" }} />
              {ledgerLive ? <span style={{ position: "absolute", inset: 0, borderRadius: 99, background: "var(--safe)", animation: "ping 1.6s ease-out infinite" }} /> : null}
            </span>
            {ledgerLive ? "LIVE" : "OFF"}
          </span>
        </button>
      </nav>

      <div style={{ marginTop: "auto", padding: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 11px", borderRadius: 11, background: "var(--canvas)", border: "1px solid var(--line)" }}>
          <Avatar name="Alex Rivera" size={32} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>alex.rivera@gmail.com</div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--safe)", fontWeight: 600 }}>
              <span style={{ width: 6, height: 6, borderRadius: 99, background: "var(--safe)" }} /> connected
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
function navBtn(active) {
  return {
    display: "flex", alignItems: "center", gap: 11, width: "100%", padding: "8px 11px",
    borderRadius: 9, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 13,
    fontWeight: active ? 600 : 500,
    color: active ? "var(--ink)" : "var(--ink-soft)",
    background: active ? "var(--accent-wash)" : "transparent",
    transition: "background .12s, color .12s",
  };
}

// ---------- Spam queue row ----------
function Row({ email, onSelect, onDelete, onKeep, t, dense }) {
  const [hover, setHover] = useStateA(false);
  const pad = dense ? "9px 16px" : "13px 16px";
  return (
    <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onClick={() => onSelect(email.id, !email.selected)}
      style={{
        display: "grid",
        gridTemplateColumns: `26px ${t.showAvatars ? "auto " : ""}minmax(0,1.5fr) minmax(0,2fr) auto auto`,
        alignItems: "center", gap: 14, padding: pad, cursor: "pointer",
        background: email.selected ? "var(--accent-wash)" : hover ? "var(--canvas)" : "var(--surface)",
        borderBottom: "1px solid var(--line-faint)",
        transition: "background .1s",
      }}>
      <Check checked={email.selected} onChange={(v) => onSelect(email.id, v)} />
      {t.showAvatars ? <Avatar name={email.sender.name} size={dense ? 30 : 36} /> : null}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{email.sender.name}</div>
        <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{email.sender.email}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginBottom: dense ? 0 : 5 }}>{email.subject}</div>
        {!dense ? (
          <div style={{ display: "flex", gap: 6 }}>
            {email.reasons.map((r, i) => <Chip key={i} tone={i === 0 ? "hot" : "neutral"}>{r}</Chip>)}
          </div>
        ) : null}
      </div>
      <div style={{ justifySelf: "start" }}><Confidence score={email.score} style={t.confidenceStyle} /></div>
      <div style={{ position: "relative", justifySelf: "end", minWidth: 92, display: "flex", justifyContent: "flex-end" }}>
        {hover ? (
          <div style={{ display: "flex", gap: 6 }} onClick={(e) => e.stopPropagation()}>
            <button title="Keep" onClick={() => onKeep(email.id)} style={rowAct("safe")}><I.Check size={15} /></button>
            <button title="Delete now" onClick={() => onDelete(email.id)} style={rowAct("danger")}><I.Trash size={15} /></button>
          </div>
        ) : (
          <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
            <div style={{ fontSize: 12, color: "var(--ink-soft)" }}>{email.time}</div>
            <div style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-faint)", marginTop: 2 }}>{email.size}</div>
          </div>
        )}
      </div>
    </div>
  );
}
function rowAct(kind) {
  const map = {
    safe: { color: "var(--safe)", border: "var(--safe)" },
    danger: { color: "var(--danger)", border: "var(--danger-line)" },
  };
  return {
    width: 30, height: 30, borderRadius: 8, display: "grid", placeItems: "center", cursor: "pointer",
    background: "var(--surface)", border: "1px solid " + map[kind].border, color: map[kind].color,
  };
}

// ---------- Confirm-deletion modal (step 2) ----------
function ConfirmModal({ emails, onClose, onConfirm }) {
  const reclaim = emails.reduce((a, e) => a + parseFloat(e.size), 0);
  return (
    <Modal title={`Permanently delete ${emails.length} message${emails.length === 1 ? "" : "s"}?`}
      subtitle="This empties them from the mailbox. Allowlisted senders are never touched." icon={I.Trash} onClose={onClose} width={520}
      footer={<><Button variant="ghost" onClick={onClose}>Keep reviewing</Button><Button variant="danger" icon={I.Trash} onClick={onConfirm}>Delete {emails.length} permanently</Button></>}>
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[["Messages", emails.length], ["Top score", Math.max(...emails.map((e) => e.score)) + "%"], ["Senders", new Set(emails.map((e) => e.sender.domain)).size]].map(([k, v], i) => (
          <div key={i} style={{ flex: 1, padding: "11px 13px", borderRadius: 11, background: "var(--canvas)", border: "1px solid var(--line)" }}>
            <div style={{ fontFamily: "var(--mono)", fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>{v}</div>
            <div style={{ fontSize: 11.5, color: "var(--ink-faint)", marginTop: 2 }}>{k}</div>
          </div>
        ))}
      </div>
      <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 11 }}>
        {emails.map((e, i) => (
          <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderBottom: i < emails.length - 1 ? "1px solid var(--line-faint)" : "none" }}>
            <span style={{ width: 6, height: 6, borderRadius: 99, background: scoreColor(e.score), flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.subject}</span>
            <span style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)", flexShrink: 0 }}>{e.sender.domain}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---------- Spam Review view ----------
function SpamReview({ emails, setEmails, sort, setSort, t, dense, pushLedger, onToast, autoConfirm }) {
  const [confirming, setConfirming] = useStateA(!!autoConfirm);
  const lastDeleted = useRefA(null);

  const sorted = useMemo(() => {
    const arr = [...emails];
    if (sort === "confidence") arr.sort((a, b) => b.score - a.score);
    else arr.sort((a, b) => a.sender.name.localeCompare(b.sender.name));
    return arr;
  }, [emails, sort]);

  const selected = emails.filter((e) => e.selected);
  const allSel = emails.length > 0 && selected.length === emails.length;
  const someSel = selected.length > 0 && !allSel;

  const select = (id, v) => setEmails((es) => es.map((e) => e.id === id ? { ...e, selected: v } : e));
  const selectAll = (v) => setEmails((es) => es.map((e) => ({ ...e, selected: v })));

  const removeIds = (ids, logKind, logVerb) => {
    const removed = emails.filter((e) => ids.includes(e.id));
    lastDeleted.current = removed;
    setEmails((es) => es.filter((e) => !ids.includes(e.id)));
    removed.forEach((e) => pushLedger({ kind: logKind, msg: `${logVerb} ${e.id} · ${e.sender.domain}` }));
  };

  const deleteOne = (id) => { removeIds([id], "cull", "Culled"); onToast({ msg: "1 message deleted", undo: true, restore: lastDeleted.current }); };
  const keepOne = (id) => {
    const e = emails.find((x) => x.id === id);
    setEmails((es) => es.filter((x) => x.id !== id));
    pushLedger({ kind: "allow", msg: `Kept ${id} · ${e.sender.domain} skipped` });
    onToast({ msg: "Moved back to inbox", undo: true, restore: [e] });
  };
  const confirmDelete = () => {
    const ids = selected.map((e) => e.id);
    removeIds(ids, "cull", "Culled");
    onToast({ msg: `${ids.length} messages deleted`, undo: true, restore: lastDeleted.current });
    setConfirming(false);
  };

  const totalSize = selected.reduce((a, e) => a + parseFloat(e.size), 0);

  return (
    <>
      {/* page header */}
      <div style={{ padding: "22px 28px 0" }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: "-.02em", color: "var(--ink)" }}>Spam Review</h1>
            <p style={{ margin: "5px 0 0", fontSize: 13.5, color: "var(--ink-soft)" }}>
              <strong style={{ color: "var(--ink)", fontWeight: 600 }}>{emails.length}</strong> messages flagged for deletion · awaiting your approval
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontFamily: "var(--mono)", fontSize: 11.5, color: "var(--ink-faint)", marginRight: 2 }}>sort</span>
            <Seg value={sort} onChange={setSort} options={[["confidence", "Confidence"], ["sender", "Sender"]]} />
          </div>
        </div>
      </div>

      {/* bulk action bar */}
      <div style={{ padding: "16px 28px 0" }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 14, padding: "11px 14px 11px 16px",
          borderRadius: 13, border: "1px solid var(--line)",
          background: selected.length ? "var(--accent-wash)" : "var(--surface)",
          boxShadow: "0 1px 2px rgba(33,29,24,.03)", transition: "background .15s",
        }}>
          <Check checked={allSel} indeterminate={someSel} onChange={selectAll} />
          <div style={{ fontSize: 13, color: "var(--ink)" }}>
            {selected.length ? (
              <><strong style={{ fontWeight: 700 }}>{selected.length}</strong> selected · <span style={{ fontFamily: "var(--mono)", color: "var(--ink-soft)" }}>{totalSize.toFixed(0)} KB</span> to reclaim</>
            ) : (
              <span style={{ color: "var(--ink-soft)" }}>Select messages to approve for deletion</span>
            )}
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 9 }}>
            <Button variant="ghost" size="sm" disabled={!selected.length} onClick={() => selectAll(false)} style={{ opacity: selected.length ? 1 : .4 }}>Clear</Button>
            <Button variant="default" size="sm" icon={I.Check} disabled={!selected.length}
              onClick={() => { const ids = selected.map((e) => e.id); setEmails((es) => es.filter((e) => !ids.includes(e.id))); selected.forEach((e) => pushLedger({ kind: "allow", msg: `Kept ${e.id} · ${e.sender.domain} skipped` })); onToast({ msg: `${ids.length} kept in inbox`, undo: true, restore: selected }); }}
              style={{ opacity: selected.length ? 1 : .5 }}>Keep</Button>
            <Button variant="danger" size="sm" icon={I.Trash} disabled={!selected.length}
              onClick={() => setConfirming(true)} style={{ opacity: selected.length ? 1 : .5 }}>
              Approve deletion{selected.length ? ` (${selected.length})` : ""}
            </Button>
          </div>
        </div>
      </div>

      {/* list */}
      <div style={{ padding: "16px 28px 40px" }}>
        {emails.length === 0 ? (
          <EmptyQueue />
        ) : (
          <div style={{ border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", background: "var(--surface)", boxShadow: "0 1px 2px rgba(33,29,24,.03)" }}>
            {sorted.map((e) => (
              <Row key={e.id} email={e} onSelect={select} onDelete={deleteOne} onKeep={keepOne} t={t} dense={dense} />
            ))}
          </div>
        )}
      </div>

      {confirming ? <ConfirmModal emails={selected} onClose={() => setConfirming(false)} onConfirm={confirmDelete} /> : null}
    </>
  );
}

function EmptyQueue() {
  return (
    <div style={{ padding: "64px 24px", textAlign: "center", border: "1px dashed var(--line-strong)", borderRadius: 14, background: "var(--surface)" }}>
      <div style={{ width: 52, height: 52, borderRadius: 14, background: "var(--safe-wash)", color: "var(--safe)", display: "grid", placeItems: "center", margin: "0 auto 14px" }}><I.Check size={26} stroke={2.4} /></div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>Queue clear</div>
      <div style={{ fontSize: 13.5, color: "var(--ink-soft)", marginTop: 5 }}>No messages awaiting approval. The next scheduled sweep will refill this list.</div>
    </div>
  );
}

// segmented control
function Seg({ value, onChange, options }) {
  return (
    <div style={{ display: "inline-flex", padding: 3, gap: 2, background: "var(--chip)", borderRadius: 9, border: "1px solid var(--line)" }}>
      {options.map(([v, label]) => (
        <button key={v} onClick={() => onChange(v)} style={{
          fontFamily: "inherit", fontSize: 12.5, fontWeight: 600, padding: "5px 12px", borderRadius: 7, cursor: "pointer", border: "none",
          background: value === v ? "var(--surface)" : "transparent",
          color: value === v ? "var(--ink)" : "var(--ink-soft)",
          boxShadow: value === v ? "0 1px 2px rgba(33,29,24,.08)" : "none", transition: "all .12s",
        }}>{label}</button>
      ))}
    </div>
  );
}

Object.assign(window, { Sidebar, SpamReview, Seg, ThemeVars, ACCENTS, TWEAK_DEFAULTS });
