import { useExcerpt } from "./Excerpt";
import { useState, useLayoutEffect, useEffect, useRef, memo } from "react";
import { Minus, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { patch, byId } from "./store";

// Keep lightweight page slots for scrollbar geometry. Only nearby slots own canvases.
const Sheet = memo(function Sheet({
  pdf,
  index,
  width,
  aspect,
  panel,
  measure,
}: {
  pdf: PDFDocumentProxy;
  index: number;
  width: number;
  aspect: number;
  panel: React.RefObject<HTMLDivElement>;
  measure: (index: number, r: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { root: panel.current, rootMargin: "500px 0px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const target = ref.current;
    if (!near) {
      target.replaceChildren();
      return;
    }
    let stopped = false,
      task,
      layer;
    const timeout = setTimeout(async () => {
      try {
        const p = await pdf.getPage(index);
        if (stopped) return;
        const natural = p.getViewport({ scale: 1 });
        measure(index, natural.height / natural.width);
        const viewport = p.getViewport({ scale: width / natural.width });
        const ratio = Math.min(
          2,
          devicePixelRatio,
          4200 / Math.max(width, viewport.height),
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(viewport.height * ratio);
        canvas.style.width = width + "px";
        task = p.render({
          canvas,
          viewport,
          transform: [ratio, 0, 0, ratio, 0, 0],
        });
        await task.promise;
        if (stopped) return;
        const text = document.createElement("div");
        text.className = "textLayer";
        for (const key of ["--scale-factor", "--total-scale-factor"])
          text.style.setProperty(key, String(viewport.scale));
        target.replaceChildren(canvas, text);
        try {
          const { TextLayer } = await import("pdfjs-dist");
          if (stopped) return;
          layer = new TextLayer({
            textContentSource: p.streamTextContent(),
            container: text,
            viewport,
          });
          await layer.render();
        } catch {
          if (!stopped) text.remove();
        }
      } catch {
        if (!stopped) target.textContent = "Không thể hiển thị trang " + index;
      }
    }, 45);
    return () => {
      clearTimeout(timeout);
      stopped = true;
      task?.cancel();
      layer?.cancel();
    };
  }, [pdf, near, width, index]);
  return (
    <div
      ref={ref}
      data-page={index}
      className="pdfPage"
      style={{ width, height: Math.ceil(width * aspect) }}
    />
  );
});

export default function Pdf({ doc, request, onPage, excerpt }) {
  const panel = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>(),
    [error, setError] = useState("");
  const [width, setWidth] = useState(0),
    [zoom, setZoom] = useState(doc.zoom || 100);
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [page, setPage] = useState(doc.page || 1);
  const anchor = useRef({ page: doc.page || 1, offset: doc.offset || 0 });
  const capture = useExcerpt(panel, excerpt);
  const visible = useRef(false);
  const measure = useRef((index: number, r: number) =>
    setRatios((old) => (old[index] === r ? old : { ...old, [index]: r })),
  ).current;
  useEffect(() => {
    let stopped = false,
      loader;
    const box = panel.current;
    const observer = new ResizeObserver(() => {
      visible.current = !!box.clientWidth;
      setWidth(box.clientWidth);
    });
    observer.observe(box);
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((z) =>
        Math.min(250, Math.max(50, z + (e.deltaY > 0 ? -10 : 10))),
      );
    };
    box.addEventListener("wheel", wheel, { passive: false });
    async function load() {
      const lib = await import("pdfjs-dist");
      if (stopped) return;
      lib.GlobalWorkerOptions.workerSrc = worker;
      loader = lib.getDocument({ url: doc.url });
      const file = await loader.promise;
      const first = (await file.getPage(1)).getViewport({ scale: 1 });
      if (!stopped) {
        measure(1, first.height / first.width);
        setPdf(file);
      }
    }
    load().catch(() => {
      if (!stopped)
        setError(
          "Không đọc được PDF. Hãy thử tải bản PDF từ máy hoặc mở liên kết bên ngoài.",
        );
    });
    return () => {
      stopped = true;
      observer.disconnect();
      box.removeEventListener("wheel", wheel);
      loader?.destroy();
    };
  }, [doc.url]);
  const sheetWidth = Math.round((Math.max(120, width - 32) * zoom) / 100);
  function locate() {
    const box = panel.current;
    if (!visible.current || !box.clientWidth || !pdf || !width) return;
    const top = box.scrollTop + 16;
    let lo = 0,
      hi = box.children.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if ((box.children[mid] as HTMLElement).offsetTop <= top) lo = mid;
      else hi = mid - 1;
    }
    const el = box.children[lo] as HTMLElement;
    if (!el) return;
    const n = lo + 1,
      offset =
        Math.round(((top - el.offsetTop) / el.offsetHeight) * 10000) / 10000;
    anchor.current = { page: n, offset };
    setPage(n);
    onPage(n);
  }
  function restore() {
    const box = panel.current;
    if (!pdf || !box.clientWidth || !width) return;
    const n = Math.min(pdf.numPages, anchor.current.page);
    const el = box.children[n - 1] as HTMLElement;
    if (!el) return;
    box.scrollTop = el.offsetTop - 16 + el.offsetHeight * anchor.current.offset;
    locate();
  }
  useLayoutEffect(restore, [pdf, sheetWidth, ratios, width]);
  function jump(n) {
    if (!Number.isInteger(n) || n < 1 || (pdf && n > pdf.numPages)) return;
    anchor.current = { page: n, offset: 0 };
    restore();
  }
  useLayoutEffect(() => {
    if (request) jump(request.page);
  }, [request]);
  // Store a relative offset so resizing keeps the same reading position.
  const future = useRef(zoom);
  future.current = zoom;
  function persist() {
    const last = byId(doc.id),
      a = anchor.current;
    if (
      last &&
      (a.page !== (last.page || 1) ||
        a.offset !== (last.offset || 0) ||
        future.current !== (last.zoom || 100))
    )
      patch(last, { ...a, zoom: future.current });
  }
  useEffect(() => {
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, []);
  const timer = useRef<number>();
  useEffect(() => {
    persist();
    return () => clearTimeout(timer.current);
  }, [zoom, page]);
  return (
    <>
      <div className="line pdfbar">
        <button
          title="Trang trước"
          disabled={page <= 1}
          onClick={() => jump(page - 1)}
        >
          <ChevronLeft />
        </button>
        <input
          aria-label="Trang PDF"
          type="number"
          key={page}
          defaultValue={page}
          min="1"
          max={pdf?.numPages}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.currentTarget.value = String(page);
              e.currentTarget.blur();
            } else if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            const n = +e.target.value;
            e.target.value = String(page);
            if (n !== page) jump(n);
          }}
        />{" "}
        / {pdf?.numPages || "…"}
        <button
          title="Trang sau"
          disabled={!pdf || page >= pdf.numPages}
          onClick={() => jump(page + 1)}
        >
          <ChevronRight />
        </button>
        <span className="sep" />
        <button
          title="Thu nhỏ"
          disabled={zoom <= 50}
          onClick={() => setZoom(zoom - 10)}
        >
          <Minus />
        </button>
        <button title="Vừa chiều rộng" onClick={() => setZoom(100)}>
          {zoom}%
        </button>
        <button
          title="Phóng to"
          disabled={zoom >= 250}
          onClick={() => setZoom(zoom + 10)}
        >
          <Plus />
        </button>
        {pdf && capture.button}
      </div>
      {capture.overlay}
      <div
        {...capture.handlers}
        className={"paper grow" + (capture.crop ? " cropping" : "")}
        ref={panel}
        onScroll={() => {
          capture.scrolled();
          locate();
          clearTimeout(timer.current);
          timer.current = window.setTimeout(persist, 200);
        }}
      >
        {error ||
          (!pdf || !width
            ? "Đang mở PDF…"
            : Array.from({ length: pdf.numPages }, (_, i) => (
                <Sheet
                  key={i}
                  {...{ panel, pdf, measure }}
                  index={i + 1}
                  aspect={ratios[i + 1] || ratios[1]}
                  width={sheetWidth}
                />
              )))}
      </div>
    </>
  );
}
