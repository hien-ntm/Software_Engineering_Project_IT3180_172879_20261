import { useState, useEffect, useRef } from "react";
import {
  X,
  Plus,
  Upload,
  BookOpen,
  Folder,
  FileText,
  NotebookPen,
  CheckSquare,
  CalendarDays,
  Clock,
  Layers,
  Link,
  Check,
  Search,
} from "lucide-react";
import {
  Row,
  rows,
  byId,
  chain,
  alive,
  patch,
  put,
  toast,
  upload,
  labels,
  colors,
  info,
  today,
  matches,
  norm,
  course,
} from "./store";
import { findDuplicateDoc, makeUniqueFileName } from "./Workspace";

export const week = [
  "CN",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
];
const parents = {
  course: ["semester"],
  folder: ["course", "folder"],
  doc: ["course", "folder"],
  note: ["course", "folder", "doc"],
  task: ["course"],
  event: ["course"],
  schedule: ["course"],
};
export function Modal({ title, close, children }) {
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div role="dialog" aria-label={title} className="modal">
        <div className="line">
          <h2 className="grow">{title}</h2>
          <button title="Đóng" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function Icon({ x }) {
  const I =
    {
      semester: Layers,
      course: BookOpen,
      folder: Folder,
      doc: x.mime === "link" ? Link : FileText,
      note: NotebookPen,
      task: CheckSquare,
      event: CalendarDays,
      schedule: Clock,
    }[x.type] || FileText;
  return (
    <I
      style={{
        color:
          x.color || (x.mime === "application/pdf" ? "#bb5950" : undefined),
      }}
    />
  );
}
const SEARCH_KINDS = [
  ["all", "Tất cả"],
  ["doc", "Tài liệu"],
  ["note", "Ghi chú"],
  ["folder", "Thư mục"],
  ["course", "Học phần"],
  ["task", "Công việc"],
] as const;

export function SearchBox({ close, go }) {
  const [q, set] = useState(""),
    [kind, setKind] = useState("all"),
    [tag, setTag] = useState(""),
    [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    setActiveIndex(0);
  }, [q, kind, tag]);
  const pool = rows.filter(
    (x) => labels[x.type] && x.type !== "settings" && alive(x),
  );
  const tagCounts = new Map<string, number>();
  for (const x of pool) {
    for (const t of x.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
  }
  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"))
    .slice(0, 8)
    .map(([t]) => t);
  const needle = norm(q.trim()).replace(/^#/, "");
  const found = pool
    .filter(
      (x) =>
        (kind === "all" || x.type === kind) &&
        (!tag || x.tags?.includes(tag)) &&
        matches(x, q),
    )
    .sort((a, b) => {
      if (needle) {
        const aTitle = norm(a.title || "").includes(needle) ? 1 : 0;
        const bTitle = norm(b.title || "").includes(needle) ? 1 : 0;
        if (aTitle !== bTitle) return bTitle - aTitle;
      }
      return (b.last || b.updated || 0) - (a.last || a.updated || 0);
    });
  const hasFilter = Boolean(q.trim()) || kind !== "all" || Boolean(tag);
  const visible = found.slice(0, hasFilter ? 200 : 8);
  const clearAll = () => {
    set("");
    setKind("all");
    setTag("");
  };
  return (
    <Modal title="Tìm kiếm" close={close}>
      <div className="field line">
        <Search />
        <input
          autoFocus
          placeholder="Tên, nội dung, #thẻ, mã môn…"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && visible.length) {
              e.preventDefault();
              setActiveIndex((i) => Math.min(visible.length - 1, i + 1));
            } else if (e.key === "ArrowUp" && visible.length) {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && visible.length) {
              e.preventDefault();
              go(visible[activeIndex] || visible[0]);
            }
          }}
        />
        {q && (
          <button
            type="button"
            title="Xóa từ khóa"
            onClick={() => set("")}
          >
            <X />
          </button>
        )}
      </div>
      <div className="searchFilters line wrap">
        {SEARCH_KINDS.map(([k, label]) => (
          <button
            type="button"
            key={k}
            className={"chip " + (kind === k ? "active" : "")}
            onClick={() => setKind(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {topTags.length > 0 && (
        <div className="searchTags line wrap">
          {topTags.map((t) => (
            <button
              type="button"
              key={t}
              className={"chip " + (tag === t ? "active" : "")}
              onClick={() => setTag(tag === t ? "" : t)}
            >
              #{t}
            </button>
          ))}
        </div>
      )}
      <div className="filterSummary line wrap">
        <small className="grow">
          {hasFilter ? found.length + " kết quả" : "Gần đây"}
        </small>
        {hasFilter && (
          <button type="button" onClick={clearAll}>
            Xóa bộ lọc
          </button>
        )}
      </div>
      {!found.length && (
        <p className="muted">Không tìm thấy kết quả phù hợp.</p>
      )}
      {visible.map((x, idx) => (
        <button
          type="button"
          className={"result " + (idx === activeIndex ? "active" : "")}
          key={x.id}
          onMouseEnter={() => setActiveIndex(idx)}
          onClick={() => go(x)}
        >
          <Icon x={x} />
          <div>
            {x.title || "Chưa đặt tên"}
            <small>
              {[
                [
                  labels[x.type],
                  ...chain(x)
                    .slice(0, -1)
                    .map((t) => t.title),
                ].join(" / "),
                x.type === "doc" ? x.state : null,
                x.tags?.length ? x.tags.map((t) => "#" + t).join(" ") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
        </button>
      ))}
    </Modal>
  );
}
export function clash(a, b) {
  return (
    a.type === "schedule" &&
    b.type === "schedule" &&
    a.id !== b.id &&
    Number(a.day) === Number(b.day) &&
    a.start < b.end &&
    a.end > b.start &&
    a.from <= b.to &&
    a.to >= b.from
  );
}
export function Form({ init, close, go, remove }) {
  const t = init.type,
    existing = !!init.id;
  const [f, set] = useState<any>({
    title: "",
    code: "",
    color: colors[rows.length % colors.length],
    tags: [],
    day: "1",
    start: "07:00",
    end: "09:15",
    from: today(),
    to: today(new Date(Date.now() + 112 * 86400000)),
    kind: "Sự kiện",
    priority: "Trung bình",
    ...init,
  });
  const [file, setFile] = useState<File>(init.file),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [duplicateMode, setDuplicateMode] = useState<"rename" | "replace">(
      "rename",
    );
  const change = (k, v) => {
    set((old) => ({ ...old, [k]: v }));
    fail("");
  };
  const list = rows.filter(alive);
  const destinations = list.filter(
    (x) => parents[t]?.includes(x.type) && !chain(x).some((y) => y.id === f.id),
  );
  const tags = Array.from(new Set(list.flatMap((x) => x.tags || [])));
  const candidateName = (f.title || file?.name || "").trim();
  const duplicate =
    t === "doc" && !existing && candidateName
      ? findDuplicateDoc(candidateName, f.parent || "", list)
      : undefined;
  const suggestedName = duplicate
    ? makeUniqueFileName(candidateName, f.parent || "", list)
    : "";
  useEffect(() => {
    setDuplicateMode("rename");
  }, [duplicate?.id]);
  function choose(file: File) {
    if (!file) return;
    setFile(file);
    change("title", file.name);
    change("url", "");
  }
  function field(label, k, type = "text", required = false, placeholder = "") {
    return (
      <label key={k}>
        {label}
        <input
          autoFocus={k === "title"}
          type={type}
          required={required}
          placeholder={placeholder}
          value={f[k] ?? ""}
          onChange={(e) => change(k, e.target.value)}
        />
      </label>
    );
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const keys = {
      semester: [],
      course: ["code", "color"],
      folder: [],
      doc: ["url"],
      note: [],
      task: ["priority", "due", "desc", "related"],
      event: ["kind", "due", "desc"],
      schedule: ["day", "room", "teacher", "start", "end", "from", "to"],
      settings: ["daily", "weekly"],
    }[t];
    const data: any = {
      type: t,
      title: f.title.trim(),
      ...Object.fromEntries(keys.map((k) => [k, f[k]])),
    };
    if (existing) data.id = f.id;
    if (parents[t]) data.parent = f.parent || "";
    if (["doc", "note"].includes(t))
      data.tags = [
        ...new Set(
          f.tags.map((s) => s.trim().replace(/^#/, "")).filter(Boolean),
        ),
      ];
    if (t === "schedule") {
      data.title = byId(f.parent)?.title || "Lịch học";
      if (f.end <= f.start || f.to < f.from)
        return fail("Kiểm tra lại khoảng ngày và giờ học.");
      const conflicts = list.filter((x) => clash(data, x));
      if (conflicts.length)
        return fail(
          `Trùng giờ với lịch học đã có: ${formatClash(conflicts)}. Hãy chọn giờ khác.`,
        );
    }
    if (t === "settings") data.id = "settings";
    lock(true);
    try {
      if (t === "doc" && !existing) {
        if (file) {
          Object.assign(data, await upload(file), { filename: file.name });
          data.title ||= file.name;
        } else if (f.url) {
          Object.assign(data, info(f.url));
          data.title ||= new URL(f.url).hostname;
        } else throw Error("Hãy chọn tệp hoặc dán liên kết.");
        if (duplicate) {
          if (duplicateMode === "replace") {
            const mergedTags = Array.from(
              new Set([...(duplicate.tags || []), ...(data.tags || [])]),
            );
            const saved = patch(duplicate, {
              url: data.url,
              mime: data.mime,
              embed: data.embed,
              ...(file ? { filename: file.name } : {}),
              page: 1,
              offset: 0,
              tags: mergedTags,
            });
            close();
            toast("Đã thay thế tài liệu và giữ nguyên ghi chú");
            go(saved);
            return;
          }
          const uniqueName = makeUniqueFileName(
            data.title || file?.name || "",
            data.parent || "",
            list,
          );
          data.title = uniqueName;
          if (file) data.filename = uniqueName;
        }
      }
      if (!data.title && !["settings", "note"].includes(t))
        throw Error("Vui lòng nhập tên.");
      if (t === "course" && data.parent === "new-semester") {
        if (!f.term?.trim()) throw Error("Nhập tên học kỳ.");
        data.parent = put({ type: "semester", title: f.term.trim() }).id;
      }
      const saved = put(data);
      close();
      if (
        !existing &&
        ["semester", "folder", "course", "doc", "note"].includes(t)
      )
        go(saved);
      else toast("Đã cập nhật " + labels[t].toLowerCase());
    } catch (err) {
      fail(err.message);
      lock(false);
    }
  }
  return (
    <Modal
      title={
        t === "settings"
          ? "Mục tiêu học tập"
          : (existing ? "Chỉnh sửa " : "Thêm ") + labels[t].toLowerCase()
      }
      close={() => !busy && close()}
    >
      <form onSubmit={submit}>
        {t === "doc" && !existing && (
          <>
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                choose(e.dataTransfer.files[0]);
              }}
            >
              <Upload />
              {file?.name || "Kéo tệp vào đây hoặc chọn từ máy"}
              <small>Tối đa 150 MB · lưu bản sao cục bộ</small>
              <input
                type="file"
                hidden
                onChange={(e) => choose(e.target.files[0])}
              />
            </label>
            <input
              type="url"
              placeholder="Hoặc dán liên kết PDF, Slides, YouTube…"
              value={f.url || ""}
              onChange={(e) => {
                setFile(null);
                change("url", e.target.value);
              }}
            />
          </>
        )}
        {!["schedule", "settings"].includes(t) &&
          field(
            t === "course" ? "Tên học phần" : t === "note" ? "Tiêu đề" : "Tên",
            "title",
            "text",
            !["doc", "note"].includes(t),
          )}
        {duplicate && (
          <div className="dupNotice stack">
            <small>
              Đã có tài liệu <strong>&ldquo;{duplicate.title}&rdquo;</strong>{" "}
              tại vị trí này.
            </small>
            <label>
              Cách xử lý trùng tên
              <select
                value={duplicateMode}
                onChange={(e) =>
                  setDuplicateMode(e.target.value as "rename" | "replace")
                }
              >
                <option value="rename">
                  Đổi tên tự động thành &ldquo;{suggestedName}&rdquo;
                </option>
                <option value="replace">
                  Thay thế tệp hiện có (giữ nguyên ghi chú liên kết)
                </option>
              </select>
            </label>
          </div>
        )}
        {parents[t] && (
          <label>
            {t === "course"
              ? "Học kỳ"
              : ["task", "event", "schedule"].includes(t)
                ? "Học phần"
                : "Vị trí lưu"}
            <select
              required={t === "schedule"}
              value={f.parent || ""}
              onChange={(e) => change("parent", e.target.value)}
            >
              <option value="">
                {t === "course"
                  ? "Không bắt buộc"
                  : t === "schedule"
                    ? "Chọn học phần"
                    : "Độc lập"}
              </option>
              {destinations.map((x) => (
                <option key={x.id} value={x.id}>
                  {chain(x)
                    .map((y) => y.title)
                    .join(" / ")}
                </option>
              ))}
              {t === "course" && (
                <option value="new-semester">＋ Tạo học kỳ mới</option>
              )}
            </select>
          </label>
        )}
        {t === "course" &&
          f.parent === "new-semester" &&
          field("Tên học kỳ", "term", "text", true)}
        {t === "schedule" && !destinations.length && (
          <p>Hãy tạo học phần ở trang Học phần trước.</p>
        )}
        {t === "course" && (
          <>
            <div className="line">
              Màu{" "}
              {colors.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={c}
                  className={c === f.color ? "chosen" : ""}
                  style={{ background: c, width: 32, height: 30 }}
                  onClick={() => change("color", c)}
                >
                  {c === f.color && <Check />}
                </button>
              ))}
            </div>
          </>
        )}
        {["note", "doc"].includes(t) && (
          <>
            <label>
              Thẻ, cách nhau bằng dấu phẩy
              <input
                placeholder="ôn thi, chương 1"
                value={f.tags.join(",")}
                onChange={(e) => change("tags", e.target.value.split(","))}
              />
            </label>
            <div className="line wrap">
              {tags
                .filter((x) => !f.tags.includes(x))
                .map((x) => (
                  <button
                    key={x}
                    type="button"
                    onClick={() =>
                      change("tags", [...f.tags.filter(Boolean), x])
                    }
                  >
                    #{x}
                  </button>
                ))}
            </div>
          </>
        )}
        {t === "task" && (
          <>
            <label>
              Ưu tiên
              <select
                value={f.priority}
                onChange={(e) => change("priority", e.target.value)}
              >
                {["Cao", "Trung bình", "Thấp"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Tài liệu hoặc ghi chú
              <select
                value={f.related || ""}
                onChange={(e) => change("related", e.target.value)}
              >
                <option value="">Không liên kết</option>
                {list
                  .filter((x) => ["note", "doc"].includes(x.type))
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        {t === "event" && (
          <label>
            Loại
            <select
              value={f.kind}
              onChange={(e) => change("kind", e.target.value)}
            >
              <option>Sự kiện</option>
              <option>Lịch thi</option>
            </select>
          </label>
        )}
        {["task", "event"].includes(t) && (
          <>
            {field(
              t === "task" ? "Hạn hoàn thành" : "Thời gian",
              "due",
              "datetime-local",
              t === "event",
            )}
            {field("Mô tả", "desc")}
          </>
        )}
        {t === "schedule" && (
          <>
            <label>
              Lặp hằng tuần
              <select
                value={f.day}
                onChange={(e) => change("day", e.target.value)}
              >
                {week.map((v, i) => (
                  <option value={i} key={i}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <div className="pair">
              {field("Bắt đầu", "start", "time", true)}
              {field("Kết thúc", "end", "time", true)}
            </div>
            <div className="pair">
              {field("Từ ngày", "from", "date", true)}
              {field("Đến ngày", "to", "date", true)}
            </div>
            {field("Phòng học", "room")}
            {field("Giảng viên", "teacher")}
          </>
        )}
        {t === "settings" && (
          <>
            {["daily", "weekly"].map((k, i) => (
              <label key={k}>
                {i ? "Mục tiêu tuần (giờ)" : "Mục tiêu ngày (giờ)"}
                <input
                  type="number"
                  required
                  min=".25"
                  max={i ? 168 : 24}
                  step=".25"
                  value={f[k] ?? (i ? 15 : 3)}
                  onChange={(e) => change(k, +e.target.value || "")}
                />
              </label>
            ))}
          </>
        )}
        {t === "course" && (
          <details>
            <summary>Thông tin bổ sung</summary>
            {field("Mã học phần", "code")}
          </details>
        )}
        {error && <p className="danger">{error}</p>}
        <div className="line end">
          {existing && t !== "settings" && (
            <button
              type="button"
              className="danger"
              onClick={() => remove(init)}
            >
              Thùng rác
            </button>
          )}
          <button type="button" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button className="primary" disabled={busy}>
            {busy
              ? "Đang lưu…"
              : existing || t === "settings"
                ? "Lưu"
                : t === "course"
                  ? "Tạo học phần"
                  : "Tạo mới"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function formatClash(conflicts: Row[]) {
  const vnDate = (s: string) => s.split("-").reverse().join("/");
  return conflicts
    .map((x) => {
      const name = byId(x.parent)?.title || x.title || "Lịch học";
      const room = x.room ? ` · Phòng ${x.room}` : "";
      return `${name} (${week[Number(x.day)]}, ${x.start}–${x.end}${room}, ${vnDate(x.from)}–${vnDate(x.to)})`;
    })
    .join("; ");
}