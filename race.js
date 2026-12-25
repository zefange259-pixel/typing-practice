const root = document.documentElement;
const API = root.dataset.raceApi;
const get = (id) => document.getElementById(id);
const elements = Object.fromEntries([
  "nickname", "start", "race-form", "race-input", "passage", "race-viewport", "time", "words", "accuracy",
  "status", "race-message", "progress-fill", "progress", "board-body", "board-status", "previous", "next", "page",
  "retry"
].map((name) => [name, get(name)]));

let game = null;
let page = 1;
let boardCall = 0;
let pendingScore = null;
let busy = false;

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}
const player = read("keyform.race.player") || globalThis.crypto.randomUUID();
save("keyform.race.player", player);
elements.nickname.value = read("keyform.race.nickname") || "";

async function request(path, body) {
  const response = await fetch(API + path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  } : undefined);
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "unavailable");
  }
  return response.json();
}

function getWords() {
  if (!game?.typed) return 0;
  const count = game.typed.split(" ").length - 1;
  return (game.text[game.typed.length] === " " || game.typed.length === game.text.length) &&
    !game.typed.endsWith(" ") ? count + 1 : count;
}

function metrics() {
  if (!game) return;
  const remaining = Math.max(0, game.deadline - performance.now());
  const attempts = game.typed.length + game.mistakes;
  elements.time.textContent = Math.ceil(remaining / 1000);
  elements.words.textContent = getWords();
  elements.accuracy.textContent = attempts ? Math.round(100 * game.typed.length / attempts) : "—";
  const progress = Math.floor(100 * (1 - remaining / 30_000));
  elements["progress-fill"].style.width = progress + "%";
  elements.progress.setAttribute("aria-valuenow", progress);
  if (remaining === 0 && game.active) void endRound();
}

function renderText() {
  const fragment = document.createDocumentFragment();
  const tokens = game.text.match(/[^ ]+ */g) || [];
  const visible = tokens.slice(0, 260);
  for (const token of visible) {
    const word = document.createElement("span");
    word.className = "word";
    for (const letter of token) {
      const node = document.createElement("span");
      node.className = "char";
      node.textContent = letter;
      game.nodes.push(node);
      word.append(node);
    }
    fragment.append(word);
  }
  elements.passage.replaceChildren(fragment);
  moveCursor();
}

function moveCursor() {
  const node = game.nodes[game.typed.length];
  if (!node) return;
  node.classList.add("current");
  const lineHeight = Number.parseFloat(getComputedStyle(elements.passage).lineHeight);
  const scroll = Math.max(0, node.parentElement.offsetTop - lineHeight - 15);
  elements.passage.style.transform = "translateY(" + -scroll + "px)";
}

function type(letter) {
  if (!game?.active) return;
  if (performance.now() >= game.deadline) {
    void endRound();
    return;
  }
  const current = game.nodes[game.typed.length];
  if (!current || game.typed.length >= 1200) return;
  window.keyformSound?.play(letter);
  if (letter !== game.text[game.typed.length]) {
    game.mistakes += 1;
    current.classList.add("wrong");
  } else {
    current.classList.remove("wrong", "current");
    current.classList.add("correct");
    game.typed += letter;
    moveCursor();
  }
  metrics();
}

async function startRound(event) {
  event.preventDefault();
  if (busy || game?.active) return;
  const nickname = elements.nickname.value.trim();
  if (!/^[\p{L}\p{M}\p{N} ._-]{1,20}$/u.test(nickname)) {
    elements["race-message"].textContent = "昵称限 1–20 个字，可使用文字、数字、空格、点、下划线和短横线。";
    return;
  }
  busy = true;
  elements.start.disabled = true;
  elements.retry.hidden = true;
  pendingScore = null;
  elements["race-message"].textContent = "正在连接竞速服务器…";
  try {
    const round = await request("/api/start", { player, nickname });
    save("keyform.race.nickname", nickname);
    game = { ...round, deadline: performance.now() + round.durationMs, typed: "", mistakes: 0, active: true, nodes: [] };
    elements.status.textContent = "竞速中";
    elements["race-input"].disabled = false;
    elements["race-input"].focus({ preventScroll: true });
    elements["race-message"].textContent = "按顺序输入。打错时直接按正确键继续。";
    renderText();
    metrics();
    game.timer = setInterval(metrics, 80);
  } catch (error) {
    elements["race-message"].textContent = error.message === "rate_limited"
      ? "开始太频繁，请等一分钟再试。"
      : "竞速服务器暂时无法连接，请稍后再试。";
    elements.start.disabled = false;
  } finally {
    busy = false;
  }
}

async function sendScore() {
  if (!pendingScore || busy) return;
  busy = true;
  elements.start.disabled = true;
  elements.retry.hidden = true;
  elements["race-message"].textContent = "正在提交成绩…";
  try {
    const result = await request("/api/finish", pendingScore);
    pendingScore = null;
    elements.words.textContent = result.words;
    elements.accuracy.textContent = result.accuracy;
    elements["race-message"].textContent = result.words
      ? "本轮完成 " + result.words + " 个单词，排行榜保留你的最佳成绩。"
      : "本轮没有完成完整单词。可以再跑一轮。";
    await showBoard(1);
  } catch (error) {
    if (error.message === "clock" || error.message === "session") {
      pendingScore = null;
      elements["race-message"].textContent = "本轮提交时间已失效，请重新开始。";
    } else {
      elements["race-message"].textContent = "未能提交本轮成绩，可以重试。";
      elements.retry.hidden = false;
    }
  } finally {
    busy = false;
    elements.start.disabled = false;
    elements.start.textContent = "再跑一轮";
  }
}

async function endRound() {
  if (!game.active) return;
  game.active = false;
  clearInterval(game.timer);
  elements["race-input"].disabled = true;
  elements.status.textContent = "已完成";
  pendingScore = { id: game.id, typed: game.typed, mistakes: game.mistakes };
  await sendScore();
}

async function showBoard(target) {
  const call = ++boardCall;
  elements["board-status"].textContent = "正在加载排行榜…";
  try {
    const data = await request("/api/leaderboard?page=" + target);
    if (call !== boardCall) return;
    page = data.page;
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    elements.page.textContent = "第 " + page + " / " + pages + " 页";
    const fragment = document.createDocumentFragment();
    for (const score of data.rows) {
      const row = document.createElement("tr");
      for (const [i, value] of [score.rank, score.name, score.words, score.accuracy + "%"].entries()) {
        const cell = document.createElement("td");
        if (i === 0) cell.className = "position";
        cell.textContent = value;
        row.append(cell);
      }
      fragment.append(row);
    }
    elements["board-body"].replaceChildren(fragment);
    elements.previous.disabled = page <= 1;
    elements.next.disabled = page >= pages;
    elements["board-status"].textContent = data.total ? "共 " + data.total + " 名参赛者" : "还没有成绩，来完成第一轮吧。";
  } catch {
    if (call === boardCall) elements["board-status"].textContent = "排行榜暂时无法加载。";
  }
}

elements["race-form"].addEventListener("submit", startRound);
elements.retry.addEventListener("click", sendScore);
elements.previous.addEventListener("click", () => showBoard(page - 1));
elements.next.addEventListener("click", () => showBoard(page + 1));

document.addEventListener("keydown", (event) => {
  if (!game?.active || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === "Backspace" && event.target === elements["race-input"]) {
    event.preventDefault();
    return;
  }
  if (!/^[\x20-\x7E]$/.test(event.key) || event.target.closest("button, a, select, #nickname")) return;
  event.preventDefault();
  if (!event.repeat) type(event.key);
});
elements["race-input"].addEventListener("beforeinput", (event) => {
  if (event.isComposing) return;
  if (event.cancelable) event.preventDefault();
  if (event.inputType === "insertText" && typeof event.data === "string" && /^[\x20-\x7E]$/.test(event.data)) type(event.data);
});
elements["race-input"].addEventListener("input", () => { elements["race-input"].value = ""; });
for (const event of ["paste", "drop"]) elements["race-input"].addEventListener(event, (input) => input.preventDefault());
window.addEventListener("resize", () => { if (game?.active) moveCursor(); });
showBoard(1);
