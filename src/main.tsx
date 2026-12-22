import { Layout, Theme, DocOptions, Files } from "./Workspace";
import { ArrowLeft } from "lucide-react";
import "./workspace.css";
import { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Library,
  NotebookPen,
  CheckSquare,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  Trash2,
  Settings,
  Star,
  Search,
  PanelLeft,
  Plus,
  ChevronRight,
  ChevronDown,
  BookOpen,
  Ellipsis,
  Check,
  RotateCcw,
  Clock,
  FolderPlus,
  Upload,
  Link,
  ArrowUp,
  ArrowDown,
  FileText,
  Menu,
  X,
  MoreHorizontal,
} from "lucide-react";
import { format, addDays } from "date-fns";
import {
  Row,
  labels,
  rows,
  load,
  byId,
  chain,
  course,
  alive,
  today,
  dateText,
  mins,
  message,
  status,
  flush,
  put,
  patch,
  commit,
  useStore,
  matches,
  toast,
} from "./store";
import { Modal, Form, SearchBox, Icon, week } from "./ui";
import { Stats, Focus, Calendar, overview, Progress, schedules } from "./Plan";

const Study = lazy(() => import("./Study"));
const nav = {
  home: ["Trang chủ", Home],
  library: ["Học phần", Library],
  notes: ["Ghi chú", NotebookPen],
  tasks: ["Kế hoạch", CalendarDays],
  week: ["Lịch tuần", CalendarDays],
  calendar: ["Lịch", CalendarDays],
  table: ["Thời khóa biểu", CalendarRange],
  stats: ["Thống kê", ChartColumn],
  trash: ["Thùng rác", Trash2],
};
const now = () => Date.now();
const overdue = (x) => !x.done && x.due && Date.parse(x.due) < now();
const sorted = (a, b) => (a.due || "z").localeCompare(b.due || "z");
const order = (a, b) =>
  (a.order ?? a.created ?? a.updated) - (b.order ?? b.created ?? b.updated) ||
  a.title.localeCompare(b.title);
function App() {
  useStore();
  const [page, setPage] = useState(location.hash.slice(1) || "home"),
    [tab, setTab] = useState("Tài liệu"),
    [modal, setModal] = useState<any>(null);
  const [side, setSide] = useState(innerWidth > 980),
    [fold, collapse] = useState({}),
    [q, query] = useState(""),
    [filter, setFilter] = useState("Tất cả"),
    [sort, setSort] = useState("manual");
  const [, refresh] = useState(0);
  const list = rows.filter(alive),
    x = list.find((y) => y.id === page),
    type = x?.type;
  const courses = list.filter((y) => y.type === "course").sort(order),
    terms = list.filter((y) => y.type === "semester").sort(order);
  const study = ["doc", "note"].includes(type);
  const plan = ["tasks", "calendar", "week", "table"].includes(page);
  const close = () => setModal(null),
    edit = (v) => setModal({ form: v }),
    remove = (v) => setModal({ remove: v }),
    menu = (v) => setModal({ menu: v });
  const open = (id: string) => {
    setPage(id);
    setTab("Tài liệu");

    query("");
    setFilter("Tất cả");
    close();
    if (innerWidth <= 980) setSide(false);
    document.querySelector("main")?.scrollTo(0, 0);
  };
  function go(v) {
    const obj = typeof v === "string" ? byId(v) : v,
      id = typeof v === "string" ? v : v.id;
    if (obj && ["task", "event", "schedule"].includes(obj.type))
      return edit(obj);
    if (obj && ["doc", "note"].includes(obj.type))
      patch(obj, {
        last: now(),
        ...(obj.type === "doc" && (!obj.state || obj.state === "Chưa học")
          ? { state: "Đang học" }
          : {}),
      });
    location.hash = id;
    open(id);
  }
  useEffect(() => {
    const hash = () => open(location.hash.slice(1) || "home");
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal("search");
      }
      if (e.key === "Escape") {
        close();
      }
    };
    window.addEventListener("hashchange", hash);
    window.addEventListener("keydown", key);
    const interval = setInterval(() => refresh(now()), 30000);
    return () => {
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("keydown", key);
      clearInterval(interval);
    };
  }, []);
  const children = x
    ? list.filter((r) => chain(r).includes(x) && r !== x)
    : list;
  const { tasks, docs, read, done, total, sessions } = overview(list);
  const dueToday = tasks.filter((v) => v.due?.startsWith(today()));
  const completed = dueToday.filter((v) => v.done).length;
  const pending = tasks.filter((t) => !t.done).sort(sorted);
  const time = total(sessions.filter((s) => s.day === today())),
    goal = byId("settings")?.daily || 3;
  const recent = list
    .filter((v) => ["doc", "note"].includes(v.type) && v.last)
    .sort((a, b) => b.last - a.last)
    .slice(0, 3);
  const newItem = (kind, extra = {}) =>
    edit({
      type: kind,
      parent:
        kind === "task" || kind === "event" || kind === "schedule"
          ? course(x)?.id
          : kind === "course"
            ? type === "semester"
              ? page
              : ""
            : kind === "semester"
              ? ""
              : type === "note"
                ? x.parent
                : type === "doc" && kind !== "note"
                  ? x.parent
                  : type === "semester"
                    ? ""
                    : x?.id,
      ...extra,
    });
  const title =
    x?.title ||
    nav[page]?.[0] ||
    (x ? "Chưa đặt tên" : "Không tìm thấy mục này");
  const navButton = (id) => {
    const [name, I] = nav[id];
    return (
      <button
        key={id}
        onClick={() => go(id)}
        className={page === id || (id === "tasks" && plan) ? "selected" : ""}
      >
        <I />
        {name}
      </button>
    );
  };
  const courseButton = (c) => (
    <button
      key={c.id}
      className={course(x)?.id === c.id ? "selected" : ""}
      onClick={() => go(c)}
      onContextMenu={(e) => {
        e.preventDefault();
        menu(c);
      }}
    >
      <i style={{ background: c.color }} />
      {c.title}
    </button>
  );
  function move(y, delta) {
    const items = list
      .filter((v) => v.type === y.type && (v.parent || "") === (y.parent || ""))
      .sort(order);
    const i = items.indexOf(y),
      j = i + delta;
    if (!items[j]) return toast("Đã ở đầu hoặc cuối danh sách");
    [items[i], items[j]] = [items[j], items[i]];
    commit(items.map((v, index) => ({ ...v, order: index })));
    setSort("manual");
    close();
  }
  function line(v) {
    const task = v.type === "task",
      related = byId(v.related);
    return (
      <div
        key={v.id}
        className="item"
        onContextMenu={(e) => {
          e.preventDefault();
          menu(v);
        }}
      >
        {task ? (
          <input
            aria-label={"Hoàn thành " + v.title}
            type="checkbox"
            checked={!!v.done}
            onChange={() => patch(v, { done: !v.done })}
          />
        ) : (
          <Icon x={v} />
        )}
        <button className="grow name" onClick={() => go(v)}>
          <span className={v.done ? "done" : ""}>
            {v.title || "Chưa đặt tên"}
          </span>
          <small>
            {[
              course(v)?.id === page ? null : course(v)?.title,
              task ? v.priority : v.state,
              v.kind,
              v.tags?.map((t) => "#" + t).join(" "),
              v.type === "note" && byId(v.parent)?.type === "doc"
                ? byId(v.parent).title
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </button>
        {related && alive(related) && (
          <button title={"Mở " + related.title} onClick={() => go(related)}>
            <Link />
          </button>
        )}
        {v.due && (
          <small className={overdue(v) ? "danger" : ""}>
            {dateText(v.due)}
          </small>
        )}
        <button title={"Tùy chọn " + v.title} onClick={() => menu(v)}>
          <Ellipsis />
        </button>
      </div>
    );
  }
  function cards(items) {
    return (
      <div className="courseList">
        {items.map((c) => (
          <div
            className="item"
            key={c.id}
            onContextMenu={(e) => {
              e.preventDefault();
              menu(c);
            }}
          >
            <i style={{ background: c.color }} />
            <button className="name grow" onClick={() => go(c)}>
              {c.title}
            </button>
            <small>{c.code}</small>
            <small>{byId(c.parent)?.title || "—"}</small>
            <button title={"Tùy chọn " + c.title} onClick={() => menu(c)}>
              <Ellipsis />
            </button>
          </div>
        ))}
      </div>
    );
  }
  const empty = (text = "Chưa có nội dung.") => <p className="muted">{text}</p>;
  const tasksView = (arr) => {
    const items = arr
      .filter(
        (y) =>
          y.type === "task" &&
          matches(y, q) &&
          (filter === "Đã xong"
            ? y.done
            : filter === "Tất cả" ||
              (!y.done &&
                (filter === "Hôm nay"
                  ? y.due?.startsWith(today())
                  : filter === "Quá hạn"
                    ? overdue(y)
                    : Date.parse(y.due) >= now()))),
      )
      .sort((a, b) => Number(!!a.done) - Number(!!b.done) || sorted(a, b));
    return (
      <>
        <div className="line wrap">
          {["Tất cả", "Hôm nay", "Sắp tới", "Quá hạn", "Đã xong"].map((v) => (
            <button
              key={v}
              className={filter === v ? "active" : ""}
              onClick={() => setFilter(v)}
            >
              {v}
            </button>
          ))}
          <div className="grow" />
          <button className="primary" onClick={() => newItem("task")}>
            <Plus />
            Thêm công việc
          </button>
        </div>
        {items.length ? items.map(line) : empty("Không có công việc phù hợp.")}
      </>
    );
  };
  const home = (
    <>
      <div className="line">
        <h1 className="grow">Hôm nay</h1>
        <button onClick={() => go("stats")}>
          Xem thống kê <ChevronRight />
        </button>
      </div>
      <p className="muted">
        {week[new Date().getDay()]} · {format(new Date(), "dd/MM/yyyy")}
      </p>
      {!list.some((y) => ["course", "note", "doc"].includes(y.type)) && (
        <div className="intro">
          <BookOpen />
          <h2>Chưa có học phần nào</h2>
          <p>
            Tạo học phần đầu tiên để quản lý tài liệu PDF, ghi chú song song và
            lịch học tập trong một nơi.
          </p>
          <div className="line wrap">
            <button className="primary" onClick={() => newItem("course")}>
              <Plus />
              Thêm học phần đầu tiên
            </button>
            <button onClick={() => newItem("doc")}>
              <Upload />
              Mở tài liệu
            </button>
            <button onClick={() => newItem("task")}>
              <CheckSquare />
              Thêm công việc
            </button>
          </div>
        </div>
      )}

      {!!recent.length && (
        <>
          <h2>Tiếp tục học</h2>
          <div className="cards">
            {recent.map((v) => (
              <button className="recent" key={v.id} onClick={() => go(v)}>
                <Icon x={v} />
                <div>
                  {v.title || "Chưa đặt tên"}
                  <small>
                    {course(v)?.title}{" "}
                    {v.mime === "application/pdf"
                      ? " · Trang " + (v.page || 1)
                      : ""}
                  </small>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="dash">
        <div>
          <div className="line">
            <h2 className="grow">Việc sắp tới</h2>
            <button title="Thêm việc" onClick={() => newItem("task")}>
              <Plus />
            </button>
          </div>
          {pending.length
            ? pending.slice(0, 5).map(line)
            : empty("Không có việc đang chờ.")}
        </div>
        <div>
          <div className="line">
            <h2 className="grow">Lịch hôm nay</h2>
            <button onClick={() => go("calendar")}>
              <CalendarDays />
            </button>
          </div>
          {schedules(list, new Date()).map((y) => (
            <button key={y.id} className="result" onClick={() => go(y.parent)}>
              <i style={{ background: course(y).color }} />
              {course(y).title}
              <small>
                {y.start}–{y.end} {y.room}
              </small>
            </button>
          ))}
          {list
            .filter((y) => y.type === "event" && y.due.startsWith(today()))
            .sort(sorted)
            .map(line)}
          {!schedules(list, new Date()).length &&
            !list.some(
              (y) => y.type === "event" && y.due.startsWith(today()),
            ) &&
            empty("Chưa có buổi học hoặc sự kiện.")}
        </div>
      </div>
      <h2>Tiến độ hôm nay</h2>
      <div className="summary">
        <button onClick={() => go("stats")}>
          <small>Thời gian học</small>
          <strong>
            {mins(time)} / {goal}h
          </strong>
          <Progress a={time} b={goal * 3600} />
        </button>
        <button onClick={() => go("tasks")}>
          <small>Việc đến hạn hôm nay</small>
          <strong>
            {tasks.filter((v) => v.due?.startsWith(today()) && v.done).length} /{" "}
            {tasks.filter((v) => v.due?.startsWith(today())).length}
          </strong>
          <Progress
            a={tasks.filter((v) => v.due?.startsWith(today()) && v.done).length}
            b={tasks.filter((v) => v.due?.startsWith(today())).length}
          />
        </button>
      </div>
    </>
  );
  function library() {
    const semester = type === "semester";
    const root = page === "library";
    const notes = page === "notes" || tab === "Ghi chú";
    const items = children
      .filter(
        (y) =>
          matches(y, q) &&
          (notes
            ? y.type === "note"
            : (y.parent || "") === (x?.id || "") &&
              (type === "course"
                ? ["folder", "doc"]
                : ["folder", "doc", "note"]
              ).includes(y.type)),
      )
      .sort((a, b) =>
        sort === "name"
          ? a.title.localeCompare(b.title, "vi")
          : sort === "recent"
            ? b.updated - a.updated
            : order(a, b),
      );
    return (
      <>
        {(root || semester) && (
          <>
            {root && (
              <p className="muted">Quản lý các học phần bạn đang học.</p>
            )}
            <div className="line courseHead">
              <span className="grow">Học phần</span>
              <span>Học kỳ</span>
            </div>
            {!(root ? courses : courses.filter((c) => c.parent === x.id))
              .length && (
              <div className="intro">
                <BookOpen />
                <h2>
                  {root
                    ? "Chưa có học phần nào"
                    : "Học kỳ này chưa có học phần"}
                </h2>
                <p>
                  {root
                    ? "Thêm học phần để sắp xếp tài liệu, ghi chú và thời khóa biểu theo từng môn."
                    : "Tạo học phần mới hoặc chuyển học phần hiện có vào học kỳ này."}
                </p>
                <button className="primary" onClick={() => newItem("course")}>
                  <Plus />
                  Thêm học phần
                </button>
              </div>
            )}

            {!courses.length && empty("Thêm học phần để bắt đầu.")}
            {root && (
              <details className="independent">
                <summary>Tài liệu và ghi chú độc lập</summary>
                <Files
                  {...{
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
                  }}
                />
                <button onClick={() => newItem("note")}>
                  <Plus />
                  Ghi chú độc lập
                </button>
              </details>
            )}
          </>
        )}
        {type === "course" && (
          <div className="line tabs">
            {["Tài liệu", "Ghi chú", "Công việc", "Tiến độ"].map((t) => (
              <button
                key={t}
                className={tab === t ? "tab" : ""}
                onClick={() => {
                  setTab(t);
                  query("");
                }}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {!root &&
          !semester &&
          (tab === "Công việc" ? (
            tasksView(children)
          ) : tab === "Tiến độ" ? (
            <Stats list={[x, ...children]} go={go} edit={edit} />
          ) : (
            <Files
              key={tab}
              {...{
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
              }}
            />
          ))}
      </>
    );
  }
  const trash = rows.filter((y) => y.deleted);
  const m = byId(modal?.menu?.id),
    del = modal?.remove;
  const settings = () => edit(byId("settings") || { type: "settings" });
  return (
    <div className="app">
      {side && !study && (
        <>
          <div className="shade" onClick={() => setSide(false)} />
          <aside className="stack">
            <div className="brand line">
              <BookOpen />
              MiniNotion
              <button className="mobile" onClick={() => setSide(false)}>
                <X />
              </button>
            </div>
            <button onClick={() => setModal("search")}>
              <Search />
              Tìm kiếm<small>Ctrl K</small>
            </button>
            {["home", "library", "tasks"].map(navButton)}
            <div className="grow scroll">
              {list.some((y) => y.star) && <h4>Yêu thích</h4>}
              {list
                .filter((y) => y.star)
                .map((y) => (
                  <button key={y.id} onClick={() => go(y)}>
                    <Star />
                    {y.title}
                  </button>
                ))}
              <hr />
              {terms.map((t) => (
                <div key={t.id}>
                  <div className="line">
                    <button
                      title="Thu gọn"
                      onClick={() => collapse({ ...fold, [t.id]: !fold[t.id] })}
                    >
                      {fold[t.id] ? <ChevronRight /> : <ChevronDown />}
                    </button>
                    <button className="grow" onClick={() => go(t)}>
                      {t.title}
                    </button>
                  </div>
                  {!fold[t.id] && (
                    <div className="nested">
                      {courses
                        .filter((c) => c.parent === t.id)
                        .map(courseButton)}
                    </div>
                  )}
                </div>
              ))}
              {courses.filter((c) => !c.parent).map(courseButton)}
              <button
                className="quickCourse"
                onClick={() =>
                  edit({
                    type: "course",
                    parent:
                      type === "semester" ? page : course(x)?.parent || "",
                  })
                }
              >
                <Plus />
                Thêm học phần
              </button>
            </div>
            {navButton("trash")}
            <button onClick={settings}>
              <Settings />
              Cài đặt
            </button>
          </aside>
        </>
      )}
      <div className="stack grow">
        <header className="line">
          {study ? (
            <button title="Quay lại" onClick={() => go(x.parent || "library")}>
              <ArrowLeft />
            </button>
          ) : (
            <button title="Thanh bên" onClick={() => setSide(!side)}>
              <PanelLeft />
            </button>
          )}
          <div className="crumb grow">
            {x &&
              chain(x)
                .slice(0, -1)
                .filter((y) => !study || y.type === "course")
                .map((y) => (
                  <button key={y.id} onClick={() => go(y)}>
                    {y.title} /
                  </button>
                ))}
            <span>{title}</span>
          </div>
          {(!study || x.mode === "doc") && (status || x?.mode === "doc") && (
            <button
              title="Trạng thái lưu"
              className={
                "save " + (status && status !== "Đang lưu…" ? "danger" : "")
              }
              onClick={flush}
            >
              {!status && <Check />}
              {status || "Đã lưu"}
            </button>
          )}
          <Focus current={x} />
          {type === "doc" && <Layout x={x} go={go} />}
          <Theme />
          {study && (
            <button title="Tùy chọn" onClick={() => menu(x)}>
              <MoreHorizontal />
            </button>
          )}
        </header>
        <main key={page} className={"grow " + (study ? "studying" : "")}>
          {study ? (
            <Suspense fallback="Đang mở…">
              <Study {...{ x, edit, go }} />
            </Suspense>
          ) : (
            <div className="content">
              {page !== "home" && (
                <div className="line heading">
                  {type === "course" ? (
                    <i className="swatch" style={{ background: x.color }} />
                  ) : (
                    x && <Icon x={x} />
                  )}
                  <h1 className="grow">{plan ? "Kế hoạch" : title}</h1>
                  {(page === "library" || type === "semester") && (
                    <button
                      className="primary"
                      onClick={() => newItem("course")}
                    >
                      <Plus />
                      Thêm học phần
                    </button>
                  )}
                  {x && (
                    <button onClick={() => menu(x)}>
                      <Ellipsis />
                    </button>
                  )}
                </div>
              )}
              {plan && (
                <div className="line tabs">
                  {[
                    ["tasks", "Danh sách"],
                    ["calendar", "Lịch tháng"],
                    ["week", "Lịch tuần"],
                    ["table", "Thời khóa biểu"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      className={page === id ? "tab" : ""}
                      onClick={() => go(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {page === "home" ? (
                home
              ) : page === "tasks" ? (
                tasksView(list)
              ) : page === "calendar" || page === "week" || page === "table" ? (
                <Calendar
                  key={page}
                  table={page === "table"}
                  monthly={page === "calendar"}
                  list={list}
                  edit={edit}
                />
              ) : page === "stats" ? (
                <Stats list={list} go={go} edit={edit} />
              ) : page === "trash" ? (
                trash.length ? (
                  trash.map((y) => (
                    <div key={y.id} className="item">
                      <Icon x={y} />
                      <span className="grow">{y.title}</span>
                      <button
                        onClick={() => {
                          commit(
                            chain(y)
                              .filter((z) => z.deleted)
                              .map((z) => ({ ...z, deleted: false })),
                          );
                          toast("Đã khôi phục");
                        }}
                      >
                        <RotateCcw />
                        Khôi phục
                      </button>
                    </div>
                  ))
                ) : (
                  empty("Thùng rác trống.")
                )
              ) : (
                library()
              )}
            </div>
          )}
        </main>
      </div>
      {modal === "search" && <SearchBox close={close} go={go} />}
      {modal?.form && (
        <Form
          key={modal.form.id || modal.form.type}
          init={modal.form}
          {...{ go, close }}
          remove={remove}
        />
      )}
      {m && (
        <Modal title={m.title || labels[m.type]} close={close}>
          {m.type === "doc" && <DocOptions x={m} />}
          <button className="result" onClick={() => edit(m)}>
            <Settings />
            Chỉnh sửa và di chuyển
          </button>
          <button
            className="result"
            onClick={() => {
              patch(m, { star: !m.star });
              close();
            }}
          >
            <Star />
            {m.star ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
          </button>
          <button className="result" onClick={() => move(m, -1)}>
            <ArrowUp />
            Đưa lên
          </button>
          <button className="result" onClick={() => move(m, 1)}>
            <ArrowDown />
            Đưa xuống
          </button>
          <button className="result danger" onClick={() => remove(m)}>
            <Trash2 />
            Chuyển vào thùng rác
          </button>
        </Modal>
      )}
      {del && (
        <Modal title="Chuyển vào thùng rác?" close={close}>
          <p>
            {del.title} và các mục bên trong sẽ được ẩn. Bạn có thể khôi phục
            sau.
          </p>
          <div className="line end">
            <button onClick={close}>Hủy</button>
            <button
              className="primary"
              onClick={() => {
                patch(del, { deleted: true });
                if (chain(x).includes(del)) go("library");
                close();
              }}
            >
              Xác nhận
            </button>
          </div>
        </Modal>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root"));
load()
  .then(() => root.render(<App />))
  .catch(() =>
    root.render(
      <p>Không mở được kho dữ liệu. Kiểm tra máy chủ rồi tải lại trang.</p>,
    ),
  );
