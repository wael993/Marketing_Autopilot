import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { prepareBatch, readCredits, saveSettings, syriaToday } from "./batch.ts";
import { createTask, decideLesson, decideStandard, decideTask, loadCompany } from "./company.ts";
import { changePost, connect, loadHistory, loadPosts } from "./db.ts";
import { listMedia, MEDIA_TYPES, resolveMedia, UserError } from "./posts.ts";
import { exportDay, loadWhatsapp, markPosted } from "./whatsapp.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.PORT ?? 4400);
const MARKETING_DIR = path.resolve(ROOT, process.env.MARKETING_DIR ?? "../marketing");
const PAGE = path.join(import.meta.dirname, "ui.html");
const ENV_FILE = path.join(ROOT, ".env"); // ELEVENLABS_API_KEY; read by the server, never sent to the page
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const sql = connect();

/** What the settings page shows: the settings, the next batch and the voice credits. Nothing is saved. */
async function batchPreview() {
  const credits = await readCredits(ENV_FILE);
  return sql.begin((tx) => prepareBatch(tx, { today: syriaToday(), credits, create: false }));
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 50_000) throw new UserError("الطلب كبير كتير.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new UserError("طلب مو صحيح.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new UserError("طلب مو صحيح.");
  return parsed as Record<string, unknown>;
}

/** Sends a media file, with byte ranges so that videos can be skipped through. */
function sendMedia(req: IncomingMessage, res: ServerResponse, relative: string): void {
  const file = resolveMedia(MARKETING_DIR, relative);
  if (!file) return sendJson(res, 404, { error: "الملف مو موجود." });
  const size = statSync(file).size;
  const headers = {
    "content-type": MEDIA_TYPES[path.extname(file).toLowerCase()],
    "accept-ranges": "bytes",
    "cache-control": "no-cache",
  };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (range && start > end) {
    res.writeHead(416, { "content-range": `bytes */${size}` }).end();
    return;
  }
  res.writeHead(range ? 206 : 200, {
    ...headers,
    "content-length": end - start + 1,
    ...(range && { "content-range": `bytes ${start}-${end}/${size}` }),
  });
  createReadStream(file, { start, end }).on("error", () => res.destroy()).pipe(res);
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // Only this computer's own page may talk to the server: blocks other websites open in the same browser.
  const { pathname } = new URL(req.url ?? "/", `http://${HOSTS[0]}`);
  const site = req.headers["sec-fetch-site"];
  // Opening the page itself in a tab is allowed from anywhere (e.g. the Chrome extension): it holds no data, and loads it same-origin.
  const openPage = req.method === "GET" && pathname === "/" && req.headers["sec-fetch-dest"] === "document";
  if (!HOSTS.includes(req.headers.host ?? "") || (site && site !== "same-origin" && site !== "none" && !openPage)) {
    return sendJson(res, 403, { error: "ممنوع." });
  }

  if (req.method === "GET" && pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(readFileSync(PAGE));
  } else if (req.method === "GET" && pathname === "/api/state") {
    sendJson(res, 200, {
      posts: await loadPosts(sql),
      history: await loadHistory(sql),
      media: listMedia(MARKETING_DIR),
    });
  } else if (req.method === "GET" && pathname.startsWith("/media/")) {
    sendMedia(req, res, decodeURIComponent(pathname.slice("/media/".length)));
  } else if (req.method === "GET" && pathname === "/api/company") {
    sendJson(res, 200, await loadCompany(sql));
  } else if (req.method === "GET" && pathname === "/api/settings") {
    sendJson(res, 200, await batchPreview());
  } else if (req.method === "GET" && pathname === "/api/whatsapp") {
    sendJson(res, 200, await loadWhatsapp(sql, syriaToday()));
  } else if (req.method !== "POST") {
    sendJson(res, 404, { error: "الصفحة مو موجودة." });
  } else if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new UserError("طلب مو صحيح.");
  } else if (pathname === "/api/tasks") {
    const body = await readJson(req);
    sendJson(res, 200, { id: await sql.begin((tx) => createTask(tx, { title: body.title, brief: body.brief, expected: body.expected, due: body.due })) });
  } else if (pathname === "/api/settings") {
    const body = await readJson(req);
    await sql.begin((tx) => saveSettings(tx, body));
    sendJson(res, 200, await batchPreview());
  } else if (pathname === "/api/batch") {
    const body = await readJson(req);
    const credits = await readCredits(ENV_FILE);
    const result = await sql.begin((tx) => prepareBatch(tx, { today: syriaToday(), credits, create: true, force: body.force === true }));
    sendJson(res, "warning" in result ? 409 : 200, result);
  } else if (/^\/api\/whatsapp\/[\d-]+$/.test(pathname)) {
    const body = await readJson(req);
    const date = pathname.split("/")[3];
    if (body.action === "files") return sendJson(res, 200, await exportDay(sql, date, MARKETING_DIR, listMedia(MARKETING_DIR)));
    if (body.action !== "posted" && body.action !== "unposted") throw new UserError("طلب مو صحيح.");
    await markPosted(sql, date, body.action === "posted");
    sendJson(res, 200, await loadWhatsapp(sql, syriaToday()));
  } else if (/^\/api\/standards\/\d+$/.test(pathname)) {
    const body = await readJson(req);
    await sql.begin((tx) => decideStandard(tx, Number(pathname.split("/")[3]), body.decision));
    sendJson(res, 200, await loadCompany(sql));
  } else if (/^\/api\/(tasks|lessons)\/\d+$/.test(pathname)) {
    const body = await readJson(req);
    const id = Number(pathname.split("/")[3]);
    await sql.begin((tx) => (pathname.startsWith("/api/tasks/") ? decideTask(tx, id, body.decision, body.note) : decideLesson(tx, id, body.decision)));
    sendJson(res, 200, await loadCompany(sql));
  } else if (pathname.startsWith("/api/posts/")) {
    const change = await readJson(req);
    const post = await changePost(sql, pathname.slice("/api/posts/".length), change, listMedia(MARKETING_DIR));
    if (!post) return sendJson(res, 404, { error: "المنشور مو موجود." });
    sendJson(res, 200, post);
  } else {
    sendJson(res, 404, { error: "الصفحة مو موجودة." });
  }
}

createServer((req, res) => {
  handle(req, res).catch((error: unknown) => {
    if (error instanceof UserError) return sendJson(res, 400, { error: error.message });
    if (error instanceof URIError) return sendJson(res, 400, { error: "طلب مو صحيح." });
    console.error(error);
    if (res.headersSent) res.destroy();
    else sendJson(res, 500, { error: "صار خطأ بالسيرفر. شوف التيرمنال." });
  });
}).listen(PORT, "127.0.0.1", () => console.log(`Rivo marketing: http://localhost:${PORT}`));
