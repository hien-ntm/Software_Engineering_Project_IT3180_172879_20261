import { useEffect, useState, useRef } from "react";
import {
  Timer,
  Play,
  Pause,
  Square,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Plus,
  Settings2,
} from "lucide-react";
import {
  addDays,
  addMonths,
  startOfWeek,
  startOfMonth,
  format,
  isSameMonth,
} from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  ReferenceLine,
} from "recharts";
import {
  rows,
  Row,
  today,
  byId,
  alive,
  course,
  toast,
  put,
  mins,
  pct,
} from "./store";
import { week } from "./ui";

const monday = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });
const fresh = {
  mode: "Pomodoro",
  seconds: 1500,
  elapsed: 0,
  since: 0,
  parent: "",
  related: "",
  rest: false,
};
const pad = (n) => String(n).padStart(2, "0");
const clock = (n) =>
  (n >= 3600 ? pad(Math.floor(n / 3600)) + ":" : "") +
  pad(Math.floor(n / 60) % 60) +
  ":" +
  pad(n % 60);
export function Focus({ current }) {
  const [open, show] = useState(false),
    [t, set] = useState(() => {
      try {
        const saved = JSON.parse(localStorage.getItem("timer3") || "null");
        return saved && typeof saved === "object"
          ? { ...fresh, ...saved }
          : fresh;
      } catch {
        return fresh;
      }
    });
  const [now, tick] = useState(Date.now);
  const audio = useRef<AudioContext>(null),
    ref = useRef<HTMLDivElement>(null);
  const used = t.elapsed + (t.since ? Math.max(0, now - t.since) : 0),
    up = t.mode === "Bấm giờ",
    active = t.since || t.elapsed;
  const remaining = up
    ? Math.floor(used / 1000)
    : Math.max(0, Math.ceil(t.seconds - used / 1000));
  function update(v) {
    const next = { ...t, ...v };
    tick(Date.now());
    localStorage.setItem("timer3", JSON.stringify(next));
    set(next);
  }
  function finish(auto = false) {
    const seconds = auto ? t.seconds : Math.floor(used / 1000);
    if (seconds && !t.rest)
      put({
        type: "session",
        title: t.mode,
        parent: t.parent,
        related: t.related,
        seconds,
        day: today(),
      });
    const rest = auto && t.mode === "Pomodoro" && !t.rest;
    update({
      since: 0,
      elapsed: 0,
      rest,
      seconds: t.mode === "Pomodoro" ? (rest ? 300 : 1500) : t.seconds,
    });
    toast(
      t.rest
        ? "Đã hết giờ nghỉ"
        : rest
          ? "Hoàn thành phiên học · nghỉ 5 phút"
          : "Đã kết thúc phiên học",
    );
    if (auto) {
      show(true);
      if (audio.current) {
        const ctx = audio.current,
          osc = ctx.createOscillator(),
          gain = ctx.createGain();
        gain.gain.value = 0.07;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.45);
      }
    }
  }
  function reset() {
    update({
      since: 0,
      elapsed: 0,
      rest: false,
      seconds: t.mode === "Pomodoro" ? 1500 : t.seconds,
    });
    toast("Đã đặt lại đồng hồ");
  }
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 300);
    const click = (e) => {
      if (!ref.current?.contains(e.target)) show(false);
    };
    document.addEventListener("mousedown", click);
    return () => {
      clearInterval(id);
      document.removeEventListener("mousedown", click);
    };
  }, []);
  useEffect(() => {
    if (!up && t.since && !remaining) finish(true);
  }, [remaining, t.since, t.mode]);
  return (
    <div className="relative" ref={ref}>
      <div className="line timer">
        <button
          title="Đồng hồ học"
          onClick={() => {
            if (!active && course(current))
              update({ parent: course(current).id });
            show(!open);
          }}
        >
          <Timer />
          {t.rest ? "Nghỉ " : ""}
          {clock(remaining)}
        </button>
        <button
          title={t.since ? "Tạm dừng" : "Bắt đầu"}
          onClick={() => {
            if (!t.since) {
              audio.current ??= new AudioContext();
              audio.current.resume();
            }
            update(
              t.since
                ? { elapsed: t.elapsed + Date.now() - t.since, since: 0 }
                : {
                    since: Date.now(),
                    parent:
                      !active && !open
                        ? course(current)?.id || t.parent
                        : t.parent,
                  },
            );
          }}
        >
          {t.since ? <Pause /> : <Play />}
        </button>
      </div>
      {open && (
        <div className="popup timerBox">
          <div className="line">
            {["Pomodoro", "Đếm ngược", "Bấm giờ"].map((mode) => (
              <button
                disabled={!!active}
                className={mode === t.mode ? "active" : ""}
                key={mode}
                onClick={() => update({ mode, rest: false, seconds: 1500 })}
              >
                {mode}
              </button>
            ))}
          </div>
          <h1>{clock(remaining)}</h1>
          {!active && t.mode === "Đếm ngược" && (
            <label>
              Thời lượng (giây)
              <input
                type="number"
                min={1}
                max={86400}
                value={t.seconds || ""}
                onChange={(e) =>
                  update({
                    seconds: Math.max(
                      0,
                      Math.min(86400, Math.floor(+e.target.value)),
                    ),
                  })
                }
              />
            </label>
          )}
          <label>
            Học phần
            <select
              disabled={!!active}
              value={t.parent}
              onChange={(e) => update({ parent: e.target.value, related: "" })}
            >
              <option value="">Tự học</option>
              {rows
                .filter((x) => x.type === "course" && alive(x))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Công việc
            <select
              disabled={!!active}
              value={t.related}
              onChange={(e) => update({ related: e.target.value })}
            >
              <option value="">Không chọn</option>
              {rows
                .filter(
                  (x) =>
                    x.type === "task" &&
                    !x.done &&
                    alive(x) &&
                    (!t.parent || x.parent === t.parent),
                )
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
          </label>
          <div className="line wrap">
            <button
              className="primary"
              disabled={!up && !t.seconds}
              onClick={() =>
                ref.current
                  .querySelector<HTMLButtonElement>(".timer button:last-child")
                  .click()
              }
            >
              {t.since
                ? "Tạm dừng"
                : t.rest
                  ? "Bắt đầu nghỉ"
                  : active
                    ? "Tiếp tục"
                    : "Bắt đầu"}
            </button>
            {!!active && (
              <button type="button" onClick={() => finish()}>
                <Square />
                Kết thúc
              </button>
            )}
            <button
              type="button"
              disabled={!active && !t.rest}
              onClick={reset}
            >
              <RotateCcw />
              Đặt lại
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export function schedules(list: Row[], d: Date) {
  return list
    .filter(
      (x) =>
        x.type === "schedule" &&
        +x.day === d.getDay() &&
        x.from <= today(d) &&
        x.to >= today(d),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
}
export function Calendar({ list, edit, table, monthly }) {
  const [date, set] = useState(new Date()),
    [show, setShow] = useState(false);
  const first = monday(monthly ? startOfMonth(date) : date);
  const shift = (n) => set(monthly ? addMonths(date, n) : addDays(date, n * 7));
  return (
    <>
      <div className="line wrap">
        <button title="Trước" onClick={() => shift(-1)}>
          <ChevronLeft />
        </button>
        <strong>
          {monthly
            ? "Tháng " + format(date, "MM/yyyy")
            : format(first, "dd/MM") +
              " – " +
              format(addDays(first, 6), "dd/MM/yyyy")}
        </strong>
        <button title="Sau" onClick={() => shift(1)}>
          <ChevronRight />
        </button>
        <button className="outline" onClick={() => set(new Date())}>
          Hôm nay
        </button>
        <div className="grow" />
        {!table && (
          <>
            <button
              onClick={() => setShow(!show)}
              className={show ? "active" : ""}
            >
              Lịch học
            </button>

            <button onClick={() => edit({ type: "task" })}>
              <Plus />
              Công việc
            </button>
          </>
        )}
        <button
          className="primary"
          onClick={() => edit({ type: table ? "schedule" : "event" })}
        >
          <Plus />
          {table ? "Lịch học" : "Sự kiện"}
        </button>
      </div>
      <div className="calendarScroll">
        <div className={"calendar " + (monthly ? "" : "weekly")}>
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <strong key={i}>{week[i]}</strong>
          ))}
          {Array.from({ length: monthly ? 42 : 7 }, (_, i) => {
            const d = addDays(first, i),
              day = today(d);
            const items = [
              ...(table || show ? schedules(list, d) : []),
              ...(table
                ? []
                : list.filter(
                    (x) =>
                      x.due?.startsWith(day) &&
                      ["task", "event"].includes(x.type),
                  )),
            ].sort((a, b) =>
              (a.start || a.due.slice(11)).localeCompare(
                b.start || b.due.slice(11),
              ),
            );
            return (
              <div
                key={i}
                className={
                  (monthly && !isSameMonth(d, date) ? "outside " : "") +
                  (day === today() ? "currentDay" : "")
                }
                onClick={() =>
                  edit(
                    table
                      ? {
                          type: "schedule",
                          day: String(d.getDay()),
                          from: day,
                          to: today(addDays(d, 112)),
                        }
                      : { type: "event", due: day + "T09:00" },
                  )
                }
              >
                <span>{format(d, monthly ? "d" : "dd/MM")}</span>
                {items.map((x) => (
                  <button
                    key={x.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      edit(x);
                    }}
                    className={x.done ? "done" : ""}
                    style={{
                      background: (course(x)?.color || "#a5bdd5") + "44",
                      borderLeft:
                        "3px solid " + (course(x)?.color || "#91a9c3"),
                    }}
                  >
                    <b>{x.start ? x.start + "–" + x.end : x.due.slice(11)}</b>{" "}
                    {x.start
                      ? course(x)?.title
                      : x.kind === "Lịch thi"
                        ? "Thi · " + x.title
                        : x.title}
                    {x.start && (
                      <small>
                        {x.room} {x.teacher}
                      </small>
                    )}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {table && (
        <>
          <h2>Tất cả lịch học</h2>
          {list
            .filter((x) => x.type === "schedule")
            .map((x) => (
              <button key={x.id} className="item" onClick={() => edit(x)}>
                {course(x)?.title} · {week[x.day]} · {x.start}–{x.end} ·{" "}
                {x.room}
                <small>
                  {x.from} → {x.to}
                </small>
              </button>
            ))}
        </>
      )}
    </>
  );
}
export function Progress({ a, b }) {
  return (
    <div className="progress">
      <div style={{ width: pct(a, b) + "%" }} />
    </div>
  );
}
export function overview(list: Row[]) {
  const docs = list.filter((x) => x.type === "doc" && x.state !== "Tham khảo"),
    tasks = list.filter((x) => x.type === "task"),
    sessions = list.filter((x) => x.type === "session");
  const total = (s: Row[]) => s.reduce((sum, x) => sum + x.seconds, 0);
  return {
    docs,
    read: docs.filter((x) => x.state === "Đã học").length,
    tasks,
    done: tasks.filter((x) => x.done).length,
    sessions,
    total,
  };
}
export function Stats({ list, go, edit, short = false }) {
  const { sessions, total } = overview(list),
    settings = byId("settings");
  const start = monday(new Date()),
    data = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return {
        name: week[d.getDay()],
        phút: +(total(sessions.filter((x) => x.day === today(d))) / 60).toFixed(
          2,
        ),
      };
    });
  const seconds = total(sessions.filter((x) => x.day >= today(start)));
  const dailyMinutes = Math.round((settings?.daily || 3) * 60);
  return (
    <>
      {!short && (
        <>
          <div className="line">
            <h2 className="grow">
              Tuần này · {mins(seconds)} / {settings?.weekly || 15}h
            </h2>
            <button onClick={() => edit(settings || { type: "settings" })}>
              <Settings2 />
              Mục tiêu
            </button>
          </div>
          <Progress a={seconds} b={(settings?.weekly || 15) * 3600} />
          <div style={{ height: 240, marginTop: 20 }}>
            <ResponsiveContainer>
              <BarChart
                data={data}
                margin={{ top: 20, right: 12, left: 0, bottom: 0 }}
              >
                <XAxis dataKey="name" />
                <YAxis
                  width={45}
                  domain={[
                    0,
                    (dataMax: number) =>
                      Math.ceil(Math.max(dataMax, dailyMinutes) * 1.15),
                  ]}
                />
                <Tooltip />
                <ReferenceLine
                  y={dailyMinutes}
                  stroke="#d97757"
                  strokeDasharray="5 5"
                  label={{
                    value: `Mục tiêu: ${dailyMinutes}p/ngày`,
                    position: "insideTopRight",
                    fill: "#d97757",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="phút" fill="#8baea8" maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      <h2>Tiến độ học phần</h2>
      <div className="metrics">
        <small>Học phần</small>
        <small>Tài liệu đã học</small>
        <small>Việc đã xong</small>
        <small>Thời gian</small>
      </div>
      {list
        .filter((x) => x.type === "course")
        .map((c) => {
          const o = overview(list.filter((x) => course(x)?.id === c.id));
          return (
            <button className="metrics" key={c.id} onClick={() => go(c)}>
              <strong>{c.title}</strong>
              <div>
                {o.read}/{o.docs.length}{" "}
                <Progress a={o.read} b={o.docs.length} />
              </div>
              <div>
                {o.done}/{o.tasks.length}
                <Progress a={o.done} b={o.tasks.length} />
              </div>
              {mins(o.total(o.sessions))}
            </button>
          );
        })}
      {!short && (
        <>
          <h2>Lịch sử phiên học</h2>
          {sessions
            .sort((a, b) => b.updated - a.updated)
            .map((x) => (
              <div className="item" key={x.id}>
                <div className="grow">
                  {course(x)?.title || "Tự học"} · {x.title}
                  <small>{new Date(x.updated).toLocaleString("vi-VN")}</small>
                </div>
                {clock(x.seconds)}
              </div>
            ))}
        </>
      )}
    </>
  );
}
