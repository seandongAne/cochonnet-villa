// Browser logic for the 猪猪小记 writing studio (/admin/notes/).
// Auth model matches /admin/: a GitHub fine-grained token stored in the same
// localStorage key, so signing in once covers both editors. Publishing is a
// direct commit to content/notes.json via the GitHub Contents API; GitHub
// Pages redeploys the static site automatically.

import {
  applyNoteEdit,
  canonicalizeNoteMarkdown,
  canonicalizeNotesMarkdown,
  deriveNoteSlug,
  findNoteMarkdownIssues,
  normalizeNotes,
  renderNoteBody,
  formatNoteDate
} from "./render-notes.js";
import {
  buildDraftPayload,
  mergeStagedNotes,
  parseDraftPayload,
  draftHasContent,
  chooseDraftSource,
  draftContentKey
} from "./notes-draft.js";
import {
  shouldCheckRemoteSha,
  deriveRemoteFreshness,
  findMergeConflicts,
  findUnacknowledgedConflicts,
  describeStaleNotice
} from "./notes-staleness.js";

const OWNER = "seandongAne";
const REPO = "cochonnet-villa";
const BRANCH = "main";
const CONTENT_PATH = "content/notes.json";
const LIVE_NOTES_URL = "https://www.cochonnetvilla.ca/notes/";
const TOKEN_STORAGE_KEY = "cochonnetvilla_github_token";
// The repo is public, so a 401 never means "you may not read this": GitHub has
// rejected the token itself (fine-grained tokens expire, 30 days by default).
const TOKEN_REJECTED_MESSAGE =
  "GitHub 不认这个 token 了（已过期或被撤销）。请到 GitHub 重新生成一个 fine-grained token，粘贴到「登录」卡片里保存。";
const DRAFT_STORAGE_KEY = "cochonnetvilla_notes_draft";

// Cloud draft backup: committed to a side branch so it never publishes, never
// triggers the Pages deploy or the art workflow, and keeps main history clean.
const DRAFT_BRANCH = "notes-drafts";
const DRAFT_PATH = "content/notes-draft.json";
const CLOUD_DRAFT_IDLE_MS = 5 * 60 * 1000;

// The list card shows only the newest few notes until the author expands it:
// a dozen entries otherwise push Publish and the editor far down the page.
export const LIST_COLLAPSED_COUNT = 3;
const LIST_EXPANDED_STORAGE_KEY = "cochonnetvilla_notes_list_expanded";

const apiBase = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${CONTENT_PATH}`;
const draftApiBase = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${DRAFT_PATH}`;
const refsApiBase = `https://api.github.com/repos/${OWNER}/${REPO}/git`;

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

function fromBase64(base64Text) {
  const binary = atob(base64Text);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

// Node-pure: the entries a collapsed list renders. Newest N, plus the note
// being edited — a restored draft can point at an older one, and the 编辑中
// highlight must never hide behind the toggle.
export function visibleNoteList(notes, { expanded = false, editingSlug = null, limit = LIST_COLLAPSED_COUNT } = {}) {
  if (expanded || notes.length <= limit) {
    return notes.slice();
  }

  const visible = notes.slice(0, limit);

  if (editingSlug && !visible.some((note) => note.slug === editingSlug)) {
    const editing = notes.find((note) => note.slug === editingSlug);

    if (editing) {
      visible.push(editing);
    }
  }

  return visible;
}

function todayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function initNotesAdmin() {
  const elements = {
    tokenInput: document.querySelector("#token-input"),
    saveTokenButton: document.querySelector("#save-token-button"),
    clearTokenButton: document.querySelector("#clear-token-button"),
    authStatus: document.querySelector("#auth-status"),
    notesList: document.querySelector("#notes-list"),
    listStatus: document.querySelector("#list-status"),
    newNoteButton: document.querySelector("#new-note-button"),
    reloadButton: document.querySelector("#reload-button"),
    toggleListButton: document.querySelector("#toggle-list-button"),
    titleInput: document.querySelector("#title-input"),
    dateInput: document.querySelector("#date-input"),
    moodInput: document.querySelector("#mood-input"),
    bodyInput: document.querySelector("#body-input"),
    editorMode: document.querySelector("#editor-mode"),
    saveAsNewButton: document.querySelector("#save-as-new-button"),
    saveNoteButton: document.querySelector("#save-note-button"),
    deleteNoteButton: document.querySelector("#delete-note-button"),
    editorStatus: document.querySelector("#editor-status"),
    markdownStatus: document.querySelector("#markdown-status"),
    commitMessageInput: document.querySelector("#commit-message-input"),
    publishButton: document.querySelector("#publish-button"),
    publishButtonTop: document.querySelector("#publish-button-top"),
    publishStatus: document.querySelector("#publish-status"),
    publishStatusTop: document.querySelector("#publish-status-top"),
    publishSuccessDialog: document.querySelector("#publish-success-dialog"),
    backupDraftButton: document.querySelector("#backup-draft-button"),
    draftStatus: document.querySelector("#draft-status"),
    previewTitle: document.querySelector("#preview-title"),
    previewMeta: document.querySelector("#preview-meta"),
    previewBody: document.querySelector("#preview-body"),
    staleBanner: document.querySelector("#stale-banner"),
    staleBannerText: document.querySelector("#stale-banner-text"),
    staleSyncButton: document.querySelector("#stale-sync-button")
  };

  const state = {
    token: "",
    sha: "",
    notes: [],
    remoteNotes: [],
    newSlugs: [],
    revision: 0,
    readId: 0,
    dirty: false,
    publishing: false,
    editingSlug: null,
    listExpanded: false,
    // True once we know the remote state (a successful read, or a definite
    // 404). Publishing without it could clobber notes we never saw.
    remoteKnown: false,
    // Cloud draft bookkeeping.
    cloudDraftSha: "",
    canClearCloud: false,
    cloudTimer: null,
    cloudDirty: false,
    lastCloudKey: "",
    // Stale-tab detection (see notes-staleness.js).
    lastRemoteCheckAt: 0,
    checkingRemote: false,
    stale: false,
    // Slugs this tab and the remote both changed; a sync resolves them
    // local-wins, so the banner names them.
    staleConflicts: [],
    // Remote list from the last freshness check, kept so the banner can
    // recompute conflicts when the author stages a further edit.
    staleRemoteNotes: [],
    // Conflict slugs the banner has actually shown. Syncing is only allowed to
    // proceed silently over conflicts the author has already read about.
    acknowledgedConflicts: []
  };

  function setStatus(element, message, tone = "default") {
    if (!element) {
      return;
    }

    element.textContent = message;

    if (tone === "default") {
      element.removeAttribute("data-tone");
      return;
    }

    element.setAttribute("data-tone", tone);
  }

  // The publish status lives in the 发布 card and is mirrored (visually only —
  // the aria-live announcement stays single) into the editor's sticky topbar,
  // so feedback is visible no matter which publish button was clicked.
  function setPublishStatus(message, tone = "default") {
    setStatus(elements.publishStatus, message, tone);
    setStatus(elements.publishStatusTop, message, tone);
  }

  // Every failed GitHub call goes through here so a rejected token is named as
  // such, and the 登录 card stops claiming the saved token can publish.
  function githubError(response, detail) {
    if (response.status === 401) {
      setStatus(elements.authStatus, TOKEN_REJECTED_MESSAGE, "error");
      const error = new Error(TOKEN_REJECTED_MESSAGE);
      error.tokenRejected = true;
      return error;
    }

    return new Error(detail || `GitHub 返回 ${response.status}。`);
  }

  function readFailureMessage(error) {
    if (error.tokenRejected) {
      return `读取失败：${error.message}你的草稿不受影响。`;
    }

    return `读取失败：${error.message} 你的草稿不受影响；发布前会再次尝试同步，避免覆盖网站上的内容。`;
  }

  function showPublishSuccess() {
    const dialog = elements.publishSuccessDialog;

    if (dialog && typeof dialog.showModal === "function" && !dialog.open) {
      dialog.showModal();
    }
  }

  function loadToken() {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY) || "";
    state.token = token;
    elements.tokenInput.value = token;

    if (token) {
      setStatus(elements.authStatus, "本浏览器已保存 GitHub token，可以直接发布。", "success");
    } else {
      setStatus(elements.authStatus, "还没有保存 token。可以先读小记和写草稿，发布时需要 token。");
    }
  }

  function saveToken() {
    const token = elements.tokenInput.value.trim();

    if (!token) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      state.token = "";
      setStatus(elements.authStatus, "没有保存 token。想发布的时候再加上就好。", "warning");
      return;
    }

    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    state.token = token;
    setStatus(elements.authStatus, "GitHub token 已保存在本浏览器，发布功能已开启。", "success");

    // A read that failed (typically the old token's 401) left the list unsynced;
    // retry it with the new token. Same merge as page load: staged edits stay.
    if (!state.remoteKnown) {
      fetchNotes().catch((error) => {
        console.error(error);
        setStatus(elements.listStatus, error.message, "error");
      });
    }
  }

  function clearToken() {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    state.token = "";
    elements.tokenInput.value = "";
    setStatus(elements.authStatus, "已清除本浏览器保存的 token。", "warning");
  }

  function currentForm() {
    return {
      title: elements.titleInput.value,
      date: elements.dateInput.value,
      mood: elements.moodInput.value,
      body: elements.bodyInput.value
    };
  }

  function currentDraftPayload() {
    return buildDraftPayload({
      editingSlug: state.editingSlug,
      form: currentForm(),
      stagedDirty: state.dirty,
      stagedNotes: state.notes,
      newSlugs: state.newSlugs,
      savedAt: Date.now()
    });
  }

  // Tier 1: every change persists the full editor state (form + staged list)
  // to this browser, and arms the tier-2 idle timer.
  function saveDraft() {
    state.revision += 1;
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(currentDraftPayload()));
    } catch {
      // Storage full/blocked — drafts are best-effort only.
    }

    state.cloudDirty = true;
    scheduleCloudBackup();
  }

  function clearDraft() {
    state.revision += 1;
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }

    if (state.cloudTimer) {
      clearTimeout(state.cloudTimer);
      state.cloudTimer = null;
    }

    state.cloudDirty = false;
    // Best-effort: blank the cloud copy so another device won't resurrect
    // content that has already been published.
    clearCloudDraft().catch(() => {});
  }

  function readLocalDraft() {
    try {
      return parseDraftPayload(window.localStorage.getItem(DRAFT_STORAGE_KEY));
    } catch {
      return null;
    }
  }

  // ---- Tier 2: cloud draft on the notes-drafts branch ----

  function githubHeaders() {
    const headers = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };

    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    return headers;
  }

  function scheduleCloudBackup() {
    if (state.cloudTimer) {
      clearTimeout(state.cloudTimer);
    }

    if (!state.token) {
      return;
    }

    state.cloudTimer = setTimeout(() => {
      state.cloudTimer = null;
      backupDraftToCloud().catch(() => {});
    }, CLOUD_DRAFT_IDLE_MS);
  }

  async function fetchCloudDraft() {
    const response = await fetch(`${draftApiBase}?ref=${DRAFT_BRANCH}`, {
      headers: githubHeaders()
    });

    if (response.status === 404) {
      state.cloudDraftSha = "";
      return null;
    }

    if (!response.ok) {
      throw githubError(response);
    }

    const payload = await response.json();
    state.cloudDraftSha = payload.sha;

    const draft = parseDraftPayload(fromBase64(payload.content.replace(/\n/g, "")));
    state.lastCloudKey = draftContentKey(draft);
    return draft;
  }

  async function ensureDraftBranch() {
    const mainRef = await fetch(`${refsApiBase}/ref/heads/${BRANCH}`, {
      headers: githubHeaders()
    });

    if (!mainRef.ok) {
      throw new Error(`读取 ${BRANCH} 分支失败（${mainRef.status}）。`);
    }

    const { object } = await mainRef.json();
    const created = await fetch(`${refsApiBase}/refs`, {
      method: "POST",
      headers: { ...githubHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ ref: `refs/heads/${DRAFT_BRANCH}`, sha: object.sha })
    });

    // 422 = branch already exists (created concurrently) — that's fine.
    if (!created.ok && created.status !== 422) {
      throw new Error(`创建草稿分支失败（${created.status}）。`);
    }
  }

  async function putCloudDraft(draftPayload, { keepalive = false, clearing = false } = {}) {
    const revision = state.revision;
    const body = {
      message: "备份小记草稿",
      content: toBase64(`${JSON.stringify(draftPayload, null, 2)}\n`),
      branch: DRAFT_BRANCH
    };

    if (state.cloudDraftSha) {
      body.sha = state.cloudDraftSha;
    }

    const attempt = () =>
      fetch(draftApiBase, {
        method: "PUT",
        headers: { ...githubHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive
      });

    let response = await attempt();

    if (!clearing && response.status === 404) {
      // Branch doesn't exist yet — create it from main and retry once.
      await ensureDraftBranch();
      if (revision !== state.revision) return;
      response = await attempt();
    } else if (!clearing && (response.status === 409 || response.status === 422)) {
      // Stale sha (another device backed up) — refresh and retry once.
      await fetchCloudDraft();
      if (revision !== state.revision) return;
      if (state.cloudDraftSha) {
        body.sha = state.cloudDraftSha;
      } else {
        delete body.sha;
      }
      response = await attempt();
    }

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      throw githubError(response, errorPayload?.message);
    }

    const payload = await response.json();
    state.cloudDraftSha = payload.content?.sha || state.cloudDraftSha;
    state.lastCloudKey = draftContentKey(draftPayload);
    state.canClearCloud = !clearing;
  }

  async function backupDraftToCloud({ manual = false, keepalive = false } = {}) {
    if (!state.token) {
      if (manual) {
        setStatus(elements.draftStatus, "云端备份需要先保存 GitHub token（本地草稿不受影响）。", "warning");
      }
      return;
    }

    const revision = state.revision;
    const draftPayload = currentDraftPayload();

    if (!draftHasContent(draftPayload) && !manual) {
      return;
    }

    if (draftContentKey(draftPayload) === state.lastCloudKey) {
      state.cloudDirty = false;
      if (manual) {
        setStatus(elements.draftStatus, "云端草稿已是最新，无需重复备份。", "success");
      }
      return;
    }

    if (manual) {
      setStatus(elements.draftStatus, "正在备份草稿到 GitHub……");
    }

    try {
      await putCloudDraft(draftPayload, { keepalive });
      if (revision !== state.revision) return;
      state.cloudDirty = false;
      const time = new Date(draftPayload.savedAt).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit"
      });
      setStatus(elements.draftStatus, `草稿已备份到 GitHub 草稿分支（${time}）。`, "success");
    } catch (error) {
      setStatus(
        elements.draftStatus,
        error.tokenRejected
          ? `云端备份失败：${error.message}本地草稿仍然有效。`
          : `云端备份失败：${error.message} 本地草稿仍然有效，稍后会自动重试。`,
        "warning"
      );
      scheduleCloudBackup();
    }
  }

  async function clearCloudDraft() {
    // Never clear a skipped startup draft or retry over another device's SHA.
    if (!state.token || !state.canClearCloud || !state.cloudDraftSha) return;
    await putCloudDraft(buildDraftPayload({ savedAt: Date.now() }), { clearing: true });
  }

  function updatePreview() {
    const title = elements.titleInput.value.trim();
    const date = elements.dateInput.value.trim();
    const mood = elements.moodInput.value.trim();

    elements.previewTitle.textContent = title || "（还没有标题）";
    elements.previewMeta.textContent = [formatNoteDate(date), mood].filter(Boolean).join(" · ");
    elements.previewBody.innerHTML = renderNoteBody(elements.bodyInput.value);

    const issues = findNoteMarkdownIssues(elements.bodyInput.value);

    if (issues.length) {
      setStatus(
        elements.markdownStatus,
        `${issues.map((issue) => issue.message).join(" ")} 收进列表时会自动补齐。`,
        "warning"
      );
    } else {
      setStatus(elements.markdownStatus, "Markdown 格式正常；预览与正式页面使用同一套规则。", "success");
    }
  }

  function fillForm(note) {
    elements.titleInput.value = note?.title || "";
    elements.dateInput.value = note?.date || todayString();
    elements.moodInput.value = note?.mood || "";
    elements.bodyInput.value = note?.body || "";
    updatePreview();
  }

  function markDirty() {
    state.dirty = true;
    setPublishStatus("列表里有还没发布的修改，记得点「发布到 GitHub」。", "warning");
    saveDraft();
    // Staging an edit flips the banner from "replace" wording to "merge".
    renderStaleBanner();
  }

  // True when the open form holds even a partial note that differs from its
  // staged twin — i.e. the author wrote/edited something but hasn't clicked
  // 收进列表 yet, so publishing now would not include it.
  function formIsUnstaged() {
    const title = elements.titleInput.value.trim();
    const body = canonicalizeNoteMarkdown(elements.bodyInput.value);

    if (!state.editingSlug && !title && !body.trim() && !elements.moodInput.value.trim()) {
      return false;
    }

    const staged = state.notes.find((note) => note.slug === state.editingSlug);

    if (!staged) {
      return true;
    }

    const date = elements.dateInput.value.trim() || todayString();
    const mood = elements.moodInput.value.trim();

    return (
      staged.title !== title ||
      staged.body !== body ||
      staged.date !== date ||
      (staged.mood || "") !== mood
    );
  }

  function persistListExpanded() {
    try {
      window.localStorage.setItem(LIST_EXPANDED_STORAGE_KEY, state.listExpanded ? "1" : "0");
    } catch {
      // Storage blocked — the toggle still works for this session.
    }
  }

  function renderListToggle() {
    const button = elements.toggleListButton;

    if (!button) {
      return;
    }

    const collapsible = state.notes.length > LIST_COLLAPSED_COUNT;
    button.hidden = !collapsible;

    if (!collapsible) {
      return;
    }

    button.textContent = state.listExpanded ? "收起列表" : `展开全部（${state.notes.length} 篇）`;
    button.setAttribute("aria-expanded", state.listExpanded ? "true" : "false");
  }

  function renderMode() {
    const original = state.remoteNotes.find(note => note.slug === state.editingSlug);
    const pending = state.newSlugs.includes(state.editingSlug);
    const editing = state.editingSlug && !pending;
    elements.editorMode.dataset.mode = editing ? "edit" : "new";
    elements.editorMode.textContent = editing
      ? `正在修改《${original?.title || state.editingSlug}》`
      : pending ? "正在写新篇 · 已收进列表" : "正在写新篇";
    elements.saveNoteButton.textContent = editing ? "更新这篇" : "收进列表";
    elements.saveAsNewButton.hidden = !original;
  }

  function renderList() {
    renderMode();
    elements.notesList.innerHTML = "";
    renderListToggle();

    const expanded = state.listExpanded && state.notes.length > LIST_COLLAPSED_COUNT;
    elements.notesList.classList.toggle("is-expanded", expanded);

    if (!state.notes.length) {
      const empty = document.createElement("p");
      empty.className = "list-empty";
      empty.textContent = "还没有小记，点「写新的一篇」开始吧。";
      elements.notesList.append(empty);
      return;
    }

    const visible = visibleNoteList(state.notes, {
      expanded: state.listExpanded,
      editingSlug: state.editingSlug
    });

    for (const note of visible) {
      const item = document.createElement("div");
      item.className = "note-item";

      if (note.slug === state.editingSlug) {
        item.classList.add("is-editing");
      }

      const meta = document.createElement("div");
      meta.className = "note-item-meta";
      meta.textContent = [formatNoteDate(note.date) || note.date, note.mood].filter(Boolean).join(" · ");

      const title = document.createElement("strong");
      title.textContent = note.title;

      const actions = document.createElement("div");
      actions.className = "note-item-actions";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "button button-muted";
      editButton.textContent = "编辑";
      editButton.addEventListener("click", () => {
        if (formIsUnstaged() && !window.confirm("当前内容还没收进列表。放弃这些修改，切换到另一篇吗？")) return;
        state.editingSlug = note.slug;
        fillForm(note);
        saveDraft();
        renderList();
        setStatus(elements.editorStatus, `正在编辑《${note.title}》。`);
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.disabled = state.publishing;
      deleteButton.className = "button button-muted";
      deleteButton.textContent = "删除";
      deleteButton.addEventListener("click", () => {
        if (!window.confirm(`确定要删除《${note.title}》吗？发布后才会真正从网站消失。`)) {
          return;
        }

        state.notes = state.notes.filter((entry) => entry.slug !== note.slug);
        state.newSlugs = state.newSlugs.filter(slug => slug !== note.slug);

        if (state.editingSlug === note.slug) {
          state.editingSlug = null;
          fillForm(null);
        }

        markDirty();
        renderList();
        setStatus(elements.listStatus, `已从列表移除《${note.title}》，发布后生效。`, "warning");
      });

      actions.append(editButton, deleteButton);
      item.append(meta, title, actions);
      elements.notesList.append(item);
    }
  }

  function saveCurrent(asNew = false) {
    if (state.publishing) return;
    const title = elements.titleInput.value.trim();
    const markdownIssues = findNoteMarkdownIssues(elements.bodyInput.value);
    const body = canonicalizeNoteMarkdown(elements.bodyInput.value);
    const date = elements.dateInput.value.trim() || todayString();
    const mood = elements.moodInput.value.trim();

    if (!title || !body) {
      setStatus(elements.editorStatus, "标题和正文都写一点再收进列表哦。", "warning");
      return;
    }

    if (markdownIssues.length) {
      elements.bodyInput.value = body;
      updatePreview();
    }

    // applyNoteEdit also handles a restored draft whose editingSlug is not in
    // the list (never published): the save inserts instead of silently
    // mapping over nothing.
    // A cancelled overwrite can still be split after it was staged. Restore
    // only that original, leaving all other staged changes untouched.
    const original = state.remoteNotes.find(note => note.slug === state.editingSlug);
    const list = asNew && original
      ? state.notes.map(note => note.slug === original.slug ? original : note)
      : state.notes;
    const target = asNew ? null : state.editingSlug;
    // Keep addresses of staged deletions reserved until the PUT succeeds.
    const slug = target || deriveNoteSlug({ date }, new Set(
      [...list, ...state.remoteNotes].map(note => note.slug)
    ));
    const result = applyNoteEdit(list, slug, { title, date, mood, body });
    if (!target) state.newSlugs.push(result.slug);
    state.notes = result.notes;
    state.editingSlug = result.slug;
    markDirty();
    renderList();
    setStatus(
      elements.editorStatus,
      `《${title}》已收进列表。${
        markdownIssues.length ? `已自动规范 ${markdownIssues.length} 处标题格式。` : ""
      }点「发布到 GitHub」让它上线。`,
      "success"
    );
  }

  function startNewNote() {
    if (formIsUnstaged() && !window.confirm("当前内容还没收进列表。放弃这些修改，开始写新篇吗？")) return;
    state.editingSlug = null;
    fillForm(null);
    saveDraft();
    renderList();
    setStatus(elements.editorStatus, "新的一篇：写好后点「收进列表」。");
    elements.titleInput.focus();
  }

  async function fetchRemote() {
    const headers = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };

    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    const response = await fetch(`${apiBase}?ref=${BRANCH}`, { headers });

    if (response.status === 404) {
      return { exists: false, sha: "", notes: [] };
    }

    if (!response.ok) {
      throw githubError(response);
    }

    const payload = await response.json();

    return {
      exists: true,
      sha: payload.sha,
      notes: normalizeNotes(JSON.parse(fromBase64(payload.content.replace(/\n/g, ""))))
    };
  }

  // Adopt an already-fetched remote snapshot. Split out of fetchNotes so the
  // stale-tab sync can inspect the very snapshot it is about to merge before
  // committing to it — the banner's promise has to be about *this* snapshot.
  function applyRemote(remote, { discardLocal = false } = {}) {
    state.sha = remote.sha;
    state.remoteNotes = remote.notes;
    state.remoteKnown = true;
    markRemoteFresh();

    if (state.dirty && !discardLocal) {
      // The author staged edits while this request was in flight — merge the
      // remote list underneath instead of clobbering them, and stay dirty.
      Object.assign(state, mergeStagedNotes(state, remote.notes));
      renderList();
      saveDraft();
      setStatus(
        elements.listStatus,
        `已读取远端小记，并保留了你还没发布的修改（共 ${state.notes.length} 篇）。`,
        "warning"
      );
      return;
    }

    if (state.newSlugs.includes(state.editingSlug)) state.editingSlug = null;
    state.newSlugs = [];
    state.notes = remote.notes;
    state.dirty = false;
    renderList();
    saveDraft();

    if (!remote.exists) {
      setStatus(elements.listStatus, "仓库里还没有 notes.json，第一次发布时会自动创建。", "warning");
      return;
    }

    setStatus(elements.listStatus, `已读取 ${state.notes.length} 篇小记。`, "success");
  }

  async function fetchNotes({ discardLocal = false } = {}) {
    if (state.publishing) return;
    const readId = ++state.readId;
    const revision = state.revision;
    setStatus(elements.listStatus, "正在从 GitHub 读取小记……");

    let remote;

    try {
      remote = await fetchRemote();
    } catch (error) {
      if (readId !== state.readId) return;
      throw new Error(readFailureMessage(error));
    }

    if (readId !== state.readId) return;
    applyRemote(remote, { discardLocal: discardLocal && revision === state.revision });
  }

  function pendingConflicts(remoteNotes) {
    // New entries get a fresh address at merge time, never a local-wins edit.
    const edits = state.notes.filter(note => !state.newSlugs.includes(note.slug));
    return state.dirty ? findMergeConflicts(edits, remoteNotes) : [];
  }

  function renderStaleBanner() {
    if (!elements.staleBanner) {
      return;
    }

    if (!state.stale) {
      elements.staleBanner.hidden = true;
      return;
    }

    if (elements.staleBannerText) {
      // Recompute on every render: staging a further edit can newly contest a
      // slug, and the notice must name exactly what a sync would overwrite.
      state.staleConflicts = pendingConflicts(state.staleRemoteNotes);

      // Whatever the notice names is, from here on, something the author has
      // been told about.
      for (const conflict of state.staleConflicts) {
        if (!state.acknowledgedConflicts.includes(conflict.slug)) {
          state.acknowledgedConflicts.push(conflict.slug);
        }
      }

      elements.staleBannerText.textContent = describeStaleNotice({
        dirty: state.dirty,
        conflicts: state.staleConflicts
      });
    }

    elements.staleBanner.hidden = false;
  }

  // Any successful read or publish re-anchors this tab to the remote sha.
  function markRemoteFresh() {
    state.stale = false;
    state.staleConflicts = [];
    state.staleRemoteNotes = [];
    state.acknowledgedConflicts = [];
    state.lastRemoteCheckAt = Date.now();
    renderStaleBanner();
  }

  // Cheap foreground check: one GET, compared by sha. Purely a courtesy so a
  // tab left open overnight says something *before* the author writes an
  // entry — publishing already refuses a stale sha on its own (GitHub answers
  // 409), so this never gates anything.
  async function checkRemoteFreshness() {
    if (
      !shouldCheckRemoteSha({
        now: Date.now(),
        lastCheckedAt: state.lastRemoteCheckAt,
        remoteKnown: state.remoteKnown,
        localSha: state.sha,
        publishing: state.publishing,
        checking: state.checkingRemote
      })
    ) {
      return;
    }

    state.checkingRemote = true;
    // The sha this check is asking about. A publish or a read that lands while
    // the GET is in flight moves it, which makes the answer we get back an
    // answer to a question nobody is asking any more.
    const checkedLocalSha = state.sha;

    let remote = null;

    try {
      remote = await fetchRemote();
    } catch {
      // Fail-soft: a flaky network must not raise a false alarm.
    }

    state.checkingRemote = false;
    state.lastRemoteCheckAt = Date.now();

    // Stale response: e.g. a publish completed while we waited, so it read the
    // pre-publish file and would now "discover" that the remote differs from
    // the sha the publish just wrote. Dropping it avoids that false alarm.
    if (state.sha !== checkedLocalSha || state.publishing) {
      return;
    }

    const freshness = deriveRemoteFreshness({ localSha: state.sha, remote });

    if (freshness === "unknown") {
      return;
    }

    state.stale = freshness === "stale";
    state.staleRemoteNotes = state.stale ? remote?.notes ?? [] : [];
    renderStaleBanner();
  }

  async function publish() {
    if (state.publishing) {
      return;
    }

    if (!state.token) {
      setPublishStatus("先在「登录」卡片里保存一个 GitHub token 才能发布。", "warning");
      return;
    }

    if (!state.dirty) {
      if (formIsUnstaged()) {
        setPublishStatus("正文还没收进列表：先点「收进列表」，再点「发布到 GitHub」。", "warning");
      } else {
        setPublishStatus("没有需要发布的修改，网站已经是最新的。", "success");
      }
      return;
    }

    // The staged list is publishable, but the open form still holds edits
    // that this publish would NOT include — make that explicit instead of
    // letting the success dialog imply everything went live.
    if (
      formIsUnstaged() &&
      !window.confirm("当前正文还没收进列表，这次发布不会包含它。仍然只发布列表里已收进的修改吗？")
    ) {
      setPublishStatus("先点「收进列表」再发布，正文就会一起上线。", "warning");
      return;
    }

    const publishButtonLabel = elements.publishButton?.textContent || "发布到 GitHub";
    const publishButtonTopLabel = elements.publishButtonTop?.textContent || "发布到 GitHub";
    state.publishing = true;
    state.readId += 1;
    // The list sent by this request must stay fixed. The author can still
    // start a new form and type while waiting for GitHub.
    elements.saveNoteButton.disabled = true;
    elements.saveAsNewButton.disabled = true;
    elements.reloadButton.disabled = true;
    renderList();

    if (elements.publishButton) {
      elements.publishButton.disabled = true;
      elements.publishButton.textContent = "正在发布……";
      elements.publishButton.setAttribute("aria-busy", "true");
    }

    if (elements.publishButtonTop) {
      elements.publishButtonTop.disabled = true;
      elements.publishButtonTop.textContent = "正在发布……";
      elements.publishButtonTop.setAttribute("aria-busy", "true");
    }

    try {
      if (!state.remoteKnown) {
        // The initial read failed, so the local list may be missing notes that
        // already live on GitHub. Resolve provisional addresses before PUT.
        setPublishStatus("先和 GitHub 同步一次，避免覆盖已发布的小记……");

        let remote;

        try {
          remote = await fetchRemote();
        } catch (error) {
          setPublishStatus(
            error.tokenRejected
              ? `${error.message}这次没有发布，你的草稿不受影响。`
              : "现在连不上 GitHub，为了不覆盖网站上已有的小记，这次没有发布。稍后再试试。",
            "error"
          );
          return;
        }

        applyRemote(remote);
      }

      // A restored draft can contain a staged list created by an older editor.
      // Canonicalize the whole outgoing collection, not only the open form.
      state.notes = canonicalizeNotesMarkdown(state.notes);
      // Check the entire outgoing list, including legacy drafts and synced
      // edits. The PUT below stays conditional on this same snapshot's SHA.
      const changes = findMergeConflicts(state.notes, state.remoteNotes);
      if (changes.length) {
        const names = changes.map(({ slug, title }) => {
          const original = state.remoteNotes.find(note => note.slug === slug);
          return `${original.date}《${original.title}》${title === original.title ? "" : ` → 《${title}》`}`;
        });
        if (!window.confirm(`这次发布会改写以下已发布的小记，并沿用原配图：\n${names.join("\n")}\n\n确定改写吗？如果想保留两篇，请取消并选择「另存为新篇，保留原文」。`)) {
          setPublishStatus("已取消发布。若想保留两篇，请在要拆分的小记中选择「另存为新篇，保留原文」。", "warning");
          return;
        }
      }
      const revision = state.revision;
      setPublishStatus("正在提交到 GitHub……");

      const body = {
        message: elements.commitMessageInput.value.trim() || "更新猪猪小记",
        content: toBase64(`${JSON.stringify({ notes: state.notes }, null, 2)}\n`),
        branch: BRANCH
      };

      if (state.sha) {
        body.sha = state.sha;
      }

      const response = await fetch(apiBase, {
        method: "PUT",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${state.token}`,
          "Content-Type": "application/json",
          "X-GitHub-Api-Version": "2022-11-28"
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => ({}));
        const detail = errorPayload?.message || `GitHub 返回 ${response.status}。`;

        if (response.status === 409 || response.status === 422) {
          state.stale = true;
          state.staleRemoteNotes = [];
          state.acknowledgedConflicts = [];
          renderStaleBanner();
          throw new Error(`${detail} 列表修改已保留，请先点「同步最新内容」再试。`);
        }

        throw githubError(response, detail);
      }

      const payload = await response.json();
      state.sha = payload.content?.sha || state.sha;
      state.dirty = false;
      state.remoteNotes = state.notes;
      state.newSlugs = [];
      markRemoteFresh();
      if (!formIsUnstaged() && revision === state.revision) {
        state.editingSlug = null;
        fillForm(null);
        clearDraft();
        setStatus(elements.editorStatus, "已发布，下一篇会单独保存。", "success");
      } else {
        // Preserve even a partial title typed while the PUT was in flight.
        saveDraft();
        setStatus(elements.editorStatus, "当前表单已保留，未收进列表的内容仍是草稿。", "warning");
      }

      setPublishStatus(
        `已发布！GitHub Pages 部署大约需要 1–2 分钟，之后就能在 ${LIVE_NOTES_URL} 看到。`,
        "success"
      );
      showPublishSuccess();
    } finally {
      state.publishing = false;
      elements.saveNoteButton.disabled = false;
      elements.saveAsNewButton.disabled = false;
      elements.reloadButton.disabled = false;
      renderList();

      if (elements.publishButton) {
        elements.publishButton.disabled = false;
        elements.publishButton.textContent = publishButtonLabel;
        elements.publishButton.removeAttribute("aria-busy");
      }

      if (elements.publishButtonTop) {
        elements.publishButtonTop.disabled = false;
        elements.publishButtonTop.textContent = publishButtonTopLabel;
        elements.publishButtonTop.removeAttribute("aria-busy");
      }
    }
  }

  async function restoreDraft() {
    const local = readLocalDraft();
    if (draftHasContent(local)) restoreForm(local, "local");
    else fillForm(null);
    const revision = state.revision;
    let cloud = null;

    try {
      cloud = await fetchCloudDraft();
    } catch {
      // Offline or API hiccup — fall back to the local tier.
    }

    // A local click or keystroke always wins over a late startup response.
    if (revision !== state.revision || state.publishing || state.remoteKnown) return;
    const source = chooseDraftSource(local, cloud);
    state.canClearCloud = source === "cloud" ||
      (source === "local" && local.editingSlug === cloud?.editingSlug);
    if (source === "cloud") restoreForm(cloud, "cloud");
  }

  function restoreForm(draft, source) {
    state.editingSlug = draft.editingSlug;
    state.newSlugs = draft.newSlugs;
    state.notes = draft.stagedNotes;
    state.dirty = draft.stagedDirty;
    renderList();
    elements.titleInput.value = draft.form.title;
    elements.dateInput.value = draft.form.date || todayString();
    elements.moodInput.value = draft.form.mood;
    elements.bodyInput.value = draft.form.body;
    updatePreview();

    if (draft.stagedDirty) {
      setPublishStatus("恢复了还没发布的列表修改，记得点「发布到 GitHub」。", "warning");
    } else {
      setPublishStatus("草稿还没收进列表。");
    }

    setStatus(
      elements.editorStatus,
      source === "cloud"
        ? "已从 GitHub 云端草稿恢复（比本浏览器的记录更新）。"
        : "已恢复本地草稿（每次输入都会自动保存）。",
      "success"
    );
  }

  elements.saveTokenButton?.addEventListener("click", saveToken);
  elements.clearTokenButton?.addEventListener("click", clearToken);
  elements.newNoteButton?.addEventListener("click", startNewNote);
  elements.saveNoteButton?.addEventListener("click", () => saveCurrent());
  elements.saveAsNewButton?.addEventListener("click", () => saveCurrent(true));
  elements.deleteNoteButton?.addEventListener("click", () => {
    startNewNote();
  });
  elements.toggleListButton?.addEventListener("click", () => {
    state.listExpanded = !state.listExpanded;
    persistListExpanded();
    renderList();
  });
  elements.reloadButton?.addEventListener("click", async () => {
    if (
      state.dirty &&
      !window.confirm("重新读取会丢掉列表里还没发布的修改（正文草稿不受影响），继续吗？")
    ) {
      return;
    }

    try {
      // The author just confirmed discarding staged edits, so this reload
      // replaces the list outright instead of merging.
      await fetchNotes({ discardLocal: true });
    } catch (error) {
      console.error(error);
      setStatus(elements.listStatus, error.message, "error");
    }
  });

  // Unlike 「重新读取」 this never discards: staged-but-unpublished edits stay
  // on top and the remote list is merged underneath, which is exactly what the
  // banner promises.
  elements.staleSyncButton?.addEventListener("click", async () => {
    if (elements.staleSyncButton.disabled || state.publishing) {
      return;
    }

    const readId = ++state.readId;
    elements.staleSyncButton.disabled = true;
    elements.staleSyncButton.setAttribute("aria-busy", "true");
    setStatus(elements.listStatus, "正在从 GitHub 读取小记……");

    try {
      // Fetch first and judge *this* snapshot. The banner may have been drawn
      // against an older read, and the remote can move again in between — if
      // that introduced a conflict the notice never named, merging now would
      // overwrite it silently, and worse, adopting the new sha would remove
      // the 409 that would otherwise have stopped the publish.
      const remote = await fetchRemote();
      if (readId !== state.readId) return;
      const conflicts = pendingConflicts(remote.notes);
      const unseen = findUnacknowledgedConflicts(conflicts, state.acknowledgedConflicts);

      if (unseen.length) {
        state.stale = true;
        state.staleRemoteNotes = remote.notes;
        renderStaleBanner();
        setStatus(
          elements.listStatus,
          "刚才网站上又有了新的改动，已更新上面的提示：确认过再点一次「同步最新内容」。",
          "warning"
        );
        return;
      }

      applyRemote(remote, { discardLocal: false });
    } catch (error) {
      console.error(error);
      setStatus(elements.listStatus, readFailureMessage(error), "error");
    } finally {
      elements.staleSyncButton.disabled = false;
      elements.staleSyncButton.removeAttribute("aria-busy");
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      return;
    }

    checkRemoteFreshness().catch((error) => {
      console.error(error);
    });
  });

  async function handlePublishClick() {
    try {
      await publish();
    } catch (error) {
      console.error(error);
      setPublishStatus(error.message, "error");
    }
  }

  elements.publishButton?.addEventListener("click", handlePublishClick);
  elements.publishButtonTop?.addEventListener("click", handlePublishClick);

  for (const field of [elements.titleInput, elements.dateInput, elements.moodInput, elements.bodyInput]) {
    field?.addEventListener("input", () => {
      updatePreview();
      saveDraft();
    });
  }

  elements.backupDraftButton?.addEventListener("click", () => {
    backupDraftToCloud({ manual: true }).catch((error) => {
      setStatus(elements.draftStatus, `云端备份失败：${error.message}`, "warning");
    });
  });

  document.addEventListener("visibilitychange", () => {
    // Leaving the page (tab switch, close) flushes a pending backup early.
    if (document.visibilityState === "hidden" && state.cloudDirty && state.token) {
      backupDraftToCloud({ keepalive: true }).catch(() => {});
    }
  });

  window.addEventListener("beforeunload", (event) => {
    if (state.dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  try {
    state.listExpanded = window.localStorage.getItem(LIST_EXPANDED_STORAGE_KEY) === "1";
  } catch {
    // Storage blocked — start collapsed.
  }

  loadToken();
  (async () => {
    await restoreDraft();
    if (state.remoteKnown || state.publishing) return;

    try {
      await fetchNotes();
    } catch (error) {
      console.error(error);
      setStatus(elements.listStatus, error.message, "error");
    }
  })();
}
