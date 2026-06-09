/** Per-scan cap. Over-cap candidates are dropped and recorded in warnings. */
export const CANDIDATES_PER_SCAN_MAX = 100;

/** Field caps for untrusted scanner content (mirrors the Python store). */
export const SUBJECT_MAX = 200;
export const FROM_ADDR_MAX = 200;
export const SNIPPET_MAX = 500;
export const MATCH_REASON_MAX = 200;
/** Caps for untrusted LLM-produced spam reasons (per-string length + array length). */
export const SPAM_REASON_MAX = 200;
export const SPAM_REASONS_MAX = 5;
export const QUERY_USED_MAX = 2000;

/** Pending/reviewing scans older than this are auto-expired at the next scan. */
export const STALE_SCAN_HOURS = 24;
