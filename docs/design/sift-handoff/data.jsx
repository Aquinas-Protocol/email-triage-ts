// data.jsx — sample data for the email triage dashboard
// Exported to window at end of file.

const SENDERS = [
  { name: "Prize Notification Centre", email: "rewards@luck-winner-claim.net", domain: "luck-winner-claim.net" },
  { name: "SecureBank Alerts", email: "no-reply@secure-bank-verify.co", domain: "secure-bank-verify.co" },
  { name: "Dr. Amani Okonkwo", email: "dr.okonkwo@intl-transfer-fund.org", domain: "intl-transfer-fund.org" },
  { name: "Pharmacy Express", email: "deals@bluepill-savings.ru", domain: "bluepill-savings.ru" },
  { name: "LinkedIn Premium", email: "invitations@linkedin-careers.io", domain: "linkedin-careers.io" },
  { name: "Crypto Returns Group", email: "vip@daily-btc-doubler.biz", domain: "daily-btc-doubler.biz" },
  { name: "IT Helpdesk", email: "support@account-reverify-now.com", domain: "account-reverify-now.com" },
  { name: "Amazon Gift Team", email: "fulfilment@amzn-giftcard-reward.shop", domain: "amzn-giftcard-reward.shop" },
  { name: "Singles Near You", email: "match@meet-tonight-local.dating", domain: "meet-tonight-local.dating" },
  { name: "Tax Refund Office", email: "refunds@gov-tax-rebate-claim.org", domain: "gov-tax-rebate-claim.org" },
  { name: "Warranty Services", email: "alert@auto-warranty-final.us", domain: "auto-warranty-final.us" },
  { name: "Investment Advisory", email: "broker@stock-tips-insider.io", domain: "stock-tips-insider.io" },
  { name: "Package Courier", email: "delivery@parcel-redelivery-fee.co", domain: "parcel-redelivery-fee.co" },
  { name: "Newsletter Digest", email: "weekly@unsub-marketing-blast.net", domain: "unsub-marketing-blast.net" },
];

const SUBJECTS = [
  "🎉 You've been selected — claim your $1,000 reward today",
  "Unusual sign-in detected. Verify your identity within 24h",
  "Confidential business proposal — urgent reply needed",
  "Your prescription is ready · 80% off this week only",
  "You appeared in 9 searches this week — upgrade to see who",
  "Earn 3.5% daily — limited VIP slots remaining",
  "[Action Required] Your mailbox storage is full",
  "Your $500 gift card is reserved — confirm to release",
  "5 new matches are waiting near you 💕",
  "HMRC: you are eligible for a tax rebate of £284.50",
  "FINAL NOTICE: Your vehicle warranty is about to expire",
  "Insider alert: this penny stock could 10x by Friday",
  "Redelivery failed — pay £1.45 to reschedule your parcel",
  "Weekly deals you don't want to miss — unsubscribe below",
];

const REASONS = [
  ["Spoofed domain", "Urgency language"],
  ["Credential phishing", "Mismatched sender"],
  ["Advance-fee scam", "Foreign reply-to"],
  ["Pharma spam", "Bulk mailer"],
  ["Impersonation", "Suspicious link"],
  ["Investment scam", "High-risk TLD"],
  ["Phishing", "Spoofed brand"],
  ["Gift-card scam", "Lookalike domain"],
  ["Adult spam", "Tracking pixels"],
  ["Government impersonation", "Phishing form"],
  ["Robocall follow-up", "Urgency language"],
  ["Pump-and-dump", "Unsolicited"],
  ["Smishing bridge", "Payment lure"],
  ["Gray-mail", "Bulk mailer"],
];

const TIMES = [
  "2m ago", "11m ago", "26m ago", "40m ago", "1h ago", "1h ago",
  "2h ago", "3h ago", "3h ago", "5h ago", "6h ago", "8h ago",
  "Yesterday", "Yesterday",
];

const SIZES = ["44 KB", "12 KB", "8 KB", "62 KB", "9 KB", "21 KB", "5 KB", "18 KB", "73 KB", "6 KB", "14 KB", "11 KB", "33 KB", "240 KB"];

// Confidence scores (0-100) — how sure the model is it's spam
const SCORES = [99, 97, 94, 92, 73, 96, 88, 91, 84, 90, 68, 86, 79, 54];

function buildEmails() {
  return SENDERS.map((s, i) => ({
    id: "msg_" + (1000 + i),
    sender: s,
    subject: SUBJECTS[i],
    reasons: REASONS[i],
    time: TIMES[i],
    size: SIZES[i],
    score: SCORES[i],
    selected: SCORES[i] >= 85, // pre-select the high-confidence ones
  }));
}

// Seed events for the SSE ledger (newest pushed on top at runtime)
const SEED_EVENTS = [
  { kind: "scan", msg: "Scanned inbox · 14 candidates flagged for review", ago: 4 },
  { kind: "flag", msg: "Flagged msg_1005 · confidence 96% · investment scam", ago: 9 },
  { kind: "rule", msg: "Cull flag matched: high-risk TLD (.biz)", ago: 9 },
  { kind: "allow", msg: "Allowlisted sender accounts@stripe.com", ago: 22 },
  { kind: "scan", msg: "Scheduled sweep completed in 1.8s", ago: 41 },
];

// Streaming events the simulated SSE source will emit over time
const STREAM_TEMPLATES = [
  { kind: "scan", msg: "Heartbeat · connection alive" },
  { kind: "flag", msg: "Flagged {id} · confidence {score}% · {reason}" },
  { kind: "rule", msg: "Cull flag matched: {reason}" },
  { kind: "scan", msg: "Re-scored {id} · {score}% spam likelihood" },
  { kind: "allow", msg: "Sender {domain} added to review watchlist" },
  { kind: "scan", msg: "Incremental sync · 1 new candidate" },
];

Object.assign(window, {
  TRIAGE_SENDERS: SENDERS,
  buildEmails,
  SEED_EVENTS,
  STREAM_TEMPLATES,
});
