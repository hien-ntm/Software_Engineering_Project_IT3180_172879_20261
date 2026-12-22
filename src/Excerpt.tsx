import { useEffect, useRef, useState } from "react";
import { Scan, Quote, Copy, X } from "lucide-react";
import { toast } from "./store";

function sheetAt(node: Node) {
  return (
    node instanceof Element ? node : node?.parentElement
  )?.closest<HTMLElement>(".pdfPage");
}
type Drag = {
  canvas: HTMLCanvasElement;
  page: number;
  x: number;
  y: number;
  bounds: DOMRect;
  id: number;
};
export function useExcerpt(panel, excerpt) {
  const [crop, setCrop] = useState(false),
    [quote, setQuote] = useState(null),
    [rect, draw] = useState(null);
  const drag = useRef<Drag>(null);
  function reset() {
    drag.current = null;
    draw(null);
    setCrop(false);
    setQuote(null);
  }
  useEffect(() => {
    function selection() {
      const sel = window.getSelection();
      if (crop || !sel?.rangeCount || sel.isCollapsed) return setQuote(null);
      const range = sel.getRangeAt(0);
      const start = sheetAt(range.startContainer),
        end = sheetAt(range.endContainer);
      if (!start || !end || !panel.current?.contains(start))
        return setQuote(null);
      const text = sel.toString().trim();
      if (!text) return setQuote(null);
      const bounds = range.getBoundingClientRect();
      const view = panel.current.getBoundingClientRect();
      const left = Math.max(4, Math.min(innerWidth - 245, bounds.left));
      const top =
        bounds.top > view.top + 52
          ? bounds.top - 48
          : Math.min(innerHeight - 52, bounds.bottom + 6);
      setQuote({ left, top, text, page: +start.dataset.page });
    }
    const key = (e) => {
      if (e.key === "Escape") reset();
    };
    document.addEventListener("selectionchange", selection);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", reset);
    return () => {
      document.removeEventListener("selectionchange", selection);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", reset);
    };
  }, [crop]);
  function area(e) {
    const { x, y, bounds: r } = drag.current;
    const right = Math.max(r.left, Math.min(e.clientX, r.right)),
      bottom = Math.max(r.top, Math.min(e.clientY, r.bottom));
    return {
      left: Math.min(x, right),
      top: Math.min(y, bottom),
      width: Math.abs(right - x),
      height: Math.abs(bottom - y),
    };
  }
  const handlers = {
    onPointerDown(e) {
      if (!crop || e.button !== 0) return;
      const sheet = sheetAt(e.target),
        canvas = sheet?.querySelector("canvas");
      if (!canvas) return;
      e.preventDefault();
      drag.current = {
        canvas,
        page: +sheet.dataset.page,
        x: e.clientX,
        y: e.clientY,
        bounds: canvas.getBoundingClientRect(),
        id: e.pointerId,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e) {
      if (drag.current?.id === e.pointerId) draw(area(e));
    },
    onPointerCancel() {
      if (drag.current) reset();
    },
    onPointerUp(e) {
      if (drag.current?.id !== e.pointerId) return;
      const { canvas, page, bounds: r } = drag.current;
      const a = area(e);
      reset();
      if (a.width < 6 || a.height < 6)
        return toast("Kéo chọn vùng lớn hơn trong một trang PDF.");
      const sx = canvas.width / r.width,
        sy = canvas.height / r.height;
      const out = document.createElement("canvas");
      out.width = Math.round(a.width * sx);
      out.height = Math.round(a.height * sy);
      out
        .getContext("2d")
        .drawImage(
          canvas,
          (a.left - r.left) * sx,
          (a.top - r.top) * sy,
          a.width * sx,
          a.height * sy,
          0,
          0,
          out.width,
          out.height,
        );
      out.toBlob((blob) => {
        if (blob)
          excerpt(
            page,
            undefined,
            new File([blob], "trang-" + page + ".png", { type: "image/png" }),
          );
        else toast("Không chụp được vùng này.");
      }, "image/png");
    },
  };
  return {
    crop,
    handlers,
    scrolled: () => {
      setQuote(null);
      if (drag.current) reset();
    },
    button: (
      <button
        title={crop ? "Hủy chụp" : "Chụp vùng PDF"}
        aria-pressed={crop}
        className={"cropBtn " + (crop ? "active" : "")}
        onClick={() => {
          if (crop) return reset();
          window.getSelection()?.removeAllRanges();
          setCrop(true);
          toast("Kéo chọn một vùng trên trang PDF · Esc để hủy");
        }}
      >
        {crop ? <X /> : <Scan />}
        <span>{crop ? "Hủy" : "Chụp vùng"}</span>
      </button>
    ),
    overlay: (
      <>
        {rect && <div className="region" style={rect} />}
        {quote && (
          <div
            className="quoteMenu"
            style={{ top: quote.top, left: quote.left }}
            onMouseDown={(e) => e.preventDefault()}
          >
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(quote.text);
                  toast("Đã sao chép");
                  setQuote(null);
                } catch {
                  toast("Nhấn Ctrl+C để sao chép");
                }
              }}
            >
              <Copy />
              Sao chép
            </button>
            <button
              className="primary"
              onClick={() => {
                window.getSelection()?.removeAllRanges();
                setQuote(null);
                excerpt(quote.page, quote.text);
              }}
            >
              <Quote />
              Trích dẫn
            </button>
          </div>
        )}
      </>
    ),
  };
}
