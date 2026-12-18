// 猪猪小记 draft payload semantics — node-pure so the restore/backup policy
// (what survives a crash, which copy wins) stays unit-tested. Consumed by the
// /admin/notes/ editor for both tiers: the per-keystroke localStorage draft
// and the 5-minute-idle cloud backup on the `notes-drafts` branch.

import { deriveNoteSlug, mergeRemoteNotes, normalizeNotes } from "./render-notes.js";

export const NOTES_DRAFT_VERSION = 2;

export function buildDraftPayload({ editingSlug, form, stagedDirty, stagedNotes, newSlugs, savedAt } = {}) {
  const dirty = Boolean(stagedDirty);
  const staged = dirty ? normalizeNotes({ notes: Array.isArray(stagedNotes) ? stagedNotes : [] }) : [];
  const pending = new Set(Array.isArray(newSlugs) ? newSlugs : []);

  return {
    version: NOTES_DRAFT_VERSION,
    savedAt: Number.isFinite(savedAt) ? savedAt : 0,
    editingSlug: typeof editingSlug === "string" && editingSlug ? editingSlug : null,
    form: {
      title: String(form?.title ?? ""),
      date: String(form?.date ?? ""),
      mood: String(form?.mood ?? ""),
      body: String(form?.body ?? "")
    },
    // The staged list is only meaningful while it differs from GitHub; a
    // clean list is re-fetched instead of restored.
    stagedDirty: dirty,
    stagedNotes: staged,
    // A date-based slug assigned offline is provisional, never permission to edit.
    newSlugs: staged.filter(note => pending.has(note.slug)).map(note => note.slug)
  };
}

// Accepts a JSON string or object; returns a canonical payload or null.
// Legacy v1 drafts kept the form fields at the top level — still restored.
export function parseDraftPayload(raw) {
  let value = raw;

  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (!value || typeof value !== "object") {
    return null;
  }

  const form = value.form && typeof value.form === "object" ? value.form : value;

  return buildDraftPayload({
    editingSlug: typeof value.editingSlug === "string" ? value.editingSlug : null,
    form,
    stagedDirty: Boolean(value.stagedDirty) && Array.isArray(value.stagedNotes),
    stagedNotes: Array.isArray(value.stagedNotes) ? value.stagedNotes : [],
    newSlugs: value.newSlugs,
    savedAt: Number(value.savedAt) || 0
  });
}

// Reserve every local and remote address before assigning any replacement.
// An identical remote entry can be a successful PUT whose response was lost.
export function mergeStagedNotes({ notes, newSlugs, editingSlug }, remoteNotes) {
  const remote = new Map(remoteNotes.map(note => [note.slug, note]));
  const taken = new Set([...remote.keys(), ...notes.map(note => note.slug)]);
  const pending = new Set(newSlugs);
  const local = notes.map(note => {
    const twin = remote.get(note.slug);
    if (!twin || !pending.has(note.slug)) return note;
    pending.delete(note.slug);
    if (["title", "date", "body", "mood"].every(key => note[key] === twin[key])) return twin;

    const { title, date, mood, body } = note;
    const slug = deriveNoteSlug({ date }, taken);
    taken.add(slug);
    pending.add(slug);
    if (editingSlug === note.slug) editingSlug = slug;
    return { slug, title, date, mood, body };
  });
  return { notes: mergeRemoteNotes(local, remoteNotes), newSlugs: [...pending], editingSlug };
}

export function draftHasContent(draft) {
  if (!draft) {
    return false;
  }

  return Boolean(
    draft.form.title.trim() ||
      draft.form.body.trim() ||
      (draft.stagedDirty && draft.stagedNotes.length)
  );
}

// Restore policy: the newer copy wins when both exist (multi-device safety);
// local wins ties, since on the active device it is keystroke-fresh while the
// cloud copy trails by up to the idle interval. Legacy drafts carry
// savedAt 0, so a timestamped copy from the other tier beats them.
export function chooseDraftSource(localDraft, cloudDraft) {
  const localOk = draftHasContent(localDraft);
  const cloudOk = draftHasContent(cloudDraft);

  if (localOk && cloudOk) {
    return cloudDraft.savedAt > localDraft.savedAt ? "cloud" : "local";
  }

  if (localOk) {
    return "local";
  }

  if (cloudOk) {
    return "cloud";
  }

  return null;
}

// Stable identity for change detection (skip cloud commits when nothing
// but the timestamp moved).
export function draftContentKey(draft) {
  if (!draft) {
    return "";
  }

  const { savedAt, ...rest } = draft;
  return JSON.stringify(rest);
}
