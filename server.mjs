import express from "express";
import multer from "multer";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  openSync,
  readSync,
  closeSync,
  unlinkSync,
  existsSync,
} from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { createServer } from "node:http";

const root = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.env.STUDY_DATA || join(root, "data"));
const port = Number(process.env.PORT || 5174);
mkdirSync(join(dir, "documents"), { recursive: true });
mkdirSync(join(dir, "images"), { recursive: true });
const db = new Database(join(dir, "study.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`CREATE TABLE IF NOT EXISTS meta(id TEXT, rev INTEGER);
CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions(id TEXT, time INTEGER, body TEXT);
CREATE INDEX IF NOT EXISTS by_note ON versions(id,time);
CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,kind TEXT,name TEXT);`);
if (!db.prepare("SELECT id FROM meta").get())
  db.prepare("INSERT INTO meta VALUES(?,0)").run(randomUUID());
if (process.env.MINI_DEMO === "1" && process.env.STUDY_DATA)
  await (await import("./demo.mjs")).demo(db, dir);
const meta = () => db.prepare("SELECT * FROM meta").get();
const app = express(),
  server = createServer(app);
app.use((req, res, next) => {
  const host = req.headers.host;
  if (
    !["localhost:" + port, "127.0.0.1:" + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== "http://" + host)
  )
    return res.sendStatus(403);
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
app.use(express.json({ limit: "32mb" }));
app.get("/api/state", (q, r) =>
  r.json({
    ...meta(),
    rows: db
      .prepare("SELECT json FROM records")
      .all()
      .map((x) => JSON.parse(x.json)),
  }),
);
const upsert = db.prepare("INSERT OR REPLACE INTO records VALUES(?,?)");
const save = db.transaction(({ rev, rows }) => {
  if (meta().rev !== rev) return false;
  for (const row of rows) {
    if (!row.id || !row.type) throw Error("Invalid row");
    if (row.type === "note") {
      const prev = JSON.parse(
        db.prepare("SELECT json FROM records WHERE id=?").get(row.id)?.json ||
          "{}",
      );
      if (prev.body && JSON.stringify(prev.body) !== JSON.stringify(row.body)) {
        db.prepare("INSERT INTO versions VALUES(?,?,?)").run(
          row.id,
          Date.now(),
          JSON.stringify(prev.body),
        );
        db.prepare(
          "DELETE FROM versions WHERE id=? AND rowid NOT IN (SELECT rowid FROM versions WHERE id=? ORDER BY time DESC LIMIT 15)",
        ).run(row.id, row.id);
      }
    }
    upsert.run(row.id, JSON.stringify(row));
  }
  db.prepare("UPDATE meta SET rev=rev+1").run();
  return meta();
});
app.put("/api/state", (q, r) => {
  const result = save(q.body);
  if (!result) return r.sendStatus(409);
  r.json(result);
});
app.get("/api/versions/:id", (q, r) =>
  r.json(
    db
      .prepare("SELECT time,body FROM versions WHERE id=? ORDER BY time DESC")
      .all(q.params.id)
      .map((v) => ({ ...v, body: JSON.parse(v.body) })),
  ),
);
const upload = multer({
  storage: multer.diskStorage({
    destination: (q, f, cb) =>
      cb(null, join(dir, q.path.endsWith("/image") ? "images" : "documents")),
    filename: (q, f, cb) => cb(null, randomUUID()),
  }),
  limits: { fileSize: 150 * 1024 * 1024 },
});
app.post("/api/upload/:mode", upload.single("file"), (q, r) => {
  const f = q.file;
  if (!f) return r.sendStatus(400);
  const buf = Buffer.alloc(16),
    fd = openSync(f.path, "r");
  readSync(fd, buf);
  closeSync(fd);
  const sig = buf.toString("hex");
  const kind = buf.toString().startsWith("%PDF-")
    ? "application/pdf"
    : sig.startsWith("89504e470d0a1a0a")
      ? "image/png"
      : sig.startsWith("ffd8ff")
        ? "image/jpeg"
        : buf.toString("ascii", 8, 12) === "WEBP"
          ? "image/webp"
          : sig.startsWith("47494638")
            ? "image/gif"
            : "application/octet-stream";
  if (q.params.mode === "image" && !kind.startsWith("image/")) {
    unlinkSync(f.path);
    return r.sendStatus(415);
  }
  const id =
    (q.params.mode === "image" ? "images" : "documents") + "/" + f.filename;
  db.prepare("INSERT INTO assets VALUES(?,?,?)").run(
    id,
    kind,
    Buffer.from(f.originalname, "latin1").toString("utf8"),
  );
  r.json({ url: "/files/" + id, mime: kind });
});
app.get("/files/:dir/:id", (q, r) => {
  const id = q.params.dir + "/" + q.params.id;
  const asset = db.prepare("SELECT * FROM assets WHERE id=?").get(id);
  if (!asset) return r.sendStatus(404);
  if (asset.kind === "application/octet-stream")
    return r.download(join(dir, id), asset.name);
  r.type(asset.kind).sendFile(join(dir, id));
});
app.use("/api", (q, r) => r.sendStatus(404));
app.use((err, q, r, next) => {
  console.error(err.message);
  r.status(400).json({ error: err.message });
});
if (
  process.env.NODE_ENV === "production" ||
  (existsSync(join(root, "dist/index.html")) && !process.argv.includes("--dev"))
) {
  app.use(express.static(join(root, "dist")));
} else {
  const vite = await import("vite");
  const dev = await vite.createServer({
    root,
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: {
        deny: [
          "**/data/**",
          "**/demo-data/**",
          "**/*.sqlite*",
          "**/.env*",
          "**/.git/**",
        ],
      },
    },
  });
  app.use(dev.middlewares);
}
server.listen(port, "127.0.0.1", () => {
  const url = "http://127.0.0.1:" + port;
  console.log("MiniNotion v3 · " + url);
  if (process.argv.includes("--open")) execFile("explorer.exe", [url]);
});
