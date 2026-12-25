const ROUND_MS = 30_000;
const SUBMISSION_WINDOW_MS = 120_000;
const BOARD_SIZE = 25;
const TOKENS = (
  "the rain falls across the town as yellow lights reflect in quiet waters " +
  "some people take a steady walk while others read together at home " +
  "each day brings another chance to learn a small and useful skill " +
  "keep your hands relaxed and let your fingers find their own rhythm " +
  "when the wind is calm you can hear the trees move slowly in the park " +
  "a bright morning opens the door to new plans and simple pleasures " +
  "the old bridge leads past a garden and then through a busy square " +
  "every new idea begins with a question and grows with patient work " +
  "our little library stays open long after the evening train has gone " +
  "friends gather around the table to share warm bread and stories " +
  "sometimes the fastest way forward is to slow down and start with care " +
  "we set the books beside the window and watched clouds cross the sky "
).repeat(8).trim();
const ORIGINS = new Set([
  "https://zefange259-pixel.github.io", "https://keyformtyping.com", "https://www.keyformtyping.com"
]);

function send(body, status = 200, corsOrigin = "") {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin"
  });
  if (corsOrigin) {
    headers.set("Access-Control-Allow-Origin", corsOrigin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

async function readBody(request) {
  if (Number(request.headers.get("Content-Length")) > 8192) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let content = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      return null;
    }
    content += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(content + decoder.decode());
    return body !== null && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

const validId = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function cleanName(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

function wordCount(typed) {
  if (!typed) return 0;
  const wholeWords = typed.split(" ").length - 1;
  return (TOKENS[typed.length] === " " || typed.length === TOKENS.length) && !typed.endsWith(" ")
    ? wholeWords + 1
    : wholeWords;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const corsOrigin = origin && (ORIGINS.has(origin) ||
      (env.DEV === "1" && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin))) ? origin : "";
    const reply = (body, status = 200) => send(body, status, corsOrigin);
    if (origin && !corsOrigin && origin !== url.origin) return reply({ error: "origin" }, 403);
    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) return reply(null, 204);
    if (request.method === "GET" && url.pathname === "/") return reply({ service: "Keyform Race", durationSeconds: 30 });
    if (!env.DB) return reply({ error: "unavailable" }, 503);

    try {
      if (request.method === "GET" && url.pathname === "/api/leaderboard") {
        const page = Number(url.searchParams.get("page") || "1");
        if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) return reply({ error: "page" }, 400);
        const [rows, count] = await env.DB.batch([
          env.DB.prepare("SELECT name, words, accuracy FROM race_scores ORDER BY words DESC, accuracy DESC, achieved_at, player LIMIT ? OFFSET ?")
            .bind(BOARD_SIZE, (page - 1) * BOARD_SIZE),
          env.DB.prepare("SELECT COUNT(*) AS count FROM race_scores")
        ]);
        return reply({
          page, pageSize: BOARD_SIZE, total: count.results[0].count,
          rows: rows.results.map((row, i) => ({ rank: (page - 1) * BOARD_SIZE + i + 1, ...row }))
        });
      }

      if (request.method === "POST" && url.pathname === "/api/start") {
        const data = await readBody(request);
        const name = cleanName(data?.nickname);
        if (!validId(data?.player) || !/^[\p{L}\p{M}\p{N} ._-]{1,20}$/u.test(name)) {
          return reply({ error: "nickname" }, 400);
        }
        const now = Date.now();
        const id = crypto.randomUUID();
        const player = data.player.toLowerCase();
        const write = await env.DB.prepare(
          "INSERT INTO race_sessions (id, player, name, started_at) SELECT ?, ?, ?, ? " +
          "WHERE (SELECT COUNT(*) FROM race_sessions WHERE player = ? AND started_at >= ?) < 6"
        ).bind(id, player, name, now, player, now - 60_000).run();
        if (!write.meta.changes) return reply({ error: "rate_limited" }, 429);
        if (Math.random() < 0.02) {
          await env.DB.prepare("DELETE FROM race_sessions WHERE id IN (SELECT id FROM race_sessions WHERE started_at < ? LIMIT 200)")
            .bind(now - 86_400_000).run();
        }
        return reply({ id, text: TOKENS, durationMs: ROUND_MS });
      }

      if (request.method === "POST" && url.pathname === "/api/finish") {
        const data = await readBody(request);
        if (!validId(data?.id) || typeof data?.typed !== "string" || data.typed.length > 1200 ||
          !TOKENS.startsWith(data.typed) || !Number.isInteger(data.mistakes) ||
          data.mistakes < 0 || data.mistakes > 1200) {
          return reply({ error: "submission" }, 400);
        }
        const now = Date.now();
        const session = await env.DB.prepare(
          "SELECT started_at, result_at, words, accuracy FROM race_sessions WHERE id = ?"
        ).bind(data.id).first();
        if (!session) return reply({ error: "session" }, 404);
        if (session.result_at !== null) return reply({ words: session.words, accuracy: session.accuracy });
        const elapsed = now - session.started_at;
        if (elapsed < ROUND_MS || elapsed > SUBMISSION_WINDOW_MS) return reply({ error: "clock" }, 409);
        const words = wordCount(data.typed);
        const attempts = data.typed.length + data.mistakes;
        const accuracy = attempts ? Math.round(data.typed.length * 100 / attempts) : 0;
        // Batch is atomic. The second statement reads the canonical result of the first.
        await env.DB.batch([
          env.DB.prepare("UPDATE race_sessions SET result_at = ?, words = ?, accuracy = ? WHERE id = ? AND result_at IS NULL")
            .bind(now, words, accuracy, data.id),
          env.DB.prepare(
            "INSERT INTO race_scores (player, name, words, accuracy, achieved_at) " +
            "SELECT player, name, words, accuracy, result_at FROM race_sessions WHERE id = ? AND words > 0 " +
            "ON CONFLICT(player) DO UPDATE SET name = excluded.name, words = excluded.words, " +
            "accuracy = excluded.accuracy, achieved_at = excluded.achieved_at " +
            "WHERE excluded.words > race_scores.words OR " +
            "(excluded.words = race_scores.words AND excluded.accuracy > race_scores.accuracy)"
          ).bind(data.id)
        ]);
        const saved = await env.DB.prepare("SELECT words, accuracy FROM race_sessions WHERE id = ?").bind(data.id).first();
        return reply(saved);
      }
      return reply({ error: "not_found" }, 404);
    } catch (error) {
      console.error("Keyform API:", error.message);
      return reply({ error: "unavailable" }, 503);
    }
  }
};
