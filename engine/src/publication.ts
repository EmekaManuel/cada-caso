import type { Status } from './rule.ts';

export const STATUS_BANNERS: Record<Status, string> = {
  fixture: 'TEST FIXTURE. The content of this rule is invented to test the software. It is not law and must never be signed off or presented as real.',
  placeholder: 'PLACEHOLDER. No lawyer has reviewed this rule. It is not legal content and must not be presented as real.',
  draft: 'Draft rule, not reviewed by a lawyer. Do not rely on it.',
  final: '',
};
export const MAX_DRAFT_LABEL_BYTES = 2048;
export type Publication = { status: Status; statusNote: string; draft: boolean; draftLabel: string };

export function publicationOf(rule: { status: Status; statusNote?: string }): Publication {
  const statusNote = (rule.statusNote ?? '').normalize('NFC');
  const draft = rule.status === 'draft';
  return { status: rule.status, statusNote, draft, draftLabel: draft ? STATUS_BANNERS.draft : '' };
}

/** Both the exact public label and the author's review note are signed content. */
export function validPublication(doc: Publication): boolean {
  if (!doc || !Object.hasOwn(STATUS_BANNERS, doc.status) || typeof doc.statusNote !== 'string') return false;
  const expected = publicationOf(doc);
  return doc.draft === expected.draft && doc.draftLabel === expected.draftLabel
    && (!doc.draft || (doc.statusNote.trim().length > 0 && new TextEncoder().encode(doc.draftLabel).length <= MAX_DRAFT_LABEL_BYTES));
}
