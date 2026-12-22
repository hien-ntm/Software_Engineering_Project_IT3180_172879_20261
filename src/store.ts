import { useSyncExternalStore } from "react";
import { format } from "date-fns";

export type Row = {
  id: string;
  type: string;
  title: string;
  parent?: string;
  updated: number;
  [key: string]: any;
};
export const colors = [
  "#a2c7af",
  "#9dbfe1",
  "#c8b1e3",
  "#efa991",
  "#dfbd73",
  "#df9fb7",
  "#88c8c8",
];
export const labels: Record<string, string> = {
  semester: "Học kỳ",
  course: "Học phần",
  folder: "Thư mục",
  doc: "Tài liệu",
  note: "Ghi chú",
  task: "Công việc",
  event: "Sự kiện",
  schedule: "Lịch học",
  settings: "Cài đặt",
};
export const today = (d = new Date()) => format(d, "yyyy-MM-dd");
export const dateText = (s: string) =>
  s ? format(new Date(s), "dd/MM/yyyy · HH:mm") : "";
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
export const plain = (body: any): string =>
  body?.text || body?.content?.map(plain).join(" ") || "";
export const mins = (seconds: number) =>
  seconds > 0 && seconds < 60
    ? seconds + " giây"
    : Math.floor(seconds / 3600) +
      "h " +
      Math.floor((seconds % 3600) / 60) +
      "p";
export const pct = (a: number, b: number) =>
  b ? Math.min(100, Math.round((a / b) * 100)) : 0;
export const byId = (id: string) => rows.find((x) => x.id === id);
export function chain(x: Row) {
  const a: Row[] = [];
  while (x && !a.includes(x)) {
    a.unshift(x);
    x = byId(x.parent);
  }
  return a;
}
export const course = (x: Row) => chain(x).find((y) => y.type === "course");
export const alive = (x: Row) => !chain(x).some((y) => y.deleted);

export let rows: Row[] = [],
  status = "",
  message = "",
  rev = 0;

let key = "",
  timer: ReturnType<typeof setTimeout> | undefined,
  messageTimer: ReturnType<typeof setTimeout> | undefined,
  writing = false,
  conflict = false,
  retryCount = 0,
  epoch = 0;

const listeners = new Set<() => void>();
function emit() {
  epoch++;
  listeners.forEach((fn) => fn());
}

export function useStore() {
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => epoch,
  );
}

export function toast(text: string) {
  message = text;
  emit();
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    message = "";
    emit();
  }, 4000);
}

let dirty = new Set<string>();

function readDraft(storageKey: string): { rev: number; rows: Row[] } | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.rev === "number" &&
      Array.isArray(parsed.rows)
    ) {
      return parsed;
    }
    return null;
  } catch (err) {
    console.warn("[store] Lỗi đọc bản nháp từ localStorage:", err);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    return null;
  }
}

export async function load() {
  const res = await fetch("/api/state");
  if (!res.ok) {
    throw Error("Không tải được dữ liệu từ máy chủ (" + res.status + ").");
  }
  const s = await res.json();
  rev = s.rev;
  rows = s.rows;
  key = "mini-draft:" + s.id;
  conflict = false;
  retryCount = 0;

  const draft = readDraft(key);
  if (draft?.rev === rev) {
    commit(draft.rows);
    toast("Đã mở lại bản nháp");
  } else if (draft) {
    try {
      localStorage.setItem(key + ":backup:" + Date.now(), JSON.stringify(draft));
      localStorage.removeItem(key);
      toast("Có bản nháp khác phiên bản. Đã giữ bản sao trong trình duyệt.");
    } catch {
      toast("Có bản nháp khác phiên bản nhưng không đủ chỗ lưu bản sao.");
    }
  }
  emit();
}

function snapshot() {
  if (!key) return;
  try {
    if (dirty.size)
      localStorage.setItem(
        key,
        JSON.stringify({ rev, rows: rows.filter((x) => dirty.has(x.id)) }),
      );
    else localStorage.removeItem(key);
  } catch {
    status = "Không đủ chỗ cho bản nháp";
  }
}

export async function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (writing || !dirty.size || conflict) return;
  writing = true;
  const sent = rows.filter((x) => dirty.has(x.id));
  try {
    const res = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rev, rows: sent }),
      keepalive: false,
    });
    if (res.status === 409) {
      conflict = true;
      throw Error("Xung đột giữa các tab · giữ tab này để sao chép");
    }
    if (!res.ok) {
      let detail = "";
      try {
        const body = await res.json();
        if (body?.error) detail = body.error;
      } catch {}
      throw Error(detail || "Lỗi máy chủ (" + res.status + ")");
    }
    rev = (await res.json()).rev;
    retryCount = 0;
    sent.forEach((x) => {
      if (byId(x.id) === x) dirty.delete(x.id);
    });
    status = dirty.size ? "Đang lưu…" : "";
    snapshot();
  } catch (err: any) {
    retryCount++;
    snapshot();
    status = conflict
      ? "Xung đột giữa các tab · giữ tab này để sao chép"
      : `Chưa lưu · thử lại (${err?.message || "mất kết nối"})`;
  } finally {
    writing = false;
    emit();
    if (dirty.size && !conflict) {
      const delay = status.startsWith("Chưa")
        ? Math.min(15000, 2000 * Math.pow(2, retryCount - 1))
        : 100;
      timer = setTimeout(flush, delay);
    }
  }
}

export function commit(items: Row[]) {
  const changed = new Set(items.map((x) => x.id));
  rows = [...items, ...rows.filter((x) => !changed.has(x.id))];
  items.forEach((x) => dirty.add(x.id));
  if (!conflict) status = "Đang lưu…";
  snapshot();
  if (!timer) timer = setTimeout(flush, 420);
  emit();
}

export function put(data: Partial<Row>) {
  const x = {
    id: crypto.randomUUID(),
    title: "",
    type: "note",
    created: Date.now(),
    ...byId(data.id),
    updated: Date.now(),
    ...data,
  } as Row;
  commit([x]);
  return x;
}

export function patch(x: Row, changes: Partial<Row>) {
  return put({ id: x.id, ...changes });
}

window.addEventListener("beforeunload", (e) => {
  if (dirty.size) {
    e.preventDefault();
    e.returnValue = true;
  }
});

window.addEventListener("online", () => {
  if (dirty.size && !conflict) {
    retryCount = 0;
    flush();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) flush();
});

export async function upload(file: File, mode = "doc") {
  if (file.size > 150 * 1024 * 1024) throw Error("Tệp lớn hơn 150 MB");
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/upload/" + mode, { method: "POST", body: fd });
  if (!res.ok)
    throw Error("Không tải được tệp. Kiểm tra định dạng và dung lượng.");
  return await res.json();
}

export function info(link: string) {
  const url = new URL(link);
  if (!["https:", "http:"].includes(url.protocol))
    throw Error("Hãy dùng liên kết http hoặc https");
  const host = url.hostname,
    path = url.pathname,
    parts = path.split("/");
  let embed = "";
  if (host === "youtu.be" || /^(www\.|m\.)?youtube\.com$/.test(host)) {
    const id = url.searchParams.get("v") || parts.at(-1);
    if (/^[\w-]{11}$/.test(id))
      embed = "https://www.youtube-nocookie.com/embed/" + id;
  }
  if (host === "docs.google.com" && path.startsWith("/presentation/d/"))
    embed =
      url.origin +
      path.replace(/\/(edit|view|pub|present|preview|embed).*$/, "") +
      "/embed";
  if (host === "drive.google.com" && path.startsWith("/file/d/"))
    embed = url.origin + "/file/d/" + parts[3] + "/preview";
  return {
    url: url.href,
    mime: /\.pdf$/i.test(path) ? "application/pdf" : "link",
    embed,
  };
}

export function matches(x: Row, q: string) {
  return norm(
    [x.title, x.tags, x.code, x.room, x.desc, plain(x.body)].join(" "),
  ).includes(norm(q.trim()).replace(/^#/, ""));
}
