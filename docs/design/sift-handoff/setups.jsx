// setups.jsx — the four configuration modals
const { useState: useStateS } = React;

// 1. Setup Email Integration -------------------------------------------------
function IntegrationModal({ onClose, onToast }) {
  const providers = [
    { id: "gmail", name: "Gmail / Google Workspace", note: "OAuth · read + trash scope", connected: true },
    { id: "outlook", name: "Outlook / Microsoft 365", note: "OAuth · Mail.ReadWrite", connected: false },
    { id: "imap", name: "Generic IMAP", note: "Host, port, app password", connected: false },
  ];
  const [active, setActive] = useStateS("gmail");
  return (
    <Modal title="Setup Email Integration" subtitle="Connect a mailbox so triage can read and act on messages." icon={I.Plug} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { onToast({ msg: "Integration saved · Gmail connected" }); onClose(); }}>Save connection</Button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
        {providers.map((p) => (
          <button key={p.id} onClick={() => setActive(p.id)} style={{
            display: "flex", alignItems: "center", gap: 12, textAlign: "left", cursor: "pointer",
            padding: "12px 13px", borderRadius: 11, fontFamily: "inherit",
            border: "1.5px solid " + (active === p.id ? "var(--accent)" : "var(--line)"),
            background: active === p.id ? "var(--accent-wash)" : "var(--surface)",
          }}>
            <span style={{ width: 34, height: 34, borderRadius: 9, display: "grid", placeItems: "center", background: "var(--chip)", color: "var(--ink-soft)" }}><I.Mail size={17} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{p.name}</span>
              <span style={{ display: "block", fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)", marginTop: 2 }}>{p.note}</span>
            </span>
            {p.connected ? <Chip>Connected</Chip> : <span style={{ width: 18, height: 18, borderRadius: 99, border: "1.5px solid var(--line-strong)" }} />}
          </button>
        ))}
      </div>
      <Field label="Active account">
        <input style={inputStyle} defaultValue="alex.rivera@gmail.com" />
      </Field>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 1 }}><Field label="Sync window"><select style={inputStyle} defaultValue="30"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></Field></div>
        <div style={{ flex: 1 }}><Field label="Action scope"><select style={inputStyle} defaultValue="trash"><option value="label">Label only</option><option value="trash">Move to trash</option><option value="delete">Permanent delete</option></select></Field></div>
      </div>
    </Modal>
  );
}

// 2. Setup Email Cull Flag ---------------------------------------------------
function CullFlagModal({ onClose, onToast }) {
  const [threshold, setThreshold] = useStateS(85);
  const [rules, setRules] = useStateS({ tld: true, phishing: true, attach: false, bulk: false, foreign: true });
  const toggle = (k) => setRules((r) => ({ ...r, [k]: !r[k] }));
  const ruleList = [
    ["tld", "High-risk TLDs", ".biz · .ru · .shop · .dating"],
    ["phishing", "Credential phishing patterns", "login lures, spoofed brands"],
    ["foreign", "Mismatched / foreign reply-to", "sender ≠ reply path"],
    ["attach", "Suspicious attachments", ".exe · .scr · macro docs"],
    ["bulk", "Unsubscribed bulk mail", "gray-mail, marketing blasts"],
  ];
  return (
    <Modal title="Setup Email Cull Flag" subtitle="Define what gets flagged for the deletion review queue." icon={I.Flag} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { onToast({ msg: "Cull flag updated · threshold " + threshold + "%" }); onClose(); }}>Save flag</Button></>}>
      <Field label={"Confidence threshold · " + threshold + "%"} hint="Messages scoring at or above this land in the review queue. Below it, they stay in the inbox.">
        <input type="range" min="50" max="99" value={threshold} onChange={(e) => setThreshold(+e.target.value)} style={{ width: "100%", accentColor: "var(--accent)" }} />
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-faint)", marginTop: 2 }}><span>50 · lenient</span><span>99 · strict</span></div>
      </Field>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)", margin: "6px 0 8px" }}>Signals that raise the flag</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {ruleList.map(([k, title, note]) => (
          <button key={k} onClick={() => toggle(k)} style={{
            display: "flex", alignItems: "center", gap: 11, textAlign: "left", cursor: "pointer",
            padding: "10px 12px", borderRadius: 10, fontFamily: "inherit",
            border: "1px solid " + (rules[k] ? "var(--accent-line)" : "var(--line)"),
            background: rules[k] ? "var(--accent-wash)" : "var(--surface)",
          }}>
            <Check checked={rules[k]} onChange={() => toggle(k)} size={17} />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{title}</span>
              <span style={{ display: "block", fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-faint)", marginTop: 1 }}>{note}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

// 3. Set Personal Scheduled cron jobs ---------------------------------------
function CronModal({ onClose, onToast }) {
  const presets = [
    ["*/15 * * * *", "Every 15 minutes", "near real-time"],
    ["0 * * * *", "Hourly, on the hour", "balanced"],
    ["0 7,19 * * *", "Twice daily · 07:00 & 19:00", "low noise"],
    ["0 8 * * 1", "Weekly · Mondays 08:00", "digest"],
  ];
  const [sel, setSel] = useStateS(1);
  return (
    <Modal title="Set Personal Scheduled cron jobs" subtitle="Choose when triage sweeps your mailbox automatically." icon={I.Clock} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { onToast({ msg: "Schedule saved · " + presets[sel][1] }); onClose(); }}>Save schedule</Button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
        {presets.map((p, i) => (
          <button key={i} onClick={() => setSel(i)} style={{
            display: "flex", alignItems: "center", gap: 13, textAlign: "left", cursor: "pointer",
            padding: "12px 14px", borderRadius: 11, fontFamily: "inherit",
            border: "1.5px solid " + (sel === i ? "var(--accent)" : "var(--line)"),
            background: sel === i ? "var(--accent-wash)" : "var(--surface)",
          }}>
            <span style={{ width: 16, height: 16, borderRadius: 99, border: "5px solid " + (sel === i ? "var(--accent)" : "var(--line-strong)"), background: "var(--surface)", flexShrink: 0, transition: "border-color .12s" }} />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{p[1]}</span>
              <span style={{ fontFamily: "var(--mono)", fontSize: 11.5, color: "var(--accent)", marginTop: 3, display: "inline-block" }}>{p[0]}</span>
            </span>
            <Chip>{p[2]}</Chip>
          </button>
        ))}
      </div>
      <Field label="Custom expression" hint="Standard 5-field cron · runs in your local timezone (America/Los_Angeles).">
        <input style={{ ...inputStyle, fontFamily: "var(--mono)" }} defaultValue={presets[sel][0]} key={sel} />
      </Field>
      <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "var(--ink)", cursor: "pointer" }}>
        <Check checked={true} onChange={() => {}} size={17} /> Pause schedule while I'm reviewing manually
      </label>
    </Modal>
  );
}

Object.assign(window, { IntegrationModal, CullFlagModal, CronModal });
