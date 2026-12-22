import { useEffect, useState, useRef } from "react";
import { format } from "date-fns";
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
  RotateCcw,
  AlertTriangle,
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
  chain,
  commit,
  labels,
  matches,
  Row,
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

export function splitFileName(name: string): { base: string; ext: string } {
  const trimmed = name.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot > 0) {
    return { base: trimmed.slice(0, lastDot), ext: trimmed.slice(lastDot) };
  }
  return { base: trimmed, ext: "" };
}

export function findDuplicateDoc(
  name: string,
  parentId: string,
  list: Row[],
): Row | undefined {
  const target = name.trim().toLowerCase();
  if (!target) return undefined;
  return list.find(
    (r) =>
      r.type === "doc" &&
      !r.deleted &&
      alive(r) &&
      (r.parent || "") === (parentId || "") &&
      ((r.title || "").trim().toLowerCase() === target ||
        (r.filename || "").trim().toLowerCase() === target),
  );
}

export function makeUniqueFileName(
  name: string,
  parentId: string,
  list: Row[],
): string {
  const trimmed = name.trim();
  if (!findDuplicateDoc(trimmed, parentId, list)) return trimmed;
  const { base, ext } = splitFileName(trimmed);
  let i = 1;
  while (findDuplicateDoc(`${base} (${i})${ext}`, parentId, list)) i++;
  return `${base} (${i})${ext}`;
}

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
    [tagFilter, setTagFilter] = useState(""),
    [conflicts, setConflicts] = useState<Array<{ file: File; existing: Row }>>(
      [],
    ),
    [applyAll, setApplyAll] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const batchRef = useRef({ added: 0, replaced: 0, skipped: 0 });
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
  function finishBatch() {
    const { added, replaced, skipped } = batchRef.current;
    batchRef.current = { added: 0, replaced: 0, skipped: 0 };
    setApplyAll(false);
    if (added + replaced > 0) query("");
    const parts = [
      added ? `thêm ${added}` : "",
      replaced ? `thay thế ${replaced}` : "",
      skipped ? `bỏ qua ${skipped}` : "",
    ].filter(Boolean);
    if (!parts.length) return;
    if (added && !replaced && !skipped) {
      toast("Đã đổi tên và thêm " + added + " tài liệu");
    } else if (replaced && !added && !skipped) {
      toast("Đã thay thế " + replaced + " tài liệu");
    } else if (skipped && !added && !replaced) {
      toast("Đã bỏ qua " + skipped + " tệp trùng tên");
    } else {
      toast("Đã xử lý: " + parts.join(", "));
    }
  }
  async function add(files: File[]) {
    if (!files.length || busy) return;
    const parentId = x?.id || "";
    setBusy(true);
    let added = 0;
    const queuedConflicts: Array<{ file: File; existing: Row }> = [];
    for (const file of files) {
      const existing = findDuplicateDoc(file.name, parentId, rows);
      if (existing) {
        queuedConflicts.push({ file, existing });
        continue;
      }
      try {
        const meta = await upload(file);
        put({
          type: "doc",
          parent: parentId,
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
    if (queuedConflicts.length) {
      batchRef.current = { added, replaced: 0, skipped: 0 };
      setApplyAll(false);
      setConflicts(queuedConflicts);
    } else if (added) {
      query("");
      if (added === files.length) toast("Đã thêm " + added + " tài liệu");
    }
  }
  async function resolveConflict(action: "rename" | "replace" | "skip") {
    if (!conflicts.length || busy) return;
    const parentId = x?.id || "";
    const targets = applyAll ? conflicts : [conflicts[0]];
    const remaining = applyAll ? [] : conflicts.slice(1);
    setBusy(true);
    for (const item of targets) {
      const existing = findDuplicateDoc(item.file.name, parentId, rows);
      try {
        if (action === "skip") {
          batchRef.current.skipped++;
        } else if (action === "replace" && existing) {
          const meta = await upload(item.file);
          patch(existing, {
            ...meta,
            filename: item.file.name,
            page: 1,
            offset: 0,
          });
          batchRef.current.replaced++;
        } else {
          const uniqueName = makeUniqueFileName(item.file.name, parentId, rows);
          const meta = await upload(item.file);
          put({
            type: "doc",
            parent: parentId,
            filename: uniqueName,
            title: uniqueName,
            ...meta,
          });
          batchRef.current.added++;
        }
      } catch (err) {
        toast(err.message);
      }
    }
    setBusy(false);
    setConflicts(remaining);
    if (!remaining.length) finishBatch();
  }
  function closeConflicts() {
    if (busy) return;
    batchRef.current.skipped += conflicts.length;
    setConflicts([]);
    finishBatch();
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
      {conflicts.length > 0 && (() => {
        const current = conflicts[0];
        const parentId = x?.id || "";
        const liveExisting =
          findDuplicateDoc(current.file.name, parentId, rows) ||
          current.existing;
        const suggestedName = makeUniqueFileName(
          current.file.name,
          parentId,
          rows,
        );
        return (
          <Modal title="Tệp trùng tên" close={closeConflicts}>
            {conflicts.length > 1 && (
              <small className="muted">
                Còn {conflicts.length} tệp trùng tên trong danh sách tải lên.
              </small>
            )}
            <div className="dupCard stack">
              <p>
                Tệp <strong>{current.file.name}</strong> đã tồn tại tại vị trí
                này.
              </p>
              <small>
                Tệp hiện có: {liveExisting.title}
                {liveExisting.updated
                  ? " · cập nhật " +
                    format(liveExisting.updated, "dd/MM/yyyy · HH:mm")
                  : ""}
              </small>
              <small>
                Tên gợi ý nếu giữ cả hai: <strong>{suggestedName}</strong>
              </small>
            </div>
            <small className="dupHint">
              Chọn &ldquo;Thay thế tệp cũ&rdquo; sẽ giữ nguyên ghi chú liên
              kết, thẻ và trạng thái học hiện có.
            </small>
            {conflicts.length > 1 && (
              <label className="applyAll line">
                <input
                  type="checkbox"
                  checked={applyAll}
                  onChange={(e) => setApplyAll(e.target.checked)}
                />
                Áp dụng cho tất cả tệp trùng còn lại
              </label>
            )}
            <div className="line end wrap">
              <button
                type="button"
                disabled={busy}
                onClick={() => resolveConflict("skip")}
              >
                Bỏ qua
              </button>
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => resolveConflict("replace")}
              >
                Thay thế tệp cũ
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => resolveConflict("rename")}
              >
                {busy ? "Đang tải…" : "Đổi tên tự động"}
              </button>
            </div>
          </Modal>
        );
      })()}
    </section>
  );
}

const TRASH_KINDS = [
  ["all", "Tất cả"],
  ["doc", "Tài liệu"],
  ["folder", "Thư mục"],
  ["note", "Ghi chú"],
  ["other", "Khác"],
] as const;

export function RemoveModal({
  item,
  close,
  onConfirm,
}: {
  item: Row;
  close: () => void;
  onConfirm: () => void;
}) {
  const descendants = rows.filter(
    (r) => r.id !== item.id && alive(r) && chain(r).includes(item),
  );
  const counts = new Map<string, number>();
  for (const r of descendants) {
    const label = (labels[r.type] || r.type).toLowerCase();
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  const breakdown = Array.from(counts.entries())
    .map(([label, n]) => `${n} ${label}`)
    .join(", ");
  const locationPath =
    chain(item)
      .slice(0, -1)
      .map((y) => y.title)
      .join(" / ") || "Thư viện gốc";
  return (
    <Modal title="Chuyển vào thùng rác?" close={close}>
      <div className="removeTarget line">
        <Icon x={item} />
        <div className="grow">
          <strong>{item.title || "Chưa đặt tên"}</strong>
          <small>
            {labels[item.type] || item.type} · {locationPath}
          </small>
        </div>
      </div>
      {descendants.length > 0 && (
        <div className="warnBox line">
          <AlertTriangle />
          <span>
            Cùng <strong>{descendants.length} mục bên trong</strong> (
            {breakdown}) cũng sẽ bị ẩn tạm thời.
          </span>
        </div>
      )}
      <p className="muted">
        Bạn có thể khôi phục mục này bất cứ lúc nào trong Thùng rác.
      </p>
      <div className="line end">
        <button type="button" onClick={close}>
          Hủy
        </button>
        <button type="button" className="primary dangerBtn" onClick={onConfirm}>
          Xác nhận
        </button>
      </div>
    </Modal>
  );
}

export function TrashView({ trash }: { trash: Row[] }) {
  const [q, setQ] = useState(""),
    [kind, setKind] = useState("all"),
    [confirmAll, setConfirmAll] = useState(false);
  if (!trash.length) return <p className="muted">Thùng rác trống.</p>;
  const sorted = [...trash].sort(
    (a, b) => (b.deletedAt || b.updated || 0) - (a.deletedAt || a.updated || 0),
  );
  const filtered = sorted.filter((y) => {
    if (kind === "other") {
      if (["doc", "folder", "note"].includes(y.type)) return false;
    } else if (kind !== "all" && y.type !== kind) {
      return false;
    }
    return matches(y, q);
  });
  const hiddenChildCount = (y: Row) =>
    rows.filter((r) => r.id !== y.id && !r.deleted && chain(r).includes(y))
      .length;
  function restoreItem(y: Row) {
    const toRestore = chain(y).filter((z) => z.deleted);
    const restoredAncestors = toRestore.length - 1;
    const childCount = hiddenChildCount(y);
    commit(toRestore.map((z) => ({ ...z, deleted: false, deletedAt: null })));
    const name = y.title || labels[y.type] || "mục";
    if (restoredAncestors > 0) {
      toast(`Đã khôi phục "${name}" (kèm mục cha liên quan)`);
    } else if (childCount > 0) {
      toast(`Đã khôi phục "${name}" cùng ${childCount} mục bên trong`);
    } else {
      toast(`Đã khôi phục "${name}"`);
    }
  }
  function restoreAll() {
    commit(trash.map((z) => ({ ...z, deleted: false, deletedAt: null })));
    setConfirmAll(false);
    toast(`Đã khôi phục tất cả ${trash.length} mục`);
  }
  const hasFilter = Boolean(q.trim()) || kind !== "all";
  return (
    <div className="stack trashView">
      <div className="trashBar line wrap">
        <span className="muted grow">
          {trash.length} mục trong thùng rác · dữ liệu vẫn được giữ an toàn cho
          đến khi khôi phục
        </span>
        {trash.length > 1 && (
          <button
            type="button"
            className="outline"
            onClick={() => setConfirmAll(true)}
          >
            <RotateCcw />
            Khôi phục tất cả
          </button>
        )}
      </div>
      <div className="searchField line">
        <input
          className="fileSearch grow"
          placeholder="Tìm trong thùng rác…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button type="button" title="Xóa từ khóa" onClick={() => setQ("")}>
            <X />
          </button>
        )}
      </div>
      <div className="line wrap trashFilters">
        {TRASH_KINDS.map(([k, label]) => (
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
      {filtered.map((y) => {
        const childCount = hiddenChildCount(y);
        const path =
          chain(y)
            .slice(0, -1)
            .map((z) => z.title)
            .join(" / ") || "Độc lập";
        const meta = [
          labels[y.type] || y.type,
          path,
          y.deletedAt
            ? "Đã xóa " + format(y.deletedAt, "dd/MM/yyyy · HH:mm")
            : null,
          childCount ? `+ ${childCount} mục bên trong` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <div key={y.id} className="item trashItem">
            <Icon x={y} />
            <div className="grow">
              <div>{y.title || "Chưa đặt tên"}</div>
              <small>{meta}</small>
            </div>
            <button type="button" onClick={() => restoreItem(y)}>
              <RotateCcw />
              Khôi phục
            </button>
          </div>
        );
      })}
      {!filtered.length && (
        <div className="filterEmpty">
          <p className="muted">Không có mục phù hợp trong thùng rác.</p>
          {hasFilter && (
            <button
              type="button"
              className="outline"
              onClick={() => {
                setQ("");
                setKind("all");
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      )}
      {confirmAll && (
        <Modal title="Khôi phục tất cả?" close={() => setConfirmAll(false)}>
          <p>
            Toàn bộ <strong>{trash.length} mục</strong> trong thùng rác sẽ được
            đưa trở lại vị trí ban đầu.
          </p>
          <div className="line end">
            <button type="button" onClick={() => setConfirmAll(false)}>
              Hủy
            </button>
            <button type="button" className="primary" onClick={restoreAll}>
              Khôi phục ngay
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
