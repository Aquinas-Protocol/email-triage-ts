import { useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../api/client';
import { CriteriaDoc } from '../api/types';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Icons } from '../components/icons';
import { useToast } from '../components/Toast';
import { CullFlagModal } from './CullFlagModal';

/** GET /criteria returns raw markdown incl. YAML frontmatter — strip it for display. */
function stripFrontmatter(content: string): string {
  const m = content.match(/^---\n([\s\S]*?)\n---\n?/);
  return m ? content.slice(m[0].length) : content;
}

export function CriteriaView() {
  const toast = useToast();
  const [doc, setDoc] = useState<CriteriaDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    api
      .getCriteria()
      .then(setDoc)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load criteria'));
  }, []);

  const body = useMemo(() => stripFrontmatter(doc?.content ?? ''), [doc]);

  return (
    <div style={{ padding: '22px 28px 40px', maxWidth: 820 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-.02em' }}>Criteria</h1>
          <p style={{ margin: '5px 0 14px', fontSize: 13.5, color: 'var(--ink-soft)' }}>
            The rules the scanner proposes against, plus the absolute never-cull allowlist. The cull flag
            (threshold + signals) is hashed and version-stamped onto every scan for audit.
          </p>
        </div>
        {doc ? (
          <Button variant="default" icon={Icons.Flag} onClick={() => setEditing(true)}>
            Setup Email Cull Flag
          </Button>
        ) : null}
      </div>

      {doc ? (
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <Chip>{doc.path}</Chip>
          {doc.criteriaVersion != null ? <Chip>criteria-version {doc.criteriaVersion}</Chip> : null}
          {doc.cullThreshold != null ? <Chip tone="hot">threshold {doc.cullThreshold}%</Chip> : null}
          {doc.cullSignals.map((s) => (
            <Chip key={s}>{s}</Chip>
          ))}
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

      {editing && doc ? (
        <CullFlagModal
          doc={doc}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            setDoc(updated);
            setEditing(false);
            toast(`Cull flag updated · threshold ${updated.cullThreshold}%`);
          }}
        />
      ) : null}
    </div>
  );
}
