// root.jsx — secondary views + root App (state, tweaks, modals, toast)
const { useState: useStateR, useEffect: useEffectR, useRef: useRefR } = React;

// ---------- Allowlist view ----------
function AllowlistView() {
  const trusted = [
    ["Stripe", "receipts@stripe.com", "Always deliver"],
    ["GitHub", "notifications@github.com", "Always deliver"],
    ["Vercel", "no-reply@vercel.com", "Always deliver"],
    ["Linear", "notifications@linear.app", "Always deliver"],
    ["Mom", "diane.rivera@icloud.com", "Always deliver"],
  ];
  return (
    <div style={{ padding: "22px 28px 40px", maxWidth: 760 }}>
      <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: "-.02em", color: "var(--ink)" }}>Allowlist</h1>
      <p style={{ margin: "5px 0 18px", fontSize: 13.5, color: "var(--ink-soft)" }}>Senders the cull flag will never touch, no matter their score.</p>
      <div style={{ border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", background: "var(--surface)" }}>
        {trusted.map(([name, email, rule], i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", borderBottom: i < trusted.length - 1 ? "1px solid var(--line-faint)" : "none" }}>
            <Avatar name={name} size={34} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{name}</div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)" }}>{email}</div>
            </div>
            <Chip>{rule}</Chip>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Cleared view ----------
function ClearedView({ cleared }) {
  return (
    <div style={{ padding: "22px 28px 40px", maxWidth: 820 }}>
      <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: "-.02em", color: "var(--ink)" }}>Cleared</h1>
      <p style={{ margin: "5px 0 18px", fontSize: 13.5, color: "var(--ink-soft)" }}>
        Messages you've approved for deletion this session. {cleared.length === 0 ? "Nothing yet — approvals will appear here." : ""}
      </p>
      {cleared.length === 0 ? (
        <div style={{ padding: "56px 24px", textAlign: "center", border: "1px dashed var(--line-strong)", borderRadius: 14, color: "var(--ink-faint)", fontSize: 13.5 }}>
          No cleared messages yet.
        </div>
      ) : (
        <div style={{ border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", background: "var(--surface)" }}>
          {cleared.map((e, i) => (
            <div key={e.id + i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: i < cleared.length - 1 ? "1px solid var(--line-faint)" : "none" }}>
              <span style={{ width: 28, height: 28, borderRadius: 8, background: "var(--danger-wash)", color: "var(--danger)", display: "grid", placeItems: "center", flexShrink: 0 }}><I.Trash size={14} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.subject}</div>
                <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)" }}>{e.sender.email}</div>
              </div>
              <Confidence score={e.score} style="badge" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Root App ----------
function App() {
  const AUTO = (typeof location !== "undefined") ? new URLSearchParams(location.search).get("auto") : null;
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [view, setView] = useStateR(AUTO === "cleared" ? "cleared" : "spam");
  const [emails, setEmails] = useStateR(() => buildEmails());
  const [cleared, setCleared] = useStateR([]);
  const [sort, setSort] = useStateR("confidence");
  const [modal, setModal] = useStateR(["integration", "cull", "cron"].includes(AUTO) ? AUTO : null);
  const [ledgerOpen, setLedgerOpen] = useStateR(AUTO === "ledger");
  const [paused, setPaused] = useStateR(false);
  const [toast, setToast] = useStateR(null);
  const toastTimer = useRefR(null);
  const dense = t.density === "compact";

  const pushLedger = (evt) => LedgerBus.push(evt);

  const showToast = (data) => {
    setToast(data);
    // track cleared (deletions only)
    if (data.restore && data.msg.includes("deleted")) setCleared((c) => [...data.restore, ...c]);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5200);
  };
  const undo = () => {
    if (toast && toast.restore) {
      setEmails((es) => {
        const have = new Set(es.map((e) => e.id));
        const back = toast.restore.filter((e) => !have.has(e.id));
        return [...back, ...es];
      });
      setCleared((c) => c.filter((e) => !toast.restore.some((r) => r.id === e.id)));
      pushLedger({ kind: "allow", msg: `Restored ${toast.restore.length} message(s) · undo` });
    }
    clearTimeout(toastTimer.current);
    setToast(null);
  };

  const onOpen = (id) => {
    if (id === "ledger") { setLedgerOpen((o) => !o); return; }
    setModal(id);
  };

  const counts = { spam: emails.length, allow: 5, cleared: cleared.length || null };

  return (
    <div style={{ display: "flex", height: "100vh", width: "100%", overflow: "hidden", background: "var(--canvas)", color: "var(--ink)" }}>
      <ThemeVars accent={t.accent} />
      <Sidebar view={view} setView={setView} counts={counts} onOpen={onOpen} ledgerOpen={ledgerOpen} ledgerLive={ledgerOpen && !paused} />

      <main style={{ flex: 1, minWidth: 0, overflowY: "auto", position: "relative" }}>
        {view === "spam" ? (
          <SpamReview emails={emails} setEmails={setEmails} sort={sort} setSort={setSort} t={t} dense={dense} pushLedger={pushLedger} onToast={showToast} autoConfirm={AUTO === "confirm"} />
        ) : view === "allow" ? (
          <AllowlistView />
        ) : (
          <ClearedView cleared={cleared} />
        )}
      </main>

      <Ledger open={ledgerOpen} onClose={() => setLedgerOpen(false)} paused={paused} setPaused={setPaused} />

      {/* setup modals */}
      {modal === "integration" ? <IntegrationModal onClose={() => setModal(null)} onToast={showToast} /> : null}
      {modal === "cull" ? <CullFlagModal onClose={() => setModal(null)} onToast={showToast} /> : null}
      {modal === "cron" ? <CronModal onClose={() => setModal(null)} onToast={showToast} /> : null}

      <Toast toast={toast} onUndo={undo} />

      {/* Tweaks */}
      <TweaksPanel>
        <TweakSection label="Theme" />
        <TweakColor label="Accent" value={t.accent} options={ACCENTS} onChange={(v) => setTweak("accent", v)} />
        <TweakSection label="Density & layout" />
        <TweakRadio label="Row density" value={t.density} options={["comfortable", "compact"]} onChange={(v) => setTweak("density", v)} />
        <TweakToggle label="Sender avatars" value={t.showAvatars} onChange={(v) => setTweak("showAvatars", v)} />
        <TweakSection label="Confidence display" />
        <TweakRadio label="Style" value={t.confidenceStyle} options={["bar", "badge", "dots"]} onChange={(v) => setTweak("confidenceStyle", v)} />
      </TweaksPanel>
    </div>
  );
}

Object.assign(window, { App, AllowlistView, ClearedView });
