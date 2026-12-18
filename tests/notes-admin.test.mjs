import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import { initNotesAdmin } from "../src/notes-admin.js";

const date = "2026-12-16";
const original = { slug: date, date, mood: "", title: "original", body: "first", image: "/notes-art/2026-12-16.webp" };
const draftKey = "cochonnetvilla_notes_draft";

function snapshot(data, sha = "base") {
  return Response.json({ sha, content: Buffer.from(JSON.stringify(data)).toString("base64") });
}

// Drive the real event handlers with deferred GitHub responses and no browser dependencies.
function studio(t, { cloud = new Response(null, { status: 404 }), read = snapshot({ notes: [original] }),
  put = Response.json({ content: { sha: "saved" } }), local } = {}) {
  const storage = new Map([["cochonnetvilla_github_token", "test"]]);
  if (local) storage.set(draftKey, JSON.stringify(local));
  const writes = [], prompts = [];
  const fields = new Map();
  const element = () => ({
    value: "", dataset: {}, classList: { add() {}, toggle() {} },
    append() {}, focus() {}, setAttribute() {}, removeAttribute() {},
    addEventListener(type, fn) { this[type] = fn; }
  });
  const field = id => {
    if (!fields.has(id)) fields.set(id, element());
    return fields.get(id);
  };
  const globals = {
    document: { querySelector: selector => field(selector.slice(1)), createElement: element, addEventListener() {} },
    window: {
      addEventListener() {},
      localStorage: { getItem: key => storage.get(key), setItem: (key, v) => storage.set(key, v), removeItem: key => storage.delete(key) },
      confirm(message) { prompts.push(message); return false; }
    },
    fetch: async (url, options) => {
      if (url.includes("notes-draft.json")) return cloud.clone ? cloud.clone() : cloud;
      if (options.method !== "PUT") return typeof read === "function" ? read() : read;
      const { content, sha } = JSON.parse(options.body);
      writes.push({ sha, notes: JSON.parse(Buffer.from(content, "base64")).notes });
      return typeof put === "function" ? put() : put;
    }
  };
  for (const [key, value] of Object.entries(globals)) {
    const prior = globalThis[key];
    globalThis[key] = value;
    t.after(() => { if (prior === undefined) delete globalThis[key]; else globalThis[key] = prior; });
  }
  t.mock.method(globalThis, "setTimeout", () => null);
  initNotesAdmin();
  const type = (key, value) => {
    const input = field(key + "-input");
    input.value = value;
    input.input();
  };
  const stage = () => {
    type("title", "new");
    type("body", "second");
    type("date", date);
    field("save-note-button").click();
  };
  return { field, stage, type, writes, prompts, draft: () => JSON.parse(storage.get(draftKey) || "null") };
}

test("a late cloud draft cannot undo New, even before the first keystroke", async t => {
  const cloud = Promise.withResolvers();
  const { field, stage, draft } = studio(t, { cloud: cloud.promise });
  field("new-note-button").click();
  cloud.resolve(snapshot({ editingSlug: date, form: original, savedAt: 100 }));
  await settle();
  assert.equal(field("title-input").value, "");
  stage();
  assert.equal(draft().editingSlug, date + "-2");
  assert.deepEqual(draft().stagedNotes[1], original);
});

test("staging before the list arrives preserves the original, and publish exits editing", async t => {
  const read = Promise.withResolvers();
  const { field, stage, writes, prompts, draft } = studio(t, { read: read.promise });
  await settle();
  stage();
  read.resolve(snapshot({ notes: [original] }));
  await settle();
  await field("publish-button").click();
  assert.deepEqual(prompts, []);
  assert.equal(writes[0].sha, "base");
  assert.equal(writes[0].notes[0].slug, date + "-2");
  assert.deepEqual(writes[0].notes[1], original);
  assert.equal(field("title-input").value, "");
  assert.equal(field("editor-mode").dataset.mode, "new");
  assert.equal(draft(), null);
});

test("an old edit draft requires explicit overwrite consent and can be split after staging", async t => {
  const { field, stage, prompts, writes } = studio(t, { local: { editingSlug: date, form: original } });
  await settle();
  stage();
  await field("publish-button-top").click();
  assert.match(prompts[0], /original.*new/);
  assert.equal(writes.length, 0);
  field("save-as-new-button").click();
  await field("publish-button").click();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].notes[1], original);
  assert.equal(writes[0].notes[0].image, undefined);
});

test("a slow PUT cannot clear a partial new form typed after the publish click", async t => {
  const put = Promise.withResolvers();
  const { stage, field, type, draft } = studio(t, { put: put.promise });
  await settle();
  stage();
  const publishing = field("publish-button").click();
  field("new-note-button").click();
  type("title", "next");
  put.resolve(Response.json({ content: { sha: "saved" } }));
  await publishing;
  assert.equal(draft().form.title, "next");
  assert.equal(draft().editingSlug, null);
  assert.equal(draft().stagedDirty, false);
});

test("a rejected SHA keeps the draft and sync moves only the competing same-day insert", async t => {
  t.mock.method(console, "error", () => {});
  const competing = { ...original, slug: date + "-2", title: "elsewhere", image: "/notes-art/2026-12-16-2.webp" };
  const reads = [snapshot({ notes: [original] }), snapshot({ notes: [competing, original] }, "latest")];
  const puts = [Response.json({}, { status: 409 }), Response.json({ content: { sha: "saved" } })];
  const { stage, field, writes, prompts, draft } = studio(t, { read: () => reads.shift(), put: () => puts.shift() });
  await settle();
  stage();
  await field("publish-button").click();
  assert.equal(draft().stagedDirty, true);
  assert.equal(field("stale-banner").hidden, false);
  await field("stale-sync-button").click();
  assert.equal(draft().editingSlug, date + "-3");
  await field("publish-button").click();
  assert.equal(writes[1].sha, "latest");
  assert.equal(writes[1].notes.length, 3);
  assert.deepEqual(writes[1].notes.find(n => n.slug === competing.slug), competing);
  assert.deepEqual(writes[1].notes.find(n => n.slug === original.slug), original);
  assert.deepEqual(prompts, []);
});

test("failed reads block writes and a later preflight can safely recover the same-day draft", async t => {
  t.mock.method(console, "error", () => {});
  const reads = [new Response(null, { status: 503 }), new Response(null, { status: 503 }), snapshot({ notes: [original] })];
  const { stage, field, writes, draft } = studio(t, { read: () => reads.shift() });
  await settle();
  stage();
  await field("publish-button").click();
  assert.equal(writes.length, 0);
  assert.equal(draft().stagedDirty, true);
  await field("publish-button").click();
  assert.equal(writes[0].notes[0].slug, date + "-2");
  assert.deepEqual(writes[0].notes[1], original);
  assert.equal(draft(), null);
});
