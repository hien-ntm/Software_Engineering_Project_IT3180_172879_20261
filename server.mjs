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
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { createServer } from "node:http";

const root = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.env.STUDY_DATA || join(root, "data"));
const backupDir = join(dir, "backups");
const port = Number(process.env.PORT || 5174);
const MAX_BACKUPS = 10;

mkdirSync(join(dir, "documents"), { recursive: true });
mkdirSync(join(dir, "images"), { recursive: true });
mkdirSync(backupDir, { recursive: true });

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

const getAllRows = () =>
  db
    .prepare("SELECT json FROM records")
    .all()
    .map((x) => JSON.parse(x.json));

function canonicalStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalStringify).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return (
    "{" +
    keys
      .map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`)
      .join(",") +
    "}"
  );
}

function validateStatePayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Payload phai la mot JSON object." };
  }
  if (!Number.isInteger(body.rev) || body.rev < 0) {
    return { ok: false, error: 'Truong "rev" phai la so nguyen >= 0.' };
  }
  if (!Array.isArray(body.rows)) {
    return { ok: false, error: 'Truong "rows" phai la mot mang.' };
  }
  for (let i = 0; i < body.rows.length; i++) {
    const row = body.rows[i];
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      return { ok: false, error: `Dong thu ${i} khong phai object hop le.` };
    }
    if (typeof row.id !== "string" || !row.id.trim()) {
      return { ok: false, error: `Dong thu ${i} thieu "id" hop le.` };
    }
    if (typeof row.type !== "string" || !row.type.trim()) {
      return { ok: false, error: `Dong thu ${i} thieu "type" hop le.` };
    }
  }
  return { ok: true };
}

function createBackup(reason = "auto") {
  try {
    mkdirSync(backupDir, { recursive: true });
    const snapshot = {
      ...meta(),
      backedUpAt: new Date().toISOString(),
      reason,
      rows: getAllRows(),
    };
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `state-${stamp}-${reason}.json`;
    writeFileSync(
      join(backupDir, fileName),
      JSON.stringify(snapshot, null, 2),
      "utf8",
    );

    const files = readdirSync(backupDir)
      .filter((f) => f.startsWith("state-") && f.endsWith(".json"))
      .sort()
      .reverse();

    for (const oldFile of files.slice(MAX_BACKUPS)) {
      try {
        unlinkSync(join(backupDir, oldFile));
      } catch {}
    }
    return fileName;
  } catch (err) {
    console.error("[backup] Loi tao ban sao luu:", err.message);
    return null;
  }
}

const app = express();
const server = createServer(app);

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

app.get("/api/state", (req, res, next) => {
  try {
    res.json({
      ...meta(),
      rows: getAllRows(),
    });
  } catch (err) {
    next(err);
  }
});

const upsert = db.prepare("INSERT OR REPLACE INTO records VALUES(?,?)");

const save = db.transaction(({ rev, rows }) => {
  if (meta().rev !== rev) return false;
  for (const row of rows) {
    if (row.type === "note") {
      const prev = JSON.parse(
        db.prepare("SELECT json FROM records WHERE id=?").get(row.id)?.json ||
          "{}",
      );
      if (
        prev.body &&
        canonicalStringify(prev.body) !== canonicalStringify(row.body)
      ) {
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

app.put("/api/state", (req, res, next) => {
  try {
    const check = validateStatePayload(req.body);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const currentMeta = meta();
    if (currentMeta.rev !== req.body.rev) {
      return res.status(409).json({
        error: "Xung dot phien ban (rev khong khop). Vui long tai lai du lieu.",
        currentRev: currentMeta.rev,
      });
    }

    createBackup("auto");
    const result = save(req.body);
    if (!result) return res.sendStatus(409);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.get("/api/backups", (req, res, next) => {
  try {
    const files = readdirSync(backupDir)
      .filter((f) => f.startsWith("state-") && f.endsWith(".json"))
      .sort()
      .reverse();
    res.json({ backups: files });
  } catch (err) {
    next(err);
  }
});

const restoreTx = db.transaction((rows) => {
  db.prepare("DELETE FROM records").run();
  for (const row of rows) {
    upsert.run(row.id, JSON.stringify(row));
  }
  db.prepare("UPDATE meta SET rev=rev+1").run();
  return meta();
});

app.post("/api/restore", (req, res, next) => {
  try {
    const requested = req.body?.fileName;
    if (typeof requested !== "string" || !requested.trim()) {
      return res.status(400).json({ error: 'Thieu ten file "fileName".' });
    }
    const safeName = basename(requested);
    const fullPath = join(backupDir, safeName);
    if (!existsSync(fullPath)) {
      return res.status(404).json({ error: "Khong tim thay ban sao luu." });
    }
    const parsed = JSON.parse(readFileSync(fullPath, "utf8"));
    const check = validateStatePayload({
      rev: typeof parsed.rev === "number" ? parsed.rev : 0,
      rows: parsed.rows,
    });
    if (!check.ok) {
      return res
        .status(400)
        .json({ error: "File sao luu khong hop le: " + check.error });
    }

    createBackup("pre-restore");
    const updatedMeta = restoreTx(parsed.rows);
    res.json({ ok: true, ...updatedMeta, restoredFrom: safeName });
  } catch (err) {
    next(err);
  }
});

app.get("/api/versions/:id", (req, res, next) => {
  try {
    res.json(
      db
        .prepare("SELECT time,body FROM versions WHERE id=? ORDER BY time DESC")
        .all(req.params.id)
        .map((v) => ({ ...v, body: JSON.parse(v.body) })),
    );
  } catch (err) {
    next(err);
  }
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) =>
      cb(null, join(dir, req.path.endsWith("/image") ? "images" : "documents")),
    filename: (req, file, cb) => cb(null, randomUUID()),
  }),
  limits: { fileSize: 150 * 1024 * 1024 },
});

app.post("/api/upload/:mode", upload.single("file"), (req, res, next) => {
  try {
    const f = req.file;
    if (!f)
      return res.status(400).json({ error: "Khong co file duoc tai len." });
    const buf = Buffer.alloc(16);
    const fd = openSync(f.path, "r");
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
    if (req.params.mode === "image" && !kind.startsWith("image/")) {
      unlinkSync(f.path);
      return res.status(415).json({ error: "Dinh dang anh khong duoc ho tro." });
    }
    const id =
      (req.params.mode === "image" ? "images" : "documents") + "/" + f.filename;
    db.prepare("INSERT INTO assets VALUES(?,?,?)").run(
      id,
      kind,
      Buffer.from(f.originalname, "latin1").toString("utf8"),
    );
    res.json({ url: "/files/" + id, mime: kind });
  } catch (err) {
    next(err);
  }
});

app.get("/files/:dir/:id", (req, res, next) => {
  try {
    const id = req.params.dir + "/" + req.params.id;
    const asset = db.prepare("SELECT * FROM assets WHERE id=?").get(id);
    if (!asset) return res.sendStatus(404);
    const filePath = join(dir, id);
    if (!existsSync(filePath)) return res.sendStatus(404);
    if (asset.kind === "application/octet-stream")
      return res.download(filePath, asset.name);
    res.type(asset.kind).sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

app.use("/api", (req, res) =>
  res.status(404).json({ error: "Khong tim thay API endpoint." }),
);

app.use((err, req, res, next) => {
  console.error("[server error]", err.message);
  if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({ error: "JSON khong hop le." });
  }
  if (err.type === "entity.too.large" || err.code === "LIMIT_FILE_SIZE") {
    return res
      .status(413)
      .json({ error: "Du lieu hoac file vuot qua gioi han." });
  }
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: err.message || "Loi may chu noi bo." });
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

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `[server] Cong ${port} dang duoc su dung. Hay tat tien trinh cu hoac doi PORT.`,
    );
  } else {
    console.error("[server] Loi khoi dong:", err.message);
  }
  process.exit(1);
});

process.on("uncaughtException", (err) => {
  console.error("[server] uncaughtException:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandledRejection:", reason);
});

server.listen(port, "127.0.0.1", () => {
  const url = "http://127.0.0.1:" + port;
  console.log("MiniNotion v3 · " + url);
  if (process.argv.includes("--open")) execFile("explorer.exe", [url]);
});
