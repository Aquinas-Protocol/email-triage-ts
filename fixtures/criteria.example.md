---
title: "Email Cull Criteria (Sample)"
type: concept
criteria-version: 3
cull-threshold: 85
cull-signals: tld, phishing, foreign
default-window-hours: 168
---

# Email Cull Criteria (Sample)

> Sample triage rules for the public demo. Every sender below is fictional
> (`*.test` is a reserved, non-routable TLD). This file exists so the
> `criteria_hash` audit mechanism has real bytes to fingerprint — the rules
> themselves are illustrative.

## Scan query

`in:inbox newer_than:7d` (capped at 50 results).

## Cull buckets

Each bucket maps to a candidate `matchReason`.

### Sender bucket: known promo
- `promo@example-sender.test`
- `newsletter@example-source.test`
- `deals@example-shop.test`

### Subject patterns
- `/\b(unsubscribe|limited[- ]time offer)\b/i`

### Category bucket
- `category:promotions`

### Age thresholds
- `> 30d` and unread

## Never-cull allowlist (absolute)

These are never proposed, regardless of the buckets above:

- Labels: `STARRED`, `IMPORTANT`
- Any thread whose subject looks transactional (`receipt`, `invoice`,
  `statement`, `order #`).
