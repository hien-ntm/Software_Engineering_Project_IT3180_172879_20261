import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { format } from "date-fns";
if (!existsSync("dist/index.html")) throw Error("Build first");
const dir = mkdtempSync(join(tmpdir(), "mini-qa-"));
const port = String(21000 + Math.floor(Math.random() * 10000)),
  url = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, PORT: port, STUDY_DATA: dir },
  stdio: ["ignore", "pipe", "inherit"],
});
let b, p;
const errors = [];
try {
  await new Promise((ok, no) => {
    child.stdout.once("data", ok);
    child.once("exit", () => no(Error("server failed")));
  });
  b = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
    headless: true,
  });
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("ERR_INTERNET_DISCONNECTED"))
      console.log(m.text().slice(0, 300));
  });
  p.setDefaultTimeout(8000);
  const l = (s) => p.locator(s),
    btn = (name, root = p) => root.getByRole("button", { name, exact: true }),
    click = async (name, root) => btn(name, root).click(),
    title = (name) => p.getByTitle(name, { exact: true }).click(),
    dialog = l("[role=dialog]"),
    submit = async () => {
      await dialog.locator("button.primary").click();
      await dialog.waitFor({ state: "hidden" });
    },
    named = async (t) => {
      await dialog.locator("input[type=text]").first().fill(t);
      await submit();
    },
    key = (k) => p.keyboard.press(k),
    saved = async () => {
      await wait(550);
      await p.waitForFunction(
        () =>
          ![...document.querySelectorAll(".save")].some(
            (x) => x.innerText && x.innerText !== "Đã lưu",
          ),
      );
    },
    state = async () =>
      (await (await p.request.get(url + "/api/state")).json()).rows,
    wait = (n) => p.waitForTimeout(n);
  await p.goto(url);
  await click("Thêm học phần", l("aside"));
  await dialog.locator("select").selectOption("new-semester");
  await dialog.locator("input[type=text]").nth(1).fill("Học kỳ thử");
  await named("Lập trình");
  await l(".files").evaluate((el) => {
    const data = new DataTransfer();
    data.items.add(new File(["test"], "scratch.txt", { type: "text/plain" }));
    el.dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await p.getByText("scratch.txt", { exact: true }).waitFor();
  await p.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "https://example.com/lectures.pdf");
    document.body.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await p.getByText("lectures.pdf", { exact: true }).waitFor();
  await click("Thư mục");
  await named("Bài giảng");

  const pdf = await PDFDocument.create();
  for (let i = 1; i <= 25; i++)
    pdf.addPage([500, 640]).drawText("Page " + i, { x: 40, y: 570, size: 30 });
  await l(".files input[type=file]").setInputFiles({
    name: "Bai.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await l(".files .name").first().click();
  const canvas = l(".paper canvas").first();
  await canvas.waitFor();
  await l(".textLayer").getByText("Page 1", { exact: true }).waitFor();
  assert.equal(await l("aside").count(), 0);
  assert.equal(await l(".pdfPage").count(), 25);
  assert((await l("canvas").count()) < 10);
  assert.equal((await state()).filter((n) => n.type === "note").length, 0);
  const paper = l(".paper");
  await paper.hover();
  await p.mouse.wheel(0, 1150);
  await wait(400);
  assert.equal(await l('[aria-label="Trang PDF"]').inputValue(), "2");
  const scroll = await paper.evaluate((el) => el.scrollTop);
  const pageNumber = p.getByLabel("Trang PDF", { exact: true });
  await pageNumber.focus();
  await pageNumber.blur();
  assert.equal(await paper.evaluate((el) => el.scrollTop), scroll);
  await pageNumber.fill("12");
  await pageNumber.press("Escape");
  assert.equal(await pageNumber.inputValue(), "2");
  assert.equal(await paper.evaluate((el) => el.scrollTop), scroll);
  await saved();
  await p.reload();
  await canvas.waitFor();
  assert(Math.abs((await paper.evaluate((el) => el.scrollTop)) - scroll) < 4);
  // A zoomed-out page can be shorter than the reading pane.
  const goToPage = async (n) => {
    await pageNumber.fill(String(n));
    await pageNumber.press("Enter");
  };
  for (let i = 0; i < 5; i++) await title("Thu nhỏ");
  await goToPage(26);
  assert.equal(await pageNumber.inputValue(), "2");
  await goToPage(25);
  await l('[data-page="25"] canvas').waitFor();
  assert.equal(await p.getByTitle("Vừa chiều rộng").innerText(), "50%");
  assert.equal(await pageNumber.inputValue(), "25");
  assert(await p.getByTitle("Trang sau", { exact: true }).isDisabled());
  await saved();
  await p.reload();
  await l('[data-page="25"] canvas').waitFor();
  assert.equal(await pageNumber.inputValue(), "25");
  await title("Trang trước");
  assert.equal(await pageNumber.inputValue(), "24");
  await title("Vừa chiều rộng");
  await goToPage(2);
  console.log("PASS last PDF page at 50% zoom, reload and back navigation");

  await title("Phóng to");
  await wait(250);
  console.log("PASS hierarchy, upload and PDF rendering");

  const ed = l(".tiptap"),
    nt = l(".noteTitle");
  await ed.click();
  await p.keyboard.type("Hello ASCII 123!");
  await key("Enter");
  await p.keyboard.insertText("Tiếng Việt: Trường đại học Bách khoa");
  await key("Enter");
  await p.keyboard.insertText("Dòng thứ ba");
  const lines = [
    "Hello ASCII 123!",
    "Tiếng Việt: Trường đại học Bách khoa",
    "Dòng thứ ba",
  ];
  assert.deepEqual(await ed.locator("p").allTextContents(), lines);
  await key("Control+a");
  await title("Đậm");
  assert.equal(await ed.locator("strong").count(), 3);
  await title("Nghiêng");
  assert.equal(await ed.locator("em").count(), 3);
  await nt.fill("Ghi chú số một");
  await ed.click();
  await key("Control+End");
  await click("Ghim trang 2");
  lines[2] += "Trang 2";
  await title("Trang sau");
  await saved();
  const doc = () => pageNumber;
  await p.reload();
  await canvas.waitFor();
  assert.equal(await doc().inputValue(), "3");
  assert.deepEqual(await ed.locator("p").allTextContents(), lines);
  assert.equal(await nt.inputValue(), "Ghi chú số một");
  await l(".pagePin").click();
  await p.waitForFunction(
    () => document.querySelector('[aria-label="Trang PDF"]').value === "2",
  );
  await title("Bố cục");
  await click("Chỉ ghi chú");
  assert.equal(await canvas.isVisible(), false);
  await title("Bố cục");
  await click("Song song");
  await canvas.waitFor();
  await p.waitForFunction(
    () => document.querySelector('[aria-label="Trang PDF"]').value === "2",
  );
  const divider = await l(".divider").boundingBox();
  await p.mouse.move(divider.x + 3, divider.y + 120);
  await p.mouse.down();
  await p.mouse.move(divider.x - 85, divider.y + 120, { steps: 4 });
  await p.mouse.up();
  await wait(400);
  assert((await l(".reader").boundingBox()).width < 735);
  await title("Bố cục");
  await click("Đổi bên");
  if (process.env.QA_SCREEN) await p.screenshot({ path: ".qa-study.png" });
  console.log(
    "PASS Unicode, ASCII, Enter, multiline select, bold/italic, rapid changes, reload, bookmark and split",
  );
  await click("Ghi chú mới");
  await ed.click();
  await p.keyboard.type("## Heading");
  await ed.locator("h2").waitFor();
  await key("Enter");
  await p.keyboard.type("**bold**");
  await ed.locator("strong").waitFor();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  await l(".tools input").setInputFiles({
    name: "img.png",
    mimeType: "image/png",
    buffer: png,
  });
  await ed.locator("img[src]").waitFor();
  for (const type of ["paste", "drop"]) {
    await ed.evaluate(
      (node, { type, bytes }) => {
        const data = new DataTransfer();
        data.items.add(
          new File([new Uint8Array(bytes)], "image.png", { type: "image/png" }),
        );
        const rect = node.getBoundingClientRect();
        node.dispatchEvent(
          type === "paste"
            ? new ClipboardEvent("paste", {
                clipboardData: data,
                bubbles: true,
                cancelable: true,
              })
            : new DragEvent("drop", {
                dataTransfer: data,
                bubbles: true,
                cancelable: true,
                clientX: rect.left + 12,
                clientY: rect.top + 18,
              }),
        );
      },
      { type, bytes: [...png] },
    );
    await ed
      .locator("img")
      .nth(type === "paste" ? 1 : 2)
      .waitFor();
  }
  await saved();
  await p.reload();
  await ed.locator("img[src]").nth(2).waitFor();
  assert(
    await ed
      .locator("img")
      .evaluateAll((images) => images.every((x) => x.naturalWidth > 0)),
  );
  await l(".pick select").selectOption({ label: "Ghi chú số một" });
  await nt.fill("Toán rời rạc");
  await ed.click();
  await key("Control+End");
  await p.keyboard.insertText(" thêm");
  await click("Ghi chú mới");
  await saved();
  let old = (await state()).find((x) => x.title === "Toán rời rạc");
  assert(JSON.stringify(old.body).includes(" thêm"));
  await l(".pick select").selectOption(old.id);
  await title("Thêm công cụ");
  await title("Lịch sử");
  await btn("Khôi phục", dialog).first().click();
  await click("Xác nhận", dialog);
  assert.deepEqual(await ed.locator("p").allTextContents(), lines);
  await title("Thêm công cụ");
  await click("Thẻ và thuộc tính");
  await dialog.getByPlaceholder("ôn thi, chương 1").fill("ôn thi, kiểm thử");
  await click("Lưu", dialog);
  await key("Control+k");
  await dialog.locator("input").fill("truong dai hoc");
  await dialog.locator(".result").first().click();
  await l(".standalone").waitFor();
  await click("Mở cùng tài liệu");
  await canvas.waitFor();
  console.log(
    "PASS Markdown, image file/paste/drop, rapid switch, history, tags, diacritic-free nested search",
  );
  await title("Giao diện");
  assert.equal(await dialog.count(), 0);
  await p.reload();
  await canvas.waitFor();
  assert.equal(
    await canvas.evaluate((el) => getComputedStyle(el).filter),
    "none",
  );
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await click("Ghi chú mới");
  await doc().fill("1");
  await doc().press("Enter");
  const span = l('.pdfPage[data-page="1"] .textLayer span').first();
  await span.waitFor();
  await wait(500);
  const txt = await span.boundingBox();
  await p.mouse.move(txt.x + 1, txt.y + txt.height / 2);
  await p.mouse.down();
  await p.mouse.move(txt.x + txt.width - 1, txt.y + txt.height / 2, {
    steps: 8,
  });
  await p.mouse.up();
  await click("Trích dẫn");
  await ed.locator("blockquote").waitFor();
  assert.equal(await ed.locator("blockquote").textContent(), "Page 1");
  await title("Trang sau");
  await wait(500);
  const sheet = l('.pdfPage[data-page="2"] canvas');
  const box = await sheet.boundingBox();
  const beforeCancel = await ed.innerHTML();
  await title("Chụp vùng PDF");
  await p.mouse.move(box.x + 15, box.y + 30);
  await p.mouse.down();
  await p.mouse.move(box.x + 185, box.y + 125, { steps: 4 });
  await key("Escape");
  await p.mouse.up();
  await l(".paper:not(.cropping)").waitFor();
  assert.equal(await ed.innerHTML(), beforeCancel);
  console.log("PASS cancel PDF crop without altering quote or source link");

  await title("Chụp vùng PDF");
  await p.mouse.move(box.x + 15, box.y + 30);
  await p.mouse.down();
  await p.mouse.move(box.x + 285, box.y + 170, { steps: 6 });
  await p.mouse.up();
  await ed.locator("img[src]").waitFor();
  await saved();
  await p.reload();
  await ed.locator("img[src]").waitFor();
  if(process.env.QA_SCREEN)await p.screenshot({path:'.qa-excerpt.png'})
  assert.equal(await ed.locator(".pagePin").count(), 2);
  assert.equal(await ed.locator("blockquote").textContent(), "Page 1");
  assert(
    await ed.locator("img[src]").evaluate((img) => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return (
        Math.abs(c.width / c.height - 270 / 140) < 0.03 &&
        ctx
          .getImageData(0, 0, c.width, c.height)
          .data.some((v, i) => i % 4 === 0 && v < 128)
      );
    }),
  );
  await ed.getByText("Bai.pdf · Trang 1").click();
  await p.waitForFunction(
    () => document.querySelector('[aria-label="Trang PDF"]').value === "1",
  );
  await ed.getByText("Bai.pdf · Trang 2").click();
  await p.waitForFunction(
    () => document.querySelector('[aria-label="Trang PDF"]').value === "2",
  );
  console.log(
    "PASS sidebar shortcut, original PDF colors, text quote, zoomed region, stored pixels and source jumps",
  );
  assert((await l(".reader").boundingBox()).width < 735);
  assert.equal(
    await l(".split").evaluate((el) => getComputedStyle(el).flexDirection),
    "row-reverse",
  );
  await title("Quay lại");
  await click("Kế hoạch", l("aside"));
  await click("Thêm công việc");
  await dialog
    .locator("[type=datetime-local]")
    .fill(format(new Date(), "yyyy-MM-dd") + "T23:59");
  await named("Báo cáo");
  await l(".item input").check();
  await click("Lịch tháng");
  await p.getByText("Báo cáo", { exact: false }).last().waitFor();
  await click("Sự kiện");
  await dialog
    .locator("[type=datetime-local]")
    .fill(format(new Date(), "yyyy-MM-dd") + "T15:00");
  await named("Thi thử");
  await click("Thời khóa biểu", l("main"));
  for (let i = 0; i < 2; i++) {
    await click("Lịch học");
    await dialog.locator("select").first().selectOption({ index: 1 });
    await dialog
      .locator("select")
      .last()
      .selectOption(String(new Date().getDay()));
    if (!i) await submit();
    else {
      await click("Tạo mới", dialog);
      await dialog.getByText(/Trùng giờ/).waitFor();
      await key("Escape");
    }
  }
  await l(".weekly button").waitFor();
  await title("Đồng hồ học");
  await click("Đếm ngược");
  await l(".timerBox input").fill("4");
  await click("Bắt đầu", l(".timerBox"));
  await wait(1150);
  await title("Tạm dừng");
  await saved();
  await p.reload();
  await title("Bắt đầu");
  await wait(4300);
  assert((await state()).some((x) => x.type === "session" && x.seconds === 4));
  await click("Trang chủ", l("aside"));
  await click("Xem thống kê");
  await l("main").getByText("00:04").waitFor();
  console.log(
    "PASS tasks, calendar, weekly schedule conflict, timer after reload, stats",
  );
  await l("aside").getByText("Lập trình", { exact: true }).click();
  await click("Ghi chú", l(".tabs"));
  await title("Tùy chọn Toán rời rạc");
  await click("Chuyển vào thùng rác");
  await click("Xác nhận");
  await click("Thùng rác", l("aside"));
  await click("Khôi phục");
  await click("Trang chủ", l("aside"));
  await saved();
  if (process.env.QA_SCREEN) await p.screenshot({ path: ".qa-home.png" });
  await l("aside").getByText("Lập trình", { exact: true }).click();
  await click("Ghi chú", l(".tabs"));
  await click("Ghi chú", l(".actions"));
  await named("Thử IME");
  await ed.click();
  const cdp = await p.context().newCDPSession(p);
  for (const text of ["T", "Ti", "Tie", "Tiế", "Tiếng"])
    await cdp.send("Input.imeSetComposition", {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
  await cdp.send("Input.insertText", { text: "Tiếng" });
  await p.keyboard.insertText(" Việt");
  assert.equal(await ed.textContent(), "Tiếng Việt");
  await key("Enter");
  await title("Checklist");
  await p.keyboard.insertText("Nộp bài");
  const check = ed.getByRole("checkbox");
  await check.check();
  await saved();
  await p.context().setOffline(true);
  await nt.fill("Đổi tên khi mất mạng");
  await wait(900);
  await p.getByText(/Chưa lưu/).waitFor();
  await p.context().setOffline(false);
  await title("Trạng thái lưu");
  await saved();
  await p.reload();
  await ed.waitFor();
  assert.equal(await nt.inputValue(), "Đổi tên khi mất mạng");
  assert.equal(await ed.locator("p").first().textContent(), "Tiếng Việt");
  assert.equal(await ed.locator("li p").first().textContent(), "Nộp bài");
  assert(await check.isChecked());
  console.log("PASS IME composition and failed save retry");
  await title("Quay lại");
  await click("Trang chủ", l("aside"));
  await saved();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await l(".intro, .summary").first().waitFor();
  assert.equal(await l("aside").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS restore and mobile menu · no uncaught page errors");
} catch (e) {
  if (p) await p.screenshot({ path: ".qa-fail.png" });
  if (p) console.error((await p.locator("body").innerText()).slice(-900));
  throw e;
} finally {
  await b?.close();
  child.kill();
}
