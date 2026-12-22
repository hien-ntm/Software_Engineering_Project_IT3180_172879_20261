import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  ImagePlus,
  Undo,
  Redo,
  Code,
  History,
  Pin,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Download,
  Columns2,
  ArrowLeftRight,
  NotebookPen,
  FileText,
  Expand,
  Shrink,
  Settings2,
  X,
} from "lucide-react";
import {
  Row,
  put,
  patch,
  toast,
  upload,
  plain,
  flush,
  byId,
  alive,
  rows,
} from "./store";
import { Modal } from "./ui";
import Pdf from "./Pdf";
import { Node } from "@tiptap/core";
import {
  ChevronDown,
  Ellipsis,
  Check,
  Sun,
  Moon,
  Library,
  ArrowLeft,
} from "lucide-react";
import { course, status } from "./store";

const PagePin = Node.create({
  name: "pagePin",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return {
      source: { default: null, parseHTML: (el) => el.dataset.source },
      page: { default: 1, parseHTML: (el) => Number(el.dataset.page) },
    };
  },
  parseHTML() {
    return [{ tag: "button[data-page]" }];
  },
  renderHTML({ node }) {
    return [
      "button",
      {
        "data-source": node.attrs.source,
        "data-page": node.attrs.page,
        type: "button",
        class: "pagePin",
      },
      (node.attrs.source ? node.attrs.source + " · " : "") +
        "Trang " +
        node.attrs.page,
    ];
  },
});
export function Save() {
  return (
    <button
      title="Trạng thái lưu"
      className={"save " + (status && status !== "Đang lưu…" ? "danger" : "")}
      onClick={flush}
    >
      {!status && <Check />}
      {status || "Đã lưu"}
    </button>
  );
}

function Editor({ note, jump, page, edit, controls = null, bridge = null }) {
  const [more, toggle] = useState(false);
  const invoke = useRef(jump);
  invoke.current = jump;
  function save(changes) {
    if (!byId(note.id)) {
      put({ ...note, ...changes });
      if (note.parent) patch(byId(note.parent), { current: note.id });
    } else patch(note, changes);
  }
  const file = useRef<HTMLInputElement>(null);
  const [versions, setVersions] = useState(null),
    [confirm, setConfirm] = useState(null);
  async function addImage(f: File) {
    try {
      const { url } = await upload(f, "image");
      if (!editor || editor.isDestroyed) {
        toast("Hãy chèn lại ảnh vào ghi chú đang mở");
        return;
      }
      const end = editor.state.selection.to;
      editor
        .chain()
        .focus()
        .insertContentAt(end, [
          { type: "image", attrs: { src: url, alt: f.name } },
          { type: "paragraph" },
        ])
        .run();
    } catch (e) {
      toast(e.message);
    }
  }
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ link: { openOnClick: false } }),
        PagePin,
        TaskList,
        TaskItem.configure({ nested: true }),
        Highlight,
        Image.configure({ allowBase64: false }),
      ],
      content: note.body || "",
      editorProps: {
        attributes: { "aria-label": "Nội dung ghi chú", spellcheck: "false" },
        handleClick: (_, pos, e) => {
          const el = (e.target as HTMLElement).closest<HTMLButtonElement>(
            ".pagePin",
          );
          if (!el) return false;
          invoke.current?.(+el.dataset.page);
          return true;
        },
        handlePaste: (_, e) => {
          const f = Array.from(e.clipboardData.files).find((f) =>
            f.type.startsWith("image/"),
          );
          if (!f) return false;
          e.preventDefault();
          addImage(f);
          return true;
        },
        handleDrop: (view, e) => {
          const f = e.dataTransfer.files[0];
          if (!f) return false;
          e.preventDefault();
          const hit = view.posAtCoords({ left: e.clientX, top: e.clientY });
          if (hit) editor.commands.setTextSelection(hit.pos);
          addImage(f);
          return true;
        },
      },
      onUpdate: ({ editor }) => save({ body: editor.getJSON() }),
    },
    [note.id],
  );
  useEffect(() => {
    if (!bridge) return;
    bridge.current = editor;
    return () => {
      bridge.current = null;
    };
  }, [editor, bridge]);
  if (!editor) return null;
  const tools: any[] = [
    [Bold, "Đậm", "bold", "toggleBold"],
    [Italic, "Nghiêng", "italic", "toggleItalic"],
    [Underline, "Gạch chân", "underline", "toggleUnderline"],
    [Strikethrough, "Gạch ngang", "strike", "toggleStrike"],
    [Highlighter, "Tô sáng", "highlight", "toggleHighlight"],
    [Heading1, "Tiêu đề 1", "heading", "toggleHeading", { level: 1 }],
    [Heading2, "Tiêu đề 2", "heading", "toggleHeading", { level: 2 }],
    [List, "Danh sách", "bulletList", "toggleBulletList"],
    [ListOrdered, "Đánh số", "orderedList", "toggleOrderedList"],
    [ListChecks, "Checklist", "taskList", "toggleTaskList"],
    [Code, "Mã nguồn", "codeBlock", "toggleCodeBlock"],
    [Undo, "Hoàn tác", "", "undo"],
    [Redo, "Làm lại", "", "redo"],
  ];
  const tool = ([Icon, label, key, cmd, arg], i) => (
    <button
      key={label}
      title={label}
      className={key && editor.isActive(key, arg) ? "active" : ""}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        editor.chain().focus()[cmd](arg).run();
        toggle(false);
      }}
    >
      <Icon />
      {more && ![0, 1, 2, 7, 9].includes(i) ? label : null}
    </button>
  );
  const main = [0, 1, 2, 7, 9];
  return (
    <div className="editor stack">
      <div className="line pick">
        <input
          className="noteTitle grow"
          aria-label="Tiêu đề ghi chú"
          placeholder="Chưa có tiêu đề"
          value={note.title}
          onChange={(e) => save({ title: e.target.value })}
        />
        {controls}
      </div>
      <div className="line tools">
        {main.map((i) => tool(tools[i], i))}
        <button
          title="Chèn ảnh"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => file.current.click()}
        >
          <ImagePlus />
        </button>
        <input
          type="file"
          hidden
          ref={file}
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => {
            const f = e.target.files[0];
            if (f) addImage(f);
            e.target.value = "";
          }}
        />
        <button title="Thêm công cụ" onClick={() => toggle(!more)}>
          <Ellipsis />
        </button>
      </div>
      {more && (
        <Modal title="Công cụ ghi chú" close={() => toggle(false)}>
          <div className="line wrap">
            {tools.map((t, i) => (main.includes(i) ? null : tool(t, i)))}
          </div>
          <button
            className="result"
            onClick={() => {
              toggle(false);
              save({});
              edit(byId(note.id));
            }}
          >
            <Settings2 />
            Thẻ và thuộc tính
          </button>
          <button
            className="result"
            title="Lịch sử"
            onClick={async () => {
              toggle(false);
              await flush();
              try {
                setVersions(
                  await (await fetch("/api/versions/" + note.id)).json(),
                );
              } catch {
                toast("Không đọc được lịch sử");
              }
            }}
          >
            <History />
            Lịch sử
          </button>
        </Modal>
      )}
      <EditorContent editor={editor} className="writing grow" />
      <div className="foot line wrap">
        <Save />
        <div className="grow" />
        {jump &&
          note.pins?.map((p) => (
            <span className="line" key={p}>
              <button onClick={() => jump(p)}>Tr. {p}</button>
              <button
                title="Bỏ ghim"
                onClick={() => save({ pins: note.pins.filter((n) => n !== p) })}
              >
                <X />
              </button>
            </span>
          ))}
        {jump && page && (
          <button
            className="pinLink"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContentAt(editor.state.selection.to, {
                  type: "pagePin",
                  attrs: { page },
                })
                .run()
            }
          >
            <Pin />
            Ghim trang {page}
          </button>
        )}
      </div>
      {versions && (
        <Modal title="Lịch sử nội dung" close={() => setVersions(null)}>
          {!versions.length && <p>Chưa có phiên bản cũ.</p>}
          {versions.map((v) => (
            <div className="item" key={v.time}>
              <div className="grow">
                {new Date(v.time).toLocaleString("vi-VN")}
                <small>
                  {plain(v.body).slice(0, 100) || "Ảnh hoặc nội dung trống"}
                </small>
              </div>
              <button
                onClick={() => {
                  if (confirm !== v.time) return setConfirm(v.time);
                  editor.commands.setContent(v.body);
                  setVersions(null);
                }}
              >
                {confirm === v.time ? "Xác nhận" : "Khôi phục"}
              </button>
            </div>
          ))}
        </Modal>
      )}
    </div>
  );
}

export default function Study({ x, edit, go }) {
  const bridge = useRef<import("@tiptap/core").Editor>(null);
  async function excerpt(page: number, text?: string, image?: File) {
    const ed = bridge.current;
    if (!ed || ed.isDestroyed) return toast("Chưa mở được ghi chú.");
    const pos = ed.state.selection.to;
    const before = ed.state.doc;
    try {
      const block = image
        ? {
            type: "image",
            attrs: {
              src: (await upload(image, "image")).url,
              alt: "Trang " + page,
            },
          }
        : {
            type: "blockquote",
            content: [{ type: "paragraph", content: [{ type: "text", text }] }],
          };
      if (ed.isDestroyed || before !== ed.state.doc)
        return toast("Ghi chú đã thay đổi. Vui lòng chèn lại.");
      const source = {
        type: "paragraph",
        content: [{ type: "pagePin", attrs: { source: x.title, page } }],
      };
      if (byId(x.id).mode === "doc") patch(x, { mode: "both" });
      const ok = ed
        .chain()
        .insertContentAt(pos, [block, source, { type: "paragraph" }])
        .focus()
        .scrollIntoView()
        .run();
      toast(
        ok
          ? "Đã chèn vào ghi chú · Trang " + page
          : "Đặt con trỏ vào đoạn văn rồi thử lại.",
      );
    } catch (e) {
      toast(e.message);
    }
  }
  const isDoc = x.type === "doc",
    pdf = x.mime === "application/pdf";
  const notes = rows
    .filter((n) => n.type === "note" && n.parent === x.id && alive(n))
    .sort((a, b) => a.created - b.created);
  const draft = useRef({
    id: crypto.randomUUID(),
    parent: x.id,
    type: "note",
    title: "Ghi chú " + x.title.replace(/\.pdf$/i, ""),
    updated: Date.now(),
  });
  const mode = x.mode || "both",
    reverse = !!x.reverse;
  const [ratio, setRatio] = useState(x.ratio || 55),
    [request, seek] = useState(null),
    [page, onPage] = useState(x.page || 1);
  const note = isDoc
    ? notes.find((n) => n.id === x.current) || notes[0] || draft.current
    : x;
  const parent = byId(x.parent);
  function jump(n) {
    if (isDoc) {
      if (mode === "note") patch(x, { mode: "both" });
      seek({ page: n });
    } else if (parent?.type === "doc") {
      patch(parent, { mode: "both", current: x.id, page: n, offset: 0 });
      go(parent);
    }
  }
  const choose = (id) => patch(x, { current: id });
  const create = () =>
    choose(
      put({
        type: "note",
        parent: x.id,
        title: "Ghi chú " + (notes.length + 1),
      }).id,
    );
  if (!isDoc)
    return (
      <div className="standalone stack">
        {byId(x.parent)?.type === "doc" && (
          <button
            onClick={() => {
              patch(byId(x.parent), { current: x.id, mode: "both" });
              go(x.parent);
            }}
          >
            <Columns2 />
            Mở cùng tài liệu
          </button>
        )}
        <Editor
          note={x}
          jump={parent?.type === "doc" ? jump : null}
          page={null}
          edit={edit}
        />
      </div>
    );
  return (
    <div className="stack full">
      <div
        className="split grow"
        style={
          {
            flexDirection: reverse ? "row-reverse" : "row",
            "--ratio": ratio + "%",
          } as any
        }
      >
        <section
          className="stack reader"
          hidden={mode === "note"}
          style={{ width: mode === "doc" ? "100%" : undefined }}
        >
          {pdf ? (
            <Pdf {...{ doc: x, request, onPage, excerpt }} />
          ) : x.mime.startsWith("image/") ? (
            <div className="paper grow">
              <img src={x.url} />
            </div>
          ) : x.embed ? (
            <>
              <iframe
                className="grow"
                title="Xem liên kết"
                src={x.embed}
                allowFullScreen
              />
              <small>Nếu bị giới hạn quyền xem, chọn Mở ngoài.</small>
            </>
          ) : (
            <div className="empty">
              <FileText />
              <p>{x.title}</p>
              <a href={x.url} target="_blank" rel="noreferrer">
                {x.url.startsWith("/")
                  ? "Tải xuống để xem trên máy"
                  : "Mở liên kết trong tab mới"}
              </a>
            </div>
          )}
        </section>
        {mode === "both" && (
          <div
            className="divider"
            onLostPointerCapture={() => patch(x, { ratio })}
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const r = e.currentTarget.parentElement.getBoundingClientRect(),
                  pos = ((e.clientX - r.left) / r.width) * 100,
                  n = Math.min(76, Math.max(25, reverse ? 100 - pos : pos));
                setRatio(n);
              }
            }}
          />
        )}
        <section className="stack grow" hidden={mode === "doc"}>
          <Editor
            key={note.id}
            bridge={bridge}
            note={note}
            jump={pdf ? jump : null}
            page={page}
            edit={edit}
            controls={
              <>
                {notes.length > 0 && (
                  <label className="chooser">
                    <ChevronDown />
                    <select
                      aria-label="Chọn ghi chú"
                      value={note.id}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {notes.map((n) => (
                        <option value={n.id} key={n.id}>
                          {n.title || "Chưa có tiêu đề"}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  title="Ghi chú mới"
                  aria-label="Ghi chú mới"
                  onClick={() =>
                    byId(note.id)
                      ? create()
                      : document.querySelector<HTMLElement>(".tiptap")?.focus()
                  }
                >
                  <Plus />
                </button>
              </>
            }
          />
        </section>
      </div>
    </div>
  );
}
