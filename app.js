const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const searchToggle = document.getElementById("search-toggle");
const searchPanel = document.getElementById("search-panel");
const searchInput = document.getElementById("search-input");
const searchCount = document.getElementById("search-count");
const emptyState = document.getElementById("empty-state");
const progressBar = document.getElementById("progress-bar");
const progressLabel = document.getElementById("progress-label");
const backToTop = document.getElementById("back-to-top");
const toast = document.getElementById("toast");
const chapters = [...document.querySelectorAll(".chapter, .review-section")];
const completeButtons = [...document.querySelectorAll(".complete-button")];
const chapterLinks = [...document.querySelectorAll(".chapter-link")];
const checklistInputs = [...document.querySelectorAll(".checklist input")];
const noteForm = document.getElementById("note-form");
const noteTitle = document.getElementById("note-title");
const noteCourse = document.getElementById("note-course");
const noteDate = document.getElementById("note-date");
const noteContent = document.getElementById("note-content");
const noteTags = document.getElementById("note-tags");
const editorMode = document.getElementById("editor-mode");
const draftState = document.getElementById("draft-state");
const saveNoteLabel = document.getElementById("save-note-label");
const clearEditorButton = document.getElementById("clear-editor");
const noteFormMessage = document.getElementById("note-form-message");
const noteList = document.getElementById("note-list");
const libraryEmpty = document.getElementById("library-empty");
const librarySummary = document.getElementById("library-summary");
const studentNoteCount = document.getElementById("student-note-count");
const noteLibrarySearch = document.getElementById("note-library-search");
const importNotesButton = document.getElementById("import-notes");
const noteImportFile = document.getElementById("note-import-file");
const exportAllNotesButton = document.getElementById("export-all-notes");

const storageKeys = {
  theme: "open-notes-theme",
  chapters: "open-notes-completed-chapters",
  checklist: "open-notes-checklist",
  classNotes: "open-notes-class-notes",
  classNotesDraft: "open-notes-class-notes-draft",
};

function readStoredArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveStoredArray(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The page still works when storage is unavailable.
  }
}

function setTheme(theme) {
  root.dataset.theme = theme;
  const isDark = theme === "dark";
  themeToggle.setAttribute("aria-label", isDark ? "切换浅色模式" : "切换深色模式");
  try {
    localStorage.setItem(storageKeys.theme, theme);
  } catch {
    // Ignore storage restrictions.
  }
}

let savedTheme = "";
try {
  savedTheme = localStorage.getItem(storageKeys.theme) || "";
} catch {
  savedTheme = "";
}

setTheme(savedTheme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

themeToggle.addEventListener("click", () => {
  setTheme(root.dataset.theme === "dark" ? "light" : "dark");
});

searchToggle.addEventListener("click", () => {
  const isOpen = searchToggle.getAttribute("aria-expanded") === "true";
  searchToggle.setAttribute("aria-expanded", String(!isOpen));
  searchPanel.hidden = isOpen;
  if (!isOpen) {
    window.setTimeout(() => searchInput.focus(), 50);
  } else {
    searchInput.value = "";
    filterChapters("");
  }
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("is-visible"), 1800);
}

function getLocalToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createNoteId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `note-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseTags(value) {
  const tags = Array.isArray(value)
    ? value
    : String(value || "").split(/[,，]/);
  return [...new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 8);
}

function normalizeNote(note) {
  if (!note || typeof note !== "object") return null;
  const title = String(note.title || "").trim().slice(0, 80);
  if (!title) return null;
  const now = new Date().toISOString();
  return {
    id: String(note.id || createNoteId()),
    title,
    course: String(note.course || "").trim().slice(0, 50),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(note.date || "")) ? String(note.date) : "",
    content: String(note.content || "").slice(0, 50000),
    tags: parseTags(note.tags),
    createdAt: String(note.createdAt || now),
    updatedAt: String(note.updatedAt || now),
  };
}

let classNotes = readStoredArray(storageKeys.classNotes)
  .map(normalizeNote)
  .filter(Boolean);
let activeNoteId = null;
let draftSaveTimer;

function persistClassNotes() {
  saveStoredArray(storageKeys.classNotes, classNotes);
}

function setDraftState(message, isSaved = false) {
  draftState.textContent = message;
  draftState.classList.toggle("is-saved", isSaved);
}

function setNoteFormMessage(message = "") {
  noteFormMessage.textContent = message;
}

function formatNoteDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
  }).format(date);
}

function getEditorNote() {
  return {
    title: noteTitle.value.trim(),
    course: noteCourse.value.trim(),
    date: noteDate.value,
    content: noteContent.value,
    tags: parseTags(noteTags.value),
  };
}

function saveDraft() {
  const note = getEditorNote();
  const hasInput = Boolean(note.title || note.content || note.course || note.tags.length);
  try {
    if (!hasInput) {
      localStorage.removeItem(storageKeys.classNotesDraft);
      setDraftState("等待输入");
      return;
    }
    localStorage.setItem(storageKeys.classNotesDraft, JSON.stringify({
      ...note,
      activeNoteId,
    }));
    setDraftState("草稿已自动保存", true);
  } catch {
    setDraftState("当前浏览器禁止自动保存");
  }
}

function scheduleDraftSave() {
  setDraftState("正在保存草稿…");
  window.clearTimeout(draftSaveTimer);
  draftSaveTimer = window.setTimeout(saveDraft, 450);
}

function resetEditor({ keepDraft = false } = {}) {
  noteForm.reset();
  noteDate.value = getLocalToday();
  activeNoteId = null;
  editorMode.textContent = "新建笔记";
  saveNoteLabel.textContent = "保存笔记";
  setNoteFormMessage();
  setDraftState("等待输入");
  window.clearTimeout(draftSaveTimer);
  if (!keepDraft) {
    try {
      localStorage.removeItem(storageKeys.classNotesDraft);
    } catch {
      // Ignore storage restrictions.
    }
  }
  renderClassNotes();
  noteTitle.focus();
}

function loadNoteIntoEditor(note) {
  window.clearTimeout(draftSaveTimer);
  activeNoteId = note.id;
  noteTitle.value = note.title;
  noteCourse.value = note.course;
  noteDate.value = note.date;
  noteContent.value = note.content;
  noteTags.value = note.tags.join(", ");
  editorMode.textContent = "编辑已有笔记";
  saveNoteLabel.textContent = "更新笔记";
  setDraftState("已载入已保存笔记", true);
  setNoteFormMessage();
  renderClassNotes();
}

function createNoteAction(label, action, note) {
  const button = document.createElement("button");
  button.className = "note-action";
  button.type = "button";
  button.textContent = label;
  button.dataset.action = action;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    if (action === "export") exportNoteAsMarkdown(note);
    if (action === "delete") deleteNote(note);
  });
  return button;
}

function createNoteCard(note) {
  const item = document.createElement("article");
  item.className = "note-item";
  item.classList.toggle("is-active", note.id === activeNoteId);

  const openButton = document.createElement("button");
  openButton.className = "note-open";
  openButton.type = "button";
  openButton.setAttribute("aria-label", `编辑笔记：${note.title}`);

  const top = document.createElement("div");
  top.className = "note-item-top";
  const title = document.createElement("h4");
  title.textContent = note.title;
  const time = document.createElement("time");
  time.dateTime = note.date || note.updatedAt;
  time.textContent = formatNoteDate(note.date || note.updatedAt.slice(0, 10));
  top.append(title, time);

  const meta = document.createElement("div");
  meta.className = "note-meta";
  if (note.course) {
    const course = document.createElement("span");
    course.textContent = note.course;
    meta.append(course);
  }
  if (note.tags.length) {
    const tagCount = document.createElement("span");
    tagCount.textContent = `${note.tags.length} 个标签`;
    meta.append(tagCount);
  }

  const excerpt = document.createElement("p");
  excerpt.className = "note-excerpt";
  excerpt.textContent = note.content.trim() || "暂无正文内容";

  openButton.append(top, meta, excerpt);
  openButton.addEventListener("click", () => loadNoteIntoEditor(note));
  item.append(openButton);

  if (note.tags.length) {
    const tags = document.createElement("div");
    tags.className = "note-tags";
    note.tags.forEach((tag) => {
      const tagNode = document.createElement("span");
      tagNode.textContent = tag;
      tags.append(tagNode);
    });
    item.append(tags);
  }

  const actions = document.createElement("div");
  actions.className = "note-item-actions";
  actions.append(
    createNoteAction("导出 Markdown", "export", note),
    createNoteAction("删除", "delete", note),
  );
  item.append(actions);
  return item;
}

function renderClassNotes() {
  const query = noteLibrarySearch.value.trim().toLocaleLowerCase("zh-CN");
  const sortedNotes = [...classNotes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const visibleNotes = sortedNotes.filter((note) => {
    if (!query) return true;
    return [note.title, note.course, note.content, note.tags.join(" ")]
      .join(" ")
      .toLocaleLowerCase("zh-CN")
      .includes(query);
  });

  noteList.replaceChildren();
  visibleNotes.forEach((note) => noteList.append(createNoteCard(note)));

  studentNoteCount.textContent = String(classNotes.length);
  exportAllNotesButton.disabled = classNotes.length === 0;
  librarySummary.textContent = classNotes.length
    ? `共 ${classNotes.length} 篇${query ? `，找到 ${visibleNotes.length} 篇` : ""}`
    : "暂无笔记";

  const isEmpty = visibleNotes.length === 0;
  libraryEmpty.hidden = !isEmpty;
  if (isEmpty && classNotes.length > 0) {
    libraryEmpty.querySelector("strong").textContent = "没有找到匹配笔记";
    libraryEmpty.querySelector("p").textContent = "试试搜索其他关键词，或清空搜索框。";
  } else {
    libraryEmpty.querySelector("strong").textContent = "还没有课堂笔记";
    libraryEmpty.querySelector("p").textContent = "写下第一篇课堂记录，它会自动保存在这里。";
  }
}

function deleteNote(note) {
  const confirmed = window.confirm(`确定删除“${note.title}”吗？此操作无法撤销。`);
  if (!confirmed) return;
  classNotes = classNotes.filter((item) => item.id !== note.id);
  persistClassNotes();
  if (activeNoteId === note.id) resetEditor();
  renderClassNotes();
  showToast("课堂笔记已删除");
}

function safeFileName(value) {
  return value
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60) || "课堂笔记";
}

function downloadFile(content, fileName, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportNoteAsMarkdown(note) {
  const markdown = [
    `# ${note.title}`,
    "",
    note.course ? `- 课程：${note.course}` : "",
    note.date ? `- 日期：${note.date}` : "",
    note.tags.length ? `- 标签：${note.tags.join("、")}` : "",
    "",
    "---",
    "",
    note.content || "",
    "",
  ].filter((line) => line !== null).join("\n");
  downloadFile(markdown, `${safeFileName(note.title)}.md`, "text/markdown;charset=utf-8");
  showToast("Markdown 备份已导出");
}

noteForm.addEventListener("input", scheduleDraftSave);
noteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const editorNote = getEditorNote();
  if (!editorNote.title) {
    noteTitle.focus();
    setNoteFormMessage("请先填写笔记标题");
    return;
  }

  const now = new Date().toISOString();
  if (activeNoteId) {
    classNotes = classNotes.map((note) => note.id === activeNoteId
      ? { ...note, ...editorNote, updatedAt: now }
      : note);
    setNoteFormMessage("笔记已更新");
    showToast("课堂笔记已更新");
  } else {
    const note = normalizeNote({
      ...editorNote,
      id: createNoteId(),
      createdAt: now,
      updatedAt: now,
    });
    classNotes.push(note);
    activeNoteId = note.id;
    setNoteFormMessage("笔记已保存");
    showToast("课堂笔记已保存");
  }

  persistClassNotes();
  window.clearTimeout(draftSaveTimer);
  editorMode.textContent = "编辑已有笔记";
  saveNoteLabel.textContent = "更新笔记";
  setDraftState("已保存", true);
  try {
    localStorage.removeItem(storageKeys.classNotesDraft);
  } catch {
    // Ignore storage restrictions.
  }
  renderClassNotes();
});

clearEditorButton.addEventListener("click", () => resetEditor());
noteLibrarySearch.addEventListener("input", renderClassNotes);

exportAllNotesButton.addEventListener("click", () => {
  const backup = {
    app: "开放课程笔记",
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: classNotes,
  };
  downloadFile(
    JSON.stringify(backup, null, 2),
    `课堂笔记备份-${getLocalToday()}.json`,
    "application/json;charset=utf-8",
  );
  showToast("全部笔记备份已导出");
});

importNotesButton.addEventListener("click", () => noteImportFile.click());
noteImportFile.addEventListener("change", async () => {
  const [file] = noteImportFile.files;
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const importedNotes = (Array.isArray(data) ? data : data.notes)
      ?.map(normalizeNote)
      .filter(Boolean) || [];
    if (!importedNotes.length) throw new Error("No valid notes");

    const notesById = new Map(classNotes.map((note) => [note.id, note]));
    importedNotes.forEach((note) => notesById.set(note.id, note));
    classNotes = [...notesById.values()];
    persistClassNotes();
    renderClassNotes();
    showToast(`已导入 ${importedNotes.length} 篇笔记`);
  } catch {
    showToast("导入失败：请选择本页面导出的 JSON 备份");
  } finally {
    noteImportFile.value = "";
  }
});

noteDate.value = getLocalToday();
try {
  const draft = JSON.parse(localStorage.getItem(storageKeys.classNotesDraft) || "null");
  if (draft && typeof draft === "object") {
    noteTitle.value = String(draft.title || "");
    noteCourse.value = String(draft.course || "");
    noteDate.value = String(draft.date || getLocalToday());
    noteContent.value = String(draft.content || "");
    noteTags.value = parseTags(draft.tags).join(", ");
    if (draft.activeNoteId && classNotes.some((note) => note.id === draft.activeNoteId)) {
      activeNoteId = draft.activeNoteId;
      editorMode.textContent = "编辑已有笔记";
      saveNoteLabel.textContent = "更新笔记";
    }
    setDraftState("已恢复上次草稿", true);
  }
} catch {
  setDraftState("等待输入");
}
renderClassNotes();

function filterChapters(query) {
  const normalized = query.trim().toLocaleLowerCase("zh-CN");
  let visibleCount = 0;

  chapters.forEach((section) => {
    const searchableText = `${section.textContent} ${section.dataset.search || ""}`.toLocaleLowerCase("zh-CN");
    const isMatch = !normalized || searchableText.includes(normalized);
    section.hidden = !isMatch;
    if (isMatch) visibleCount += 1;
  });

  emptyState.hidden = visibleCount > 0;
  searchCount.textContent = normalized ? `${visibleCount} 个结果` : "";
}

searchInput.addEventListener("input", (event) => {
  filterChapters(event.target.value);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && document.activeElement !== searchInput) {
    event.preventDefault();
    if (searchPanel.hidden) searchToggle.click();
  }
  if (event.key === "Escape" && !searchPanel.hidden) {
    searchToggle.click();
  }
});

function updateProgress() {
  const completed = readStoredArray(storageKeys.chapters);
  const percent = Math.round((completed.length / completeButtons.length) * 100);
  progressBar.style.width = `${percent}%`;
  progressLabel.textContent = `${percent}%`;
}

const savedChapters = readStoredArray(storageKeys.chapters);
completeButtons.forEach((button) => {
  const chapterId = button.dataset.chapter;
  const isComplete = savedChapters.includes(chapterId);
  button.setAttribute("aria-pressed", String(isComplete));
  button.querySelector(".button-label").textContent = isComplete ? "已掌握" : "标记已掌握";
  button.addEventListener("click", () => {
    const current = readStoredArray(storageKeys.chapters);
    const wasComplete = current.includes(chapterId);
    const next = wasComplete
      ? current.filter((id) => id !== chapterId)
      : [...current, chapterId];
    saveStoredArray(storageKeys.chapters, next);
    button.setAttribute("aria-pressed", String(!wasComplete));
    button.querySelector(".button-label").textContent = !wasComplete ? "已掌握" : "标记已掌握";
    showToast(!wasComplete ? "已标记为掌握" : "已取消掌握标记");
    updateProgress();
  });
});
updateProgress();

const savedChecklist = readStoredArray(storageKeys.checklist);
checklistInputs.forEach((input, index) => {
  input.checked = savedChecklist.includes(index);
  input.addEventListener("change", () => {
    const values = checklistInputs
      .map((item, itemIndex) => item.checked ? itemIndex : null)
      .filter((item) => item !== null);
    saveStoredArray(storageKeys.checklist, values);
  });
});

const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    const id = entry.target.id;
    chapterLinks.forEach((link) => {
      link.classList.toggle("is-active", link.getAttribute("href") === `#${id}`);
    });
  });
}, {
  rootMargin: "-20% 0px -65% 0px",
  threshold: 0,
});

chapters.forEach((section) => sectionObserver.observe(section));

window.addEventListener("scroll", () => {
  backToTop.classList.toggle("is-visible", window.scrollY > 650);
}, { passive: true });

backToTop.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});
