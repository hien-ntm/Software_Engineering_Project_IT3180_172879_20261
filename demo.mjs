import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { addDays, format } from "date-fns";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
export async function demo(db, dir) {
  if (db.prepare("SELECT 1 FROM records LIMIT 1").get()) return;
  const pdf = await PDFDocument.create(),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.12, 0.21, 0.23),
    green = rgb(0.18, 0.43, 0.36);
  const slides = [
    [
      "Entity",
      "A real object with its own identity.",
      "STUDENT",
      "id   /   full_name   /   email",
      "One student has one unique identifier.",
    ],
    [
      "Relationship",
      "A connection between two entities.",
      "ENROLLMENT",
      "student_id   /   course_id   /   term",
      "A student can take multiple courses.",
    ],
    [
      "Primary key",
      "A unique identifier for a record.",
      "COURSE",
      "course_id   /   title   /   credits",
      "A primary key cannot be null.",
    ],
  ];
  slides.forEach(([title, sub, box, fields, example], i) => {
    const page = pdf.addPage([540, 430]);
    function text(str, x, y, size, color = ink) {
      page.drawText(str, { x, y, size, color, font: bold });
    }
    text("DATABASE SYSTEMS     /     WEEK 02", 36, 380, 11, green);
    text(title, 36, 312, 32);
    text(sub, 36, 282, 16);
    page.drawRectangle({
      x: 36,
      y: 143,
      width: 468,
      height: 94,
      color: rgb(0.91, 0.95, 0.94),
    });
    text(box, 55, 201, 16, green);
    text(fields, 55, 169, 14);
    text(example, 36, 93, 15);
    text("MiniNotion     /     Study demo", 36, 27, 10, green);
    text(i + 1 + " / 3", 469, 27, 10, green);
  });
  const asset = "documents/" + randomUUID();
  writeFileSync(join(dir, asset), await pdf.save());
  const day = (i = 0) => format(addDays(new Date(), i), "yyyy-MM-dd");
  const data = [];
  function add(id, type, title, parent = "", other = {}) {
    const t = Date.now() + data.length;
    data.push({ id, type, title, parent, created: t, updated: t, ...other });
  }
  add("term", "semester", "Học kỳ thực hành");
  add("db", "course", "Cơ sở dữ liệu", "term", {
    color: "#a2c7af",
    code: "CSDL",
  });
  add("se", "course", "Nhập môn CNPM", "term", {
    color: "#c8b1e3",
    code: "NMCNPM",
  });
  add("slides", "folder", "Bài giảng", "db");
  add("pdf", "doc", "Mô hình thực thể – liên kết", "slides", {
    url: "/files/" + asset,
    filename: "ER.pdf",
    mime: "application/pdf",
    state: "Đang học",
    page: 2,
    last: Date.now(),
    star: true,
  });
  add("memo", "note", "Mối quan hệ nhiều – nhiều", "pdf", {
    pins: [2],
    tags: ["ôn thi", "ER"],
    body: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Sinh viên và học phần" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Một sinh viên có thể đăng ký nhiều học phần. Mỗi học phần cũng có nhiều sinh viên tham gia.",
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", marks: [{ type: "bold" }], text: "Câu hỏi ôn tập" },
          ],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Vì sao cần bảng đăng ký riêng? Hãy thử xác định khóa chính khi sinh viên học lại một môn.",
            },
          ],
        },
      ],
    },
  });
  add("plan", "note", "Kịch bản bảo vệ", "se", {
    last: Date.now() - 10000,
    body: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Mở tài liệu, ghim trang, tạo công việc và chạy đồng hồ.",
            },
          ],
        },
      ],
    },
  });
  add("task1", "task", "Hoàn thiện sơ đồ ER", "db", {
    priority: "Cao",
    due: day() + "T23:59",
    related: "pdf",
  });
  add("task2", "task", "Chạy thử bản demo", "se", {
    priority: "Cao",
    due: day(1) + "T16:00",
    related: "plan",
  });
  add("task3", "task", "Chuẩn bị slide", "se", {
    done: true,
    due: day() + "T08:00",
  });
  add("exam", "event", "Bảo vệ đồ án", "se", {
    kind: "Lịch thi",
    due: day(2) + "T09:00",
  });
  add("class", "schedule", "Cơ sở dữ liệu", "db", {
    day: String(new Date().getDay()),
    start: "13:00",
    end: "15:15",
    from: day(),
    to: day(84),
    room: "D3 · 201",
  });
  add("session1", "session", "Pomodoro", "db", { day: day(), seconds: 1500 });
  add("session2", "session", "Bấm giờ", "se", { day: day(), seconds: 2400 });
  add("checklist", "note", "Danh sách kiểm tra trước bảo vệ", "se", {
    tags: ["bảo vệ", "demo"],
    last: Date.now() - 20000,
    body: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Kiểm tra nhanh" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "1. Mở tài liệu ER.pdf và thử ghim trang sang ghi chú.",
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "2. Tìm kiếm không dấu bằng Ctrl+K (ví dụ: co so du lieu).",
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "3. Xem thời khóa biểu, công việc đến hạn và biểu đồ thống kê.",
            },
          ],
        },
      ],
    },
  });
  add("class2", "schedule", "Nhập môn CNPM", "se", {
    day: String((new Date().getDay() + 2) % 7),
    start: "09:20",
    end: "11:45",
    from: day(),
    to: day(84),
    room: "D9 · 301",
  });
  add("session3", "session", "Pomodoro", "db", {
    day: day(-1),
    seconds: 3000,
  });
  add("session4", "session", "Ôn tập", "se", {
    day: day(-2),
    seconds: 1800,
  });
  db.transaction(() => {
    db.prepare("INSERT INTO assets VALUES(?,?,?)").run(
      asset,
      "application/pdf",
      "ER.pdf",
    );
    const insert = db.prepare("INSERT INTO records VALUES(?,?)");
    data.forEach((x) => insert.run(x.id, JSON.stringify(x)));
  })();
}
