import { useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../api/client';
import { CriteriaDoc } from '../api/types';
import { Chip } from '../components/Chip';

/** GET /criteria returns raw markdown incl. YAML frontmatter — strip it, and lift the version. */
function stripFrontmatter(content: string): { body: string; version: number | null } {
  const m = content.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { body: content, version: null };
  const vm = m[1].match(/criteria-version:\s*(\d+)/);
  return { body: content.slice(m[0].length), version: vm ? Number(vm[1]) : null };
}

export function CriteriaView() {
  const [doc, setDoc] = useState<CriteriaDoc | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getCriteria()
      .then(setDoc)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load criteria'));
  }, []);

  const { body, version } = useMemo(() => stripFrontmatter(doc?.content ?? ''), [doc]);

  return (
    <div style={{ padding: '22px 28px 40px', maxWidth: 820 }}>
      <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-.02em' }}>Criteria</h1>
      <p style={{ margin: '5px 0 14px', fontSize: 13.5, color: 'var(--ink-soft)' }}>
        The rules the scanner proposes against, plus the absolute never-cull allowlist. Read-only — this
        document is hashed and version-stamped onto every scan for audit.
      </p>

      {doc ? (
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <Chip>{doc.path}</Chip>
          {version != null ? <Chip>criteria-version {version}</Chip> : null}
        </div>
      ) : null}

      {error ? (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 12,
            border: '1px solid var(--danger-line)',
            background: 'var(--danger-wash)',
            color: 'var(--danger-text)',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      ) : !doc ? (
        <div style={{ color: 'var(--ink-faint)', fontSize: 13.5 }}>Loading…</div>
      ) : (
        <div
          className="markdown"
          style={{
            border: '1px solid var(--line)',
            borderRadius: 14,
            background: 'var(--surface)',
            padding: '8px 24px 20px',
            boxShadow: '0 1px 2px rgba(33,29,24,.03)',
          }}
        >
          <Markdown remarkPlugins={[remarkGfm]}>{body}</Markdown>
        </div>
      )}
    </div>
  );
}
