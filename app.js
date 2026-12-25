"use strict";

const lessons = {
  home: {
    label: "手位",
    opening: "asdf jkl; fjfj dkd kdk sls lol asdf jkl; ",
    phrases: [
      "fj dk sl a; asdf jkl;", "dad fad lad sad flask ask fall", "dksl fjf jfj as; ls;",
      "asdf fdsa jkl; ;lkj", "a s d f j k l ;", "fads lass dads fall",
      "fjdk sla; fdsa ;lkj", "salad fall ask flask lass"
    ]
  },
  words: {
    label: "英文",
    opening: "small steps build steady hands and quiet confidence ",
    phrases: [
      "keep your eyes on the next word", "relax your shoulders and find a rhythm",
      "a little focus makes practice easier", "we can make time for what matters",
      "the evening sky turns softly blue", "every line gives your fingers a fresh start",
      "choose a slower pace and type with care", "leave a little room for curiosity",
      "the lanterns glowed beside the canal", "take a breath and start again"
    ]
  },
  symbols: {
    label: "标点",
    opening: 'Note: "Slow is smooth." Ready? Begin! ',
    phrases: [
      'A (small) change, a big result.', "4 + 5 = 9; 12 - 3 = 9.", "[north, east, south, west]",
      "Email: hello@example.com", 'She asked, "Shall we begin?"', "Round #3: 98% accuracy.",
      "Open /docs/guide.txt.", "Tags: {practice, focus}.", "A & B cost $25.50 each."
    ]
  }
};

const rows = [
  [
    ["`", "~", "左手小指"], ["1", "!", "左手小指"], ["2", "@", "左手无名指"], ["3", "#", "左手中指"],
    ["4", "$", "左手食指"], ["5", "%", "左手食指"], ["6", "^", "右手食指"], ["7", "&", "右手食指"],
    ["8", "*", "右手中指"], ["9", "(", "右手无名指"], ["0", ")", "右手小指"], ["-", "_", "右手小指"],
    ["=", "+", "右手小指"], ["Backspace", "", "右手小指", 1.75]
  ],
  [
    ["Tab", "", "", 1.45], ["q", "Q", "左手小指"], ["w", "W", "左手无名指"], ["e", "E", "左手中指"],
    ["r", "R", "左手食指"], ["t", "T", "左手食指"], ["y", "Y", "右手食指"], ["u", "U", "右手食指"],
    ["i", "I", "右手中指"], ["o", "O", "右手无名指"], ["p", "P", "右手小指"],
    ["[", "{", "右手小指"], ["]", "}", "右手小指"], ["\\", "|", "右手小指", 1.3]
  ],
  [
    ["Caps", "", "", 1.7], ["a", "A", "左手小指"], ["s", "S", "左手无名指"], ["d", "D", "左手中指"],
    ["f", "F", "左手食指"], ["g", "G", "左手食指"], ["h", "H", "右手食指"], ["j", "J", "右手食指"],
    ["k", "K", "右手中指"], ["l", "L", "右手无名指"], [";", ":", "右手小指"],
    ["'", '"', "右手小指"], ["Enter", "", "", 2.05]
  ],
  [
    ["Shift L", "", "左手小指", 2.15], ["z", "Z", "左手小指"], ["x", "X", "左手无名指"],
    ["c", "C", "左手中指"], ["v", "V", "左手食指"], ["b", "B", "左手食指"], ["n", "N", "右手食指"],
    ["m", "M", "右手食指"], [",", "<", "右手中指"], [".", ">", "右手无名指"],
    ["/", "?", "右手小指"], ["Shift R", "", "右手小指", 2.6]
  ],
  [
    ["Ctrl", "", "", 1.35], ["Win", "", "", 1.25], ["Alt", "", "", 1.25],
    [" ", "", "拇指", 6.3], ["Alt", "", "", 1.25], ["Menu", "", "", 1.25], ["Ctrl", "", "", 1.35]
  ]
];

const get = (id) => document.getElementById(id);
const view = Object.fromEntries([
  "time", "wpm", "accuracy", "status", "progress", "progress-fill", "passage",
  "passage-viewport", "typing-input", "target-accessible", "practice-hint", "finish-panel",
  "finish-summary", "pause", "restart", "again", "keyboard", "finger-label", "history",
  "history-open", "history-empty", "history-table", "history-body"
].map((id) => [id, get(id)]));

const keyHints = new Map();
const specialLabels = { "Shift L": "Shift", "Shift R": "Shift", " ": "space", Backspace: "⌫", Enter: "↵" };
const historyKey = "keyform.history.v1";
const state = {
  mode: "home", seconds: 30, status: "idle", text: "", characters: [],
  typed: [], attempts: 0, correctAttempts: 0, matched: 0,
  elapsed: 0, runningSince: 0, timer: null, round: 0, lastPhrase: ""
};

function drawKeyboard() {
  for (const row of rows) {
    const line = document.createElement("div");
    line.className = "key-row";
    for (const [key, shifted, finger, weight = 1] of row) {
      const tile = document.createElement("div");
      tile.className = key === "f" || key === "j" ? "key rest" : "key";
      tile.style.setProperty("--weight", weight);
      if (shifted && shifted !== key.toUpperCase()) {
        const upper = document.createElement("small");
        upper.textContent = shifted;
        tile.append(upper);
      }
      const caption = document.createElement("span");
      caption.textContent = specialLabels[key] ?? (key.length === 1 ? key.toUpperCase() : key);
      tile.append(caption);
      if (finger) keyHints.set(key, { tile, finger, shift: "" });
      if (shifted) {
        keyHints.set(shifted, { tile, finger, shift: finger.startsWith("左") ? "Shift R" : "Shift L" });
      }
      line.append(tile);
    }
    view.keyboard.append(line);
  }
}

function appendText(text) {
  state.text += text;
  const fragment = document.createDocumentFragment();
  for (const token of text.match(/[^ ]+ *| +/g) ?? []) {
    const word = document.createElement("span");
    word.className = "word";
    for (const letter of token) {
      const span = document.createElement("span");
      span.className = "char";
      span.textContent = letter;
      state.characters.push(span);
      word.append(span);
    }
    fragment.append(word);
  }
  view.passage.append(fragment);
}

function addPhrases(count) {
  const pool = lessons[state.mode].phrases;
  for (let index = 0; index < count; index += 1) {
    let phrase = pool[Math.floor(Math.random() * pool.length)];
    if (phrase === state.lastPhrase) phrase = pool[(pool.indexOf(phrase) + 1) % pool.length];
    appendText(phrase + " ");
    state.lastPhrase = phrase;
  }
}

function elapsedTime() {
  return state.elapsed + (state.status === "running" ? performance.now() - state.runningSince : 0);
}

function stats() {
  const elapsed = Math.min(state.seconds * 1000, elapsedTime());
  return {
    remaining: Math.ceil((state.seconds * 1000 - elapsed) / 1000),
    wpm: elapsed >= 1000 ? Math.round((state.matched / 5) / (elapsed / 60000)) : 0,
    accuracy: state.attempts ? Math.round((state.correctAttempts / state.attempts) * 100) : null,
    progress: Math.min(100, Math.floor(elapsed / (state.seconds * 10)))
  };
}

function showStats() {
  const result = stats();
  view.time.textContent = result.remaining;
  view.wpm.textContent = result.wpm;
  view.accuracy.textContent = result.accuracy ?? "—";
  view["progress-fill"].style.width = result.progress + "%";
  view.progress.setAttribute("aria-valuenow", result.progress);
  return result;
}

function showTarget(previousIndex) {
  if (previousIndex !== undefined) state.characters[previousIndex]?.classList.remove("current");

  const index = state.typed.length;
  const character = state.characters[index];
  const next = state.text[index];
  const active = character && state.status !== "finished";
  for (const tile of view.keyboard.querySelectorAll(".active")) tile.classList.remove("active");
  if (!active) {
    view["finger-label"].textContent = "";
    view["target-accessible"].textContent = "";
    return;
  }

  character.classList.add("current");
  const lineHeight = Number.parseFloat(getComputedStyle(view.passage).lineHeight);
  const top = character.parentElement.offsetTop;
  const scroll = Math.max(0, top - lineHeight - 15);
  view.passage.style.transform = "translateY(" + -scroll + "px)";

  const hint = keyHints.get(next);
  if (hint) {
    hint.tile.classList.add("active");
    if (hint.shift) keyHints.get(hint.shift)?.tile.classList.add("active");
    const label = next === " " ? "空格" : next;
    const tip = hint.shift ? "按住" + (hint.shift === "Shift R" ? "右" : "左") + " Shift · " : "";
    view["finger-label"].textContent = tip + hint.finger + " · " + label;
    view["target-accessible"].textContent = "下一个键 " + label;
  }
}

function showState() {
  const labels = { idle: "等待输入", running: "练习中", paused: "已暂停", finished: "已完成" };
  const hints = {
    idle: "点击练习区或直接键入开始",
    running: "按 Backspace 可以更正",
    paused: "点击继续或键入下一个字符",
    finished: "可以重练当前模式，或切换到另一种"
  };
  view.status.textContent = labels[state.status];
  view["practice-hint"].textContent = hints[state.status];
  view.pause.hidden = state.status === "idle" || state.status === "finished";
  view.pause.textContent = state.status === "paused" ? "继续" : "暂停";
  view["typing-input"].disabled = state.status === "finished";
  view["finish-panel"].hidden = state.status !== "finished";
}

function startOrResume() {
  if (state.status === "running") return;
  state.status = "running";
  state.runningSince = performance.now();
  state.timer = setInterval(() => {
    if (elapsedTime() >= state.seconds * 1000) finish();
    else showStats();
  }, 100);
  showState();
}

function pause() {
  if (state.status !== "running") return;
  state.elapsed = elapsedTime();
  clearInterval(state.timer);
  if (state.elapsed >= state.seconds * 1000) {
    finish();
    return;
  }
  state.status = "paused";
  showState();
  showStats();
}

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    if (Array.isArray(saved)) {
      return saved.filter((item) => item && Object.hasOwn(lessons, item.mode) &&
        Number.isFinite(item.wpm) && Number.isFinite(item.accuracy) &&
        [15, 30, 60].includes(item.seconds) && Number.isFinite(Date.parse(item.date)));
    }
  } catch {
    // Training still works if storage is unavailable.
  }
  return [];
}

let records = readHistory();

function finish() {
  if (state.status === "finished") return;
  clearInterval(state.timer);
  state.elapsed = state.seconds * 1000;
  state.status = "finished";
  const result = showStats();
  showState();
  showTarget(state.typed.length);
  view["finish-summary"].textContent = result.wpm + " WPM · " + (result.accuracy ?? 0) + "% 准确率";
  records = [{
    date: new Date().toISOString(), mode: state.mode, seconds: state.seconds,
    wpm: result.wpm, accuracy: result.accuracy ?? 0
  }, ...records].slice(0, 20);
  try {
    localStorage.setItem(historyKey, JSON.stringify(records));
  } catch {
    document.querySelector(".site-footer span:last-child").textContent = "当前浏览器无法保存成绩";
  }
  if (!view.history.open) view.again.focus();
}

function reset(focus = false, preserveText = false) {
  const previousText = preserveText ? state.text : "";
  clearInterval(state.timer);
  Object.assign(state, {
    status: "idle", text: "", characters: [], typed: [], attempts: 0,
    correctAttempts: 0, matched: 0, elapsed: 0, runningSince: 0, timer: null, lastPhrase: ""
  });
  state.round += 1;
  view.passage.replaceChildren();
  view.passage.style.transform = "";
  view["typing-input"].value = "";
  if (previousText) {
    appendText(previousText);
  } else {
    if (state.round === 1 || state.mode !== state.previousMode) appendText(lessons[state.mode].opening);
    addPhrases(5);
  }
  state.previousMode = state.mode;
  showState();
  showStats();
  showTarget();
  if (focus) view["typing-input"].focus({ preventScroll: true });
}

function accept(letter) {
  if (state.status === "finished") return;
  if (elapsedTime() >= state.seconds * 1000) {
    finish();
    return;
  }
  startOrResume();
  window.keyformSound?.play(letter);
  const index = state.typed.length;
  const correct = letter === state.text[index];
  state.attempts += 1;
  if (correct) {
    state.correctAttempts += 1;
    state.matched += 1;
  }
  state.typed.push(correct);
  state.characters[index].classList.add(correct ? "correct" : "wrong");
  if (state.text.length - state.typed.length < 90) addPhrases(4);
  showStats();
  showTarget(index);
}

function erase() {
  if (state.status !== "running" || state.typed.length === 0) return;
  if (elapsedTime() >= state.seconds * 1000) {
    finish();
    return;
  }
  window.keyformSound?.play("Backspace");
  const index = state.typed.length;
  if (state.typed.pop()) state.matched -= 1;
  state.characters[index - 1].classList.remove("correct", "wrong");
  showStats();
  showTarget(index);
}

const validLetter = (text) => typeof text === "string" && /^[\x20-\x7E]$/.test(text);

document.addEventListener("keydown", (event) => {
  if (view.history.open || event.target.closest("select") || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
  if (event.key === "Escape" && state.status === "running") {
    event.preventDefault();
    pause();
    return;
  }
  if (event.key === "Backspace" && (event.target === view["typing-input"] || state.status === "running")) {
    event.preventDefault();
    erase();
    return;
  }
  if (!validLetter(event.key) || state.status === "finished") return;
  if (event.key === " " && event.target.closest("button, a")) return;
  event.preventDefault();
  if (event.repeat) return;
  if (document.activeElement !== view["typing-input"]) view["typing-input"].focus({ preventScroll: true });
  accept(event.key);
});

view["typing-input"].addEventListener("beforeinput", (event) => {
  if (event.isComposing) return;
  if (event.cancelable) event.preventDefault();
  if (event.inputType === "deleteContentBackward") erase();
  else if (event.inputType === "insertText" && validLetter(event.data)) accept(event.data);
});
for (const event of ["paste", "drop"]) {
  view["typing-input"].addEventListener(event, (input) => input.preventDefault());
}
view["typing-input"].addEventListener("input", () => { view["typing-input"].value = ""; });
view.pause.addEventListener("click", () => {
  if (state.status === "running") pause();
  else if (state.status === "paused") {
    startOrResume();
    view["typing-input"].focus({ preventScroll: true });
  }
});
view.restart.addEventListener("click", () => reset(true, true));
view.again.addEventListener("click", () => reset(true));

for (const attribute of ["mode", "seconds"]) {
  const buttons = document.querySelectorAll("[data-" + attribute + "]");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      for (const sibling of buttons) sibling.setAttribute("aria-pressed", String(sibling === button));
      state[attribute] = attribute === "seconds" ? Number(button.dataset.seconds) : button.dataset.mode;
      reset();
    });
  }
}

function showHistory() {
  const format = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const fragment = document.createDocumentFragment();
  for (const record of records) {
    const row = document.createElement("tr");
    const values = [
      format.format(new Date(record.date)), lessons[record.mode].label + " / " + record.seconds + " 秒",
      record.wpm + " WPM", record.accuracy + "%"
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    fragment.append(row);
  }
  view["history-body"].replaceChildren(fragment);
  view["history-empty"].hidden = records.length > 0;
  view["history-table"].hidden = records.length === 0;
  view.history.showModal();
}

view["history-open"].addEventListener("click", () => {
  pause();
  showHistory();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
window.addEventListener("resize", () => showTarget());
drawKeyboard();
reset();
