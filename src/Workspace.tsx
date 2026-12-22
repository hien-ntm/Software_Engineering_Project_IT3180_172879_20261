import { useEffect, useState, useRef } from "react";
import {
  Columns2,
  ArrowLeftRight,
  FileText,
  NotebookPen,
  Moon,
  Sun,
  Library,
  ExternalLink,
  Download,
  FolderPlus,
  Upload,
  Plus,
  Search,
  SlidersHorizontal,
  ArrowDownAZ,
  Link,
  Folder,
  X,
} from "lucide-react";
import {
  alive,
  rows,
  course,
  patch,
  upload,
  put,
  toast,
  info,
  byId,
} from "./store";
import { Modal, Icon } from "./ui";

export function Theme() {
  const [dark, set] = useState(() =>
    ["night", "dark"].includes(localStorage.getItem("theme")),
  );
  useEffect(() => {
    const theme = dark ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [dark]);
  return (
    <button
      title="Giao diện"
      aria-label={dark ? "Chuyển sang sáng" : "Chuyển sang tối"}
      onClick={() => set(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
export function Layout({ x, go }) {
  const [open, show] = useState("");
  const c = course(x);
  const files = rows
    .filter(
      (v) =>
        v.type === "doc" &&
        alive(v) &&
        (c ? course(v)?.id === c.id : v.parent === x.parent),
    )
    .sort((a, b) => a.title.localeCompare(b.title, "vi"));
  return (
    <>
      <button title="Bố cục" onClick={() => show("layout")}>
        <Columns2 />
      </button>
      {open === "layout" && (
        <Modal title="Bố cục" close={() => show("")}>
          {[
            [Columns2, "both", "Song song"],
            [FileText, "doc", "Chỉ tài liệu"],
            [NotebookPen, "note", "Chỉ ghi chú"],
          ].map(([I, m, t]: any) => (
            <button
              className={"result " + ((x.mode || "both") === m ? "active" : "")}
              key={m}
              onClick={() => {
                patch(x, { mode: m });
                show("");
              }}
            >
              <I />
              {t}
            </button>
          ))}
          <button
            className="result"
            onClick={() => {
              patch(x, { reverse: !x.reverse, mode: "both" });
              show("");
            }}
          >
            <ArrowLeftRight />
            Đổi bên
          </button>
          <button className="result" onClick={() => show("files")}>
            <Library />
            Tài liệu cùng {c ? "học phần" : "thư mục"}
          </button>
        </Modal>
      )}
      {open === "files" && (
        <Modal title={c?.title || "Tài liệu"} close={() => show("")}>
          {files.map((v) => (
            <button
              className={"result " + (v.id === x.id ? "active" : "")}
              key={v.id}
              onClick={() => {
                show("");
                go(v);
              }}
            >
              <Icon x={v} />
              {v.title}
            </button>
          ))}
        </Modal>
      )}
    </>
  );
}
export function DocOptions({ x }) {
  const local = x.url.startsWith("/");
  return (
    <>
      <label>
        Trạng thái học
        <select
          value={x.state || "Chưa học"}
          onChange={(e) => patch(x, { state: e.target.value })}
        >
          {["Chưa học", "Đang học", "Đã học", "Cần ôn lại", "Tham khảo"].map(
            (t) => (
              <option key={t}>{t}</option>
            ),
          )}
        </select>
      </label>
      <a
        className="result"
        href={x.url}
        target="_blank"
        rel="noreferrer"
        download={local ? x.filename : undefined}
      >
        {local ? <Download /> : <ExternalLink />}
        {local ? "Tải về" : "Mở ngoài"}
      </a>
    </>
  );
}

const STUDY_STATES = [
  "Chưa học",
  "Đang học",
  "Đã học",
  "Cần ôn lại",
  "Tham khảo",
];
const KIND_FILTERS = [
  ["all", "Tất cả"],
  ["folder", "Thư mục"],
  ["pdf", "PDF"],
  ["link", "Liên kết"],
  ["other", "Tệp khác"],
] as const;

export function Files({
  x,
  notes,
  newItem,
  items,
  line,
  q,
  query,
  sort,
  setSort,
  modal,
  edit,
  remove,
}) {
  const [drag, setDrag] = useState(false),
    [busy, setBusy] = useState(false),
    [context, show] = useState(false),
    [search, find] = useState(false),
    [showFilters, setShowFilters] = useState(false),
    [kindFilter, setKindFilter] = useState("all"),
    [stateFilter, setStateFilter] = useState(""),
    [tagFilter, setTagFilter] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setKindFilter("all");
    setStateFilter("");
    setTagFilter("");
  }, [x?.id, notes]);
  const availableTags = Array.from(
    new Set([
      ...items.flatMap((v) => v.tags || []),
      ...(tagFilter ? [tagFilter] : []),
    ]),
  ).sort((a, b) => a.localeCompare(b, "vi"));
  const filteredItems = items.filter((v) => {
    if (!notes && kindFilter !== "all") {
      if (kindFilter === "folder" && v.type !== "folder") return false;
      if (
        kindFilter === "pdf" &&
        !(v.type === "doc" && v.mime === "application/pdf")
      )
        return false;
      if (kindFilter === "link" && !(v.type === "doc" && v.mime === "link"))
        return false;
      if (
        kindFilter === "other" &&
        !(v.type === "doc" && v.mime !== "application/pdf" && v.mime !== "link")
      )
        return false;
    }
    if (
      !notes &&
      stateFilter &&
      !(v.type === "doc" && (v.state || "Chưa học") === stateFilter)
    )
      return false;
    if (tagFilter && !v.tags?.includes(tagFilter)) return false;
    return true;
  });
  const activeFilterCount =
    (!notes && kindFilter !== "all" ? 1 : 0) +
    (!notes && stateFilter ? 1 : 0) +
    (tagFilter ? 1 : 0);
  const hasFilter = Boolean(q.trim()) || activeFilterCount > 0;
  function clearFilters() {
    query("");
    setKindFilter("all");
    setStateFilter("");
    setTagFilter("");
  }
  async function add(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    let added = 0;
    for (const file of files) {
      try {
        const meta = await upload(file);
        put({
          type: "doc",
          parent: x?.id || "",
          filename: file.name,
          title: file.name,
          ...meta,
        });
        added++;
      } catch (err) {
        toast(err.message);
      }
    }
    setBusy(false);
    if (added) {
      query("");
      if (added === files.length) toast("Đã thêm " + added + " tài liệu");
    }
  }
  function paste(text) {
    try {
      const meta = info(text);
      const u = new URL(meta.url);
      put({
        type: "doc",
        parent: x?.id || "",
        title: decodeURIComponent(u.pathname.split("/").pop() || u.hostname),
        ...meta,
      });
      query("");
      toast("Đã thêm liên kết");
    } catch {
      toast("Liên kết không hợp lệ");
    }
  }
  useEffect(() => {
    function pasted(e: ClipboardEvent) {
      if (
        notes ||
        modal ||
        context ||
        (e.target as HTMLElement).closest("input,textarea,[contenteditable]")
      )
        return;
      const text = e.clipboardData.getData("text/plain").trim();
      if (/^https?:\/\//i.test(text)) {
        e.preventDefault();
        paste(text);
      } else if (e.clipboardData.files.length) {
        e.preventDefault();
        add(Array.from(e.clipboardData.files));
      }
    }
    window.addEventListener("paste", pasted);
    return () => window.removeEventListener("paste", pasted);
  });
  const folder = () => {
    show(false);
    newItem("folder");
  };
  return (
    <section
      className={"files " + (drag ? "dragging" : "")}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest("button,input,select,.item"))
          return;
        e.preventDefault();
        show(true);
      }}
      onDragOver={(e) => {
        if (!notes) {
          e.preventDefault();
          setDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (notes) return;
        const files = Array.from(e.dataTransfer.files);
        if (files.length) add(files);
        else paste(e.dataTransfer.getData("text/plain"));
      }}
    >
      <div className="line wrap actions">
        {notes ? (
          <button className="primary" onClick={() => newItem("note")}>
            <Plus />
            Ghi chú
          </button>
        ) : (
          <>
            <button
              className="primary"
              disabled={busy}
              onClick={() => picker.current.click()}
            >
              <Upload />
              {busy ? "Đang tải…" : "Tải tài liệu"}
            </button>
            <input
              ref={picker}
              hidden
              multiple
              type="file"
              onChange={(e) => {
                add(Array.from(e.target.files));
                e.target.value = "";
              }}
            />
            <button className="outline" onClick={folder}>
              <Folder />
              Thư mục
            </button>
          </>
        )}
        <div className="grow" />
        <button
          title="Tìm trong danh sách"
          className={search || q ? "active" : ""}
          onClick={() => {
            find(!search);
            query("");
          }}
        >
          <Search />
        </button>
        <button
          title="Lọc tài liệu"
          aria-expanded={showFilters}
          className={showFilters || activeFilterCount ? "active" : ""}
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal />
          {activeFilterCount > 0 && (
            <span className="badge">{activeFilterCount}</span>
          )}
        </button>
        <label className="chooser">
          <ArrowDownAZ />
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="manual">Tùy chỉnh</option>
            <option value="name">Tên A–Z</option>
            <option value="recent">Mới sửa</option>
          </select>
        </label>
      </div>
      {(search || q) && (
        <div className="searchField line">
          <input
            autoFocus
            className="fileSearch grow"
            placeholder="Tìm tên, nội dung, #thẻ…"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
          {q && (
            <button
              type="button"
              title="Xóa từ khóa"
              onClick={() => query("")}
            >
              <X />
            </button>
          )}
        </div>
      )}
      {(showFilters || activeFilterCount > 0) && (
        <div className="filterBar stack">
          {!notes && (
            <div className="line wrap">
              {KIND_FILTERS.map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  className={"chip " + (kindFilter === k ? "active" : "")}
                  onClick={() => setKindFilter(k)}
                >
                  {label}
                </button>
              ))}
              <select
                aria-label="Lọc trạng thái học"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                {STUDY_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
          {availableTags.length > 0 && (
            <div className="line wrap">
              {availableTags.map((t) => (
                <button
                  type="button"
                  key={t}
                  className={"chip " + (tagFilter === t ? "active" : "")}
                  onClick={() => setTagFilter(tagFilter === t ? "" : t)}
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
          {notes && !availableTags.length && (
            <small className="muted">Chưa có thẻ để lọc ghi chú.</small>
          )}
        </div>
      )}
      {hasFilter && (
        <div className="filterSummary line wrap">
          <small className="grow">
            Hiển thị {filteredItems.length} / {items.length} mục
          </small>
          <button type="button" onClick={clearFilters}>
            Xóa bộ lọc
          </button>
        </div>
      )}
      {filteredItems.map((v) => (
        <div
          key={v.id}
          onKeyDown={(e) => {
            if (e.key === "F2") edit(v);
            if (e.key === "Delete") remove(v);
          }}
        >
          {line(v)}
        </div>
      ))}
      {!filteredItems.length && (notes || hasFilter) && (
        <div className="filterEmpty">
          <p className="muted">
            {hasFilter
              ? "Không có mục phù hợp với bộ lọc."
              : "Chưa có ghi chú."}
          </p>
          {hasFilter && (
            <button type="button" className="outline" onClick={clearFilters}>
              Xóa bộ lọc
            </button>
          )}
        </div>
      )}
      {!notes && (
        <button className="drop" onClick={() => newItem("doc")}>
          <Link />
          Kéo tệp vào đây hoặc dán liên kết
        </button>
      )}
      {context && (
        <Modal title="Thêm vào đây" close={() => show(false)}>
          {!notes && (
            <>
              <button className="result" onClick={folder}>
                Thư mục
              </button>
              <button
                className="result"
                onClick={() => {
                  show(false);
                  newItem("doc");
                }}
              >
                Tài liệu hoặc liên kết
              </button>
            </>
          )}
          <button
            className="result"
            onClick={() => {
              show(false);
              newItem("note");
            }}
          >
            Ghi chú
          </button>
        </Modal>
      )}
    </section>
  );
}
