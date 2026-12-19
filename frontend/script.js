// ---- Backend config (Express API not built yet) ----
// Expected: POST { sessionId, question }  ->  { answer }
const API_URL = "http://localhost:3000/api/chat";

// ---- Elements ----
const $ = (id) => document.getElementById(id);
const stream = $("stream"), thread = $("thread"), welcome = $("welcome");
const input = $("input"), sendBtn = $("send"), historyEl = $("history");
const sidebar = $("sidebar"), scrim = $("scrim"), titleEl = $("chatTitle");

// ---- State ----
let chats = load();
let activeId = null;
let busy = false;

function load() {
  try { return JSON.parse(localStorage.getItem("dsa-chats")) || []; } catch { return []; }
}
function save() {
  try { localStorage.setItem("dsa-chats", JSON.stringify(chats)); } catch {}
}
const active = () => chats.find((c) => c.id === activeId);

// ---- Rendering helpers ----
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Gemini kabhi-kabhi $O(\\log n)$ jaisa LaTeX deta hai; use plain text bana do
const math = (s) => s.replace(/\$([^$\n]+)\$/g, (_, m) => m
  .replace(/\\text\{([^}]*)\}/g, "$1").replace(/\\(cdot|times)/g, "\u00d7")
  .replace(/\\leq?\b/g, "\u2264").replace(/\\geq?\b/g, "\u2265")
  .replace(/\\Theta/g, "\u0398").replace(/\\Omega/g, "\u03a9")
  .replace(/\\([a-zA-Z]+)/g, "$1").replace(/[{}]/g, ""));
const inline = (s) => s.split(/(`[^`]+`)/g).map((p) =>
  p.length > 1 && p[0] === "`" && p.endsWith("`")
    ? `<code>${esc(p.slice(1, -1))}</code>`
    : esc(math(p)).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
).join("");

function block(text) {
  const out = []; let list = null;
  const flush = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; } };
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (m) {
      const tag = /^\s*\d/.test(line) ? "ol" : "ul";
      if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; }
      list.items.push(m[1]);
    } else { flush(); if (line.trim()) out.push(`<p>${inline(line)}</p>`); }
  }
  flush();
  return out.join("");
}
function markdown(src) {
  return src.split(/```(?:\w+)?\n?([\s\S]*?)```/g)
    .map((p, i) => (i % 2 ? `<pre><code>${esc(p.trim())}</code></pre>` : block(p))).join("");
}

function addMessage(role, text, title) {
  const el = document.createElement("div");
  el.className = `msg ${role === "user" ? "user" : "ai"}${role === "error" ? " err" : ""}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  if (role === "user") bubble.textContent = text;
  else if (role === "error") bubble.innerHTML = `<strong>${esc(title || "Something went wrong.")}</strong><p>${inline(text)}</p>`;
  else bubble.innerHTML = markdown(text) + (/^I could not find the answer/i.test(text.trim()) ? "" : `<span class="source">From Dsa.pdf</span>`);
  el.appendChild(bubble);
  thread.appendChild(el);
  stream.scrollTop = stream.scrollHeight;
  return el;
}

function showLoading() {
  const el = document.createElement("div");
  el.className = "msg ai";
  el.innerHTML = `<div class="bubble loading"><span class="bars"><i></i><i></i><i></i></span>Searching Dsa.pdf</div>`;
  thread.appendChild(el);
  stream.scrollTop = stream.scrollHeight;
  return el;
}

// ---- Sidebar / chat switching ----
function renderHistory() {
  historyEl.innerHTML = "";
  if (!chats.length) { historyEl.innerHTML = `<p class="history-empty">No chats yet</p>`; return; }
  [...chats].reverse().forEach((c) => {
    const row = document.createElement("div");
    row.className = "h-item" + (c.id === activeId ? " active" : "");
    const t = document.createElement("button");
    t.className = "h-title"; t.type = "button"; t.textContent = c.title;
    t.onclick = () => { openChat(c.id); closeSidebar(); };
    const d = document.createElement("button");
    d.className = "h-del"; d.type = "button"; d.textContent = "\u00d7"; d.setAttribute("aria-label", "Delete chat");
    d.onclick = () => deleteChat(c.id);
    row.append(t, d);
    historyEl.appendChild(row);
  });
}

function openChat(id) {
  activeId = id;
  thread.innerHTML = "";
  const c = active();
  welcome.style.display = c && c.messages.length ? "none" : "";
  titleEl.textContent = c ? c.title : "New chat";
  if (c) c.messages.forEach((m) => addMessage(m.role, m.text));
  renderHistory();
}

function newChat() {
  activeId = null;
  thread.innerHTML = "";
  welcome.style.display = "";
  titleEl.textContent = "New chat";
  renderHistory();
  input.focus();
}

function deleteChat(id) {
  chats = chats.filter((c) => c.id !== id);
  save();
  if (activeId === id) newChat(); else renderHistory();
}

function openSidebar() { sidebar.classList.add("open"); scrim.classList.add("show"); }
function closeSidebar() { sidebar.classList.remove("open"); scrim.classList.remove("show"); }

// ---- Sending ----
async function send(question) {
  question = question.trim();
  if (!question || busy) return;

  if (!active()) {
    const id = String(Date.now());
    chats.push({ id, title: question.slice(0, 48), messages: [] });
    activeId = id;
    titleEl.textContent = chats[chats.length - 1].title;
  }
  const chat = active();
  welcome.style.display = "none";
  chat.messages.push({ role: "user", text: question });
  addMessage("user", question);
  save(); renderHistory();

  input.value = ""; resize(); setBusy(true);
  const loader = showLoading();

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: chat.id, question }),
    });
    if (!res.ok) {
      let msg = `Server replied with status ${res.status}.`;
      try { const j = await res.json(); if (j.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    const data = await res.json();
    if (typeof data.answer !== "string") throw new Error("Response had no `answer` field.");
    loader.remove();
    chat.messages.push({ role: "ai", text: data.answer });
    addMessage("ai", data.answer);
  } catch (err) {
    loader.remove();
    if (err instanceof TypeError) addMessage("error", `Start the Express server and check that \`${API_URL}\` is correct.`, "Could not reach the backend.");
    else addMessage("error", err.message, "The server returned an error.");
  } finally {
    save(); setBusy(false); input.focus();
  }
}

function setBusy(v) { busy = v; sendBtn.disabled = v || !input.value.trim(); }
function resize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; }

// ---- Events ----
input.addEventListener("input", () => { resize(); sendBtn.disabled = busy || !input.value.trim(); });
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
});
sendBtn.addEventListener("click", () => send(input.value));
$("newChat").addEventListener("click", () => { newChat(); closeSidebar(); });
$("menuBtn").addEventListener("click", openSidebar);
scrim.addEventListener("click", closeSidebar);
document.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => send(b.textContent)));

renderHistory();
