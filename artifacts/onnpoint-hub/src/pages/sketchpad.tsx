import { useEffect, useRef, useState, useCallback } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { fabric } from "fabric";
import * as pdfjsLib from "pdfjs-dist";
import { PDFDocument } from "pdf-lib";
import {
  MousePointer2,
  PenLine,
  Eraser,
  Square,
  Circle,
  Minus,
  Type,
  Undo2,
  Redo2,
  Trash2,
  FileDown,
  Upload,
  FilePlus,
  FileText,
  ChevronLeft,
  ChevronRight,
  Save,
  Loader2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { format } from "date-fns";

const API = import.meta.env.VITE_API_URL ?? "";
const BASE = import.meta.env.BASE_URL ?? "/";

// Set pdf.js CDN worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

// ── Types ──────────────────────────────────────────────────────────────────────

interface SketchDoc {
  id: number;
  name: string;
  objectKey: string | null;
  fileType: "pdf" | "image" | "blank";
  pageCount: number;
  pagesData: Record<number, string>;
  itemId: number | null;
  itemTitle?: string | null;
  clientName?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ItemOption {
  id: number;
  title: string;
  refNumber?: string | null;
}

type Tool = "select" | "pen" | "eraser" | "rect" | "ellipse" | "line" | "text";

// ── Constants ──────────────────────────────────────────────────────────────────

const TOOLS: { id: Tool; Icon: React.ComponentType<{ className?: string }>; label: string }[] = [
  { id: "select", Icon: MousePointer2, label: "Select & Move" },
  { id: "pen", Icon: PenLine, label: "Pen (Freehand)" },
  { id: "eraser", Icon: Eraser, label: "Eraser — click to remove" },
  { id: "rect", Icon: Square, label: "Rectangle" },
  { id: "ellipse", Icon: Circle, label: "Ellipse" },
  { id: "line", Icon: Minus, label: "Line" },
  { id: "text", Icon: Type, label: "Text" },
];

const PRESET_COLORS = [
  "#e63329", "#f97316", "#eab308", "#22c55e",
  "#3b82f6", "#8b5cf6", "#000000", "#64748b",
];

// ── Helpers ────────────────────────────────────────────────────────────────────

async function uploadToStorage(file: File): Promise<string> {
  const res = await fetch(`${API}/api/storage/uploads/request-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
  });
  if (!res.ok) throw new Error("Failed to get upload URL");
  const { uploadUrl, objectPath } = await res.json();
  const up = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!up.ok) throw new Error("Upload to storage failed");
  return objectPath as string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function SketchpadPage() {
  // ── UI state ──────────────────────────────────────────────────────────────
  const [docs, setDocs] = useState<SketchDoc[]>([]);
  const [activeDoc, setActiveDoc] = useState<SketchDoc | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#e63329");
  const [brushSize, setBrushSize] = useState(4);
  const [opacity, setOpacity] = useState(1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [linkedItemId, setLinkedItemId] = useState<number | null>(null);
  const [docName, setDocName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 768);

  // ── Canvas refs ───────────────────────────────────────────────────────────
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);

  // ── Document/page refs ───────────────────────────────────────────────────
  const pdfDocRef = useRef<any>(null);
  const pageAnnotations = useRef<Record<number, string>>({});
  const activeDocRef = useRef<SketchDoc | null>(null);
  const currentPageRef = useRef(1);

  // ── History refs ─────────────────────────────────────────────────────────
  const history = useRef<string[]>([]);
  const histIdx = useRef(-1);
  const isRestoring = useRef(false);

  // ── Tool refs (for event handler closures) ───────────────────────────────
  const toolRef = useRef<Tool>("pen");
  const colorRef = useRef(color);
  const brushSizeRef = useRef(brushSize);
  const opacityRef = useRef(opacity);
  const shapeState = useRef({ active: false, startX: 0, startY: 0, obj: null as any });
  const customListeners = useRef<{ ev: string; fn: (e: any) => void }[]>([]);

  // Sync refs with state
  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { colorRef.current = color; }, [color]);
  useEffect(() => { brushSizeRef.current = brushSize; }, [brushSize]);
  useEffect(() => { opacityRef.current = opacity; }, [opacity]);
  useEffect(() => { activeDocRef.current = activeDoc; }, [activeDoc]);
  useEffect(() => { currentPageRef.current = currentPage; }, [currentPage]);

  // ── Data loading ──────────────────────────────────────────────────────────
  const loadDocs = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/sketch-documents`, { credentials: "include" });
      if (r.ok) setDocs(await r.json());
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    loadDocs();
    fetch(`${API}/api/items`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => setItems(data.map((i: any) => ({ id: i.id, title: i.title, refNumber: i.refNumber }))))
      .catch(() => {});
  }, [loadDocs]);

  // ── Fabric canvas init ────────────────────────────────────────────────────
  useEffect(() => {
    if (!canvasRef.current) return;
    const fc = new fabric.Canvas(canvasRef.current, {
      width: 900,
      height: 636,
      backgroundColor: "#ffffff",
      selection: false,
    });
    fabricRef.current = fc;

    // Mouse-wheel zoom (ctrl/cmd not required — feels natural on tablet)
    fc.on("mouse:wheel", (opt: any) => {
      const delta = opt.e.deltaY;
      let z = fc.getZoom();
      z *= 0.999 ** delta;
      z = Math.max(0.15, Math.min(5, z));
      fc.zoomToPoint({ x: opt.e.offsetX, y: opt.e.offsetY }, z);
      opt.e.preventDefault();
      opt.e.stopPropagation();
    });

    // Alt/Space + drag to pan
    let panning = false;
    let lastX = 0, lastY = 0;
    fc.on("mouse:down", (opt: any) => {
      if (opt.e.altKey || opt.e.spaceKey) {
        panning = true;
        lastX = opt.e.clientX;
        lastY = opt.e.clientY;
      }
    });
    fc.on("mouse:move", (opt: any) => {
      if (!panning) return;
      const vpt = fc.viewportTransform!;
      vpt[4] += opt.e.clientX - lastX;
      vpt[5] += opt.e.clientY - lastY;
      lastX = opt.e.clientX;
      lastY = opt.e.clientY;
      fc.requestRenderAll();
    });
    fc.on("mouse:up", () => { panning = false; });

    // Push history after each change
    const onChanged = () => { if (!isRestoring.current) pushHistory(fc); };
    fc.on("object:added", onChanged);
    fc.on("object:removed", onChanged);
    fc.on("object:modified", onChanged);
    fc.on("path:created", (e: any) => {
      if (e.path) {
        e.path.set("opacity", opacityRef.current);
        fc.renderAll();
      }
    });

    // ── Touch: pinch-to-zoom + two-finger pan ─────────────────────────────
    const upper = (fc as any).upperCanvasEl as HTMLElement | null;
    if (upper) {
      let lastDist = 0;
      let lastMidX = 0;
      let lastMidY = 0;

      const onTouchStart = (ev: TouchEvent) => {
        if (ev.touches.length === 2) {
          const t0 = ev.touches[0];
          const t1 = ev.touches[1];
          lastDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
          lastMidX = (t0.clientX + t1.clientX) / 2;
          lastMidY = (t0.clientY + t1.clientY) / 2;
          ev.preventDefault();
        }
      };
      const onTouchMove = (ev: TouchEvent) => {
        if (ev.touches.length !== 2) return;
        const t0 = ev.touches[0];
        const t1 = ev.touches[1];
        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        const rect = upper.getBoundingClientRect();
        const cx = midX - rect.left;
        const cy = midY - rect.top;
        let z = fc.getZoom() * (dist / lastDist);
        z = Math.max(0.15, Math.min(5, z));
        fc.zoomToPoint({ x: cx, y: cy }, z);
        const vpt = fc.viewportTransform!;
        vpt[4] += midX - lastMidX;
        vpt[5] += midY - lastMidY;
        fc.requestRenderAll();
        lastDist = dist;
        lastMidX = midX;
        lastMidY = midY;
        ev.preventDefault();
      };

      upper.addEventListener("touchstart", onTouchStart, { passive: false });
      upper.addEventListener("touchmove", onTouchMove, { passive: false });
      return () => {
        upper.removeEventListener("touchstart", onTouchStart);
        upper.removeEventListener("touchmove", onTouchMove);
        fc.dispose();
        fabricRef.current = null;
      };
    }

    return () => { fc.dispose(); fabricRef.current = null; };
  }, []);

  // ── Fit canvas zoom to container (used on mobile after opening a doc) ────
  const fitToContainer = useCallback(() => {
    const fc = fabricRef.current;
    const container = containerRef.current;
    if (!fc || !container) return;
    const cw = container.clientWidth - 32;
    const ch = container.clientHeight - 32;
    const scaleW = cw / fc.getWidth();
    const scaleH = ch / fc.getHeight();
    const zoom = Math.min(1, scaleW, scaleH);
    fc.setViewportTransform([zoom, 0, 0, zoom, 0, 0]);
    fc.requestRenderAll();
  }, []);

  // ── History helpers ───────────────────────────────────────────────────────
  const pushHistory = useCallback((fc: fabric.Canvas) => {
    const state = JSON.stringify(fc.getObjects().map((o) => o.toObject()));
    if (history.current[histIdx.current] === state) return;
    history.current = history.current.slice(0, histIdx.current + 1);
    history.current.push(state);
    if (history.current.length > 60) history.current.shift();
    histIdx.current = history.current.length - 1;
    setCanUndo(histIdx.current > 0);
    setCanRedo(false);
  }, []);

  const restoreFromHistory = useCallback(async (state: string) => {
    const fc = fabricRef.current;
    if (!fc) return;
    isRestoring.current = true;
    const objs = JSON.parse(state) as object[];
    fc.remove(...fc.getObjects());
    if (objs.length > 0) {
      await new Promise<void>((resolve) => {
        fabric.util.enlivenObjects(objs, (enlivened: fabric.Object[]) => {
          enlivened.forEach((o) => fc.add(o));
          fc.renderAll();
          resolve();
        }, "fabric");
      });
    } else {
      fc.renderAll();
    }
    isRestoring.current = false;
    // Sync annotations ref
    pageAnnotations.current[currentPageRef.current] = state;
  }, []);

  const undo = useCallback(async () => {
    if (histIdx.current <= 0) return;
    histIdx.current--;
    await restoreFromHistory(history.current[histIdx.current]);
    setCanUndo(histIdx.current > 0);
    setCanRedo(true);
  }, [restoreFromHistory]);

  const redo = useCallback(async () => {
    if (histIdx.current >= history.current.length - 1) return;
    histIdx.current++;
    await restoreFromHistory(history.current[histIdx.current]);
    setCanUndo(true);
    setCanRedo(histIdx.current < history.current.length - 1);
  }, [restoreFromHistory]);

  // ── Tool configuration ────────────────────────────────────────────────────
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc) return;

    // Clean up previous custom listeners
    customListeners.current.forEach(({ ev, fn }) => fc.off(ev as any, fn));
    customListeners.current = [];

    const on = (ev: string, fn: (e: any) => void) => {
      fc.on(ev as any, fn);
      customListeners.current.push({ ev, fn });
    };

    // Reset canvas state
    fc.isDrawingMode = false;
    fc.selection = false;
    fc.skipTargetFind = false;
    fc.defaultCursor = "default";
    fc.hoverCursor = "default";
    shapeState.current = { active: false, startX: 0, startY: 0, obj: null };

    switch (tool) {
      case "select":
        fc.selection = true;
        fc.hoverCursor = "move";
        fc.forEachObject((o) => { o.selectable = true; o.evented = true; });
        break;

      case "pen": {
        fc.isDrawingMode = true;
        fc.defaultCursor = "crosshair";
        const brush = new fabric.PencilBrush(fc);
        brush.color = color;
        brush.width = brushSize;
        fc.freeDrawingBrush = brush;
        break;
      }

      case "eraser":
        fc.defaultCursor = "cell";
        fc.hoverCursor = "cell";
        on("mouse:up", (e: any) => {
          if (e.target && e.target !== fc.backgroundImage) {
            fc.remove(e.target);
          }
        });
        break;

      case "rect":
      case "ellipse":
      case "line": {
        fc.skipTargetFind = true;
        fc.defaultCursor = "crosshair";

        on("mouse:down", (e: any) => {
          const p = fc.getPointer(e.e);
          shapeState.current = { active: true, startX: p.x, startY: p.y, obj: null };
          const base = {
            stroke: colorRef.current,
            strokeWidth: brushSizeRef.current,
            fill: "transparent",
            opacity: opacityRef.current,
            selectable: false,
            evented: false,
          };
          let obj: fabric.Object;
          if (tool === "rect") {
            obj = new fabric.Rect({ ...base, left: p.x, top: p.y, width: 0, height: 0 });
          } else if (tool === "ellipse") {
            obj = new fabric.Ellipse({ ...base, left: p.x, top: p.y, rx: 0, ry: 0 });
          } else {
            obj = new fabric.Line([p.x, p.y, p.x, p.y], base);
          }
          shapeState.current.obj = obj;
          fc.add(obj);
        });

        on("mouse:move", (e: any) => {
          const { active, startX, startY, obj } = shapeState.current;
          if (!active || !obj) return;
          const p = fc.getPointer(e.e);
          if (tool === "rect") {
            const w = p.x - startX, h = p.y - startY;
            (obj as fabric.Rect).set({
              left: w < 0 ? p.x : startX,
              top: h < 0 ? p.y : startY,
              width: Math.abs(w),
              height: Math.abs(h),
            });
          } else if (tool === "ellipse") {
            (obj as fabric.Ellipse).set({
              left: Math.min(p.x, startX),
              top: Math.min(p.y, startY),
              rx: Math.abs(p.x - startX) / 2,
              ry: Math.abs(p.y - startY) / 2,
            });
          } else {
            (obj as fabric.Line).set({ x2: p.x, y2: p.y });
          }
          fc.renderAll();
        });

        on("mouse:up", () => {
          if (shapeState.current.obj) {
            shapeState.current.obj.set({ selectable: true, evented: true });
            shapeState.current = { active: false, startX: 0, startY: 0, obj: null };
            fc.skipTargetFind = false;
          }
        });
        break;
      }

      case "text":
        fc.selection = true;
        fc.defaultCursor = "text";
        // Click on empty space → create new IText
        on("mouse:up", (e: any) => {
          if (e.target) return; // clicked existing object
          const p = fc.getPointer(e.e);
          const itext = new fabric.IText("Text", {
            left: p.x,
            top: p.y,
            fontSize: Math.max(14, brushSizeRef.current * 3),
            fill: colorRef.current,
            opacity: opacityRef.current,
          });
          fc.add(itext);
          fc.setActiveObject(itext);
          itext.enterEditing();
          itext.selectAll();
        });
        break;
    }

    fc.renderAll();
  }, [tool, color, brushSize]);

  // ── Background image ──────────────────────────────────────────────────────
  const setBackground = useCallback((dataUrl: string, w: number, h: number) => {
    const fc = fabricRef.current;
    if (!fc) return;
    fc.setDimensions({ width: w, height: h });
    fabric.Image.fromURL(dataUrl, (img: fabric.Image) => {
      fc.setBackgroundImage(img, fc.renderAll.bind(fc), {
        scaleX: w / img.width!,
        scaleY: h / img.height!,
        originX: "left",
        originY: "top",
      });
    });
  }, []);

  // ── Render a PDF page and set as Fabric background ─────────────────────
  const renderPDFPage = useCallback(async (pageNum: number) => {
    const pdfDoc = pdfDocRef.current;
    const container = containerRef.current;
    if (!pdfDoc || !container) return;

    const page = await pdfDoc.getPage(pageNum);
    const naturalVP = page.getViewport({ scale: 1 });
    const containerW = Math.max(600, container.clientWidth - 48);
    const scale = Math.min(2, containerW / naturalVP.width);
    const viewport = page.getViewport({ scale });

    const pdfCanvas = document.createElement("canvas");
    pdfCanvas.width = viewport.width;
    pdfCanvas.height = viewport.height;
    await page.render({ canvasContext: pdfCanvas.getContext("2d")!, viewport }).promise;

    setBackground(pdfCanvas.toDataURL(), viewport.width, viewport.height);
  }, [setBackground]);

  // ── Save/restore per-page annotations ────────────────────────────────────
  const saveCurrentAnnotations = useCallback(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    const objs = fc.getObjects();
    const pg = currentPageRef.current;
    if (objs.length > 0) {
      pageAnnotations.current[pg] = JSON.stringify(objs.map((o) => o.toObject()));
    } else {
      delete pageAnnotations.current[pg];
    }
  }, []);

  const loadAnnotations = useCallback(async (pageNum: number) => {
    const fc = fabricRef.current;
    if (!fc) return;
    isRestoring.current = true;
    fc.remove(...fc.getObjects());
    const json = pageAnnotations.current[pageNum];
    if (json) {
      const objs = JSON.parse(json) as object[];
      await new Promise<void>((resolve) => {
        fabric.util.enlivenObjects(objs, (enlivened: fabric.Object[]) => {
          enlivened.forEach((o) => fc.add(o));
          fc.renderAll();
          resolve();
        }, "fabric");
      });
    } else {
      fc.renderAll();
    }
    isRestoring.current = false;
    // Reset undo history for this page
    const state = JSON.stringify(fc.getObjects().map((o) => o.toObject()));
    history.current = [state];
    histIdx.current = 0;
    setCanUndo(false);
    setCanRedo(false);
  }, []);

  // ── Open a document ───────────────────────────────────────────────────────
  const openDocument = useCallback(async (doc: SketchDoc) => {
    const fc = fabricRef.current;
    if (!fc) return;

    pdfDocRef.current = null;
    pageAnnotations.current = { ...(doc.pagesData as Record<number, string>) };
    setActiveDoc(doc);
    setDocName(doc.name);
    setLinkedItemId(doc.itemId);
    setCurrentPage(1);
    currentPageRef.current = 1;
    fc.setViewportTransform([1, 0, 0, 1, 0, 0]);

    if (doc.fileType === "blank") {
      fc.setDimensions({ width: 1122, height: 794 }); // A4 landscape @ 96dpi
      fc.setBackgroundImage(null as any, fc.renderAll.bind(fc));
      fc.backgroundColor = "#ffffff";
      await loadAnnotations(1);
    } else if (doc.fileType === "pdf" && doc.objectKey) {
      const resp = await fetch(`${API}/api/storage${doc.objectKey}`, { credentials: "include" });
      if (!resp.ok) { toast.error("Could not load PDF"); return; }
      const bytes = await resp.arrayBuffer();
      const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
      pdfDocRef.current = await task.promise;
      await renderPDFPage(1);
      await loadAnnotations(1);
    } else if (doc.fileType === "image" && doc.objectKey) {
      const imgUrl = `${API}/api/storage${doc.objectKey}`;
      const img = await loadImage(imgUrl);
      const containerW = Math.max(600, (containerRef.current?.clientWidth ?? 900) - 48);
      const scale = Math.min(1, containerW / img.width);
      setBackground(imgUrl, Math.round(img.width * scale), Math.round(img.height * scale));
      await loadAnnotations(1);
    }

    // Auto-fit canvas to container (especially useful on mobile)
    setTimeout(fitToContainer, 50);
    // Close sidebar on mobile after selecting a doc
    if (window.innerWidth < 768) setSidebarOpen(false);
  }, [renderPDFPage, loadAnnotations, setBackground, fitToContainer]);

  // ── Page navigation ───────────────────────────────────────────────────────
  const changePage = useCallback(async (n: number) => {
    const doc = activeDocRef.current;
    if (!doc || n < 1 || n > doc.pageCount) return;
    saveCurrentAnnotations();
    setCurrentPage(n);
    currentPageRef.current = n;
    await renderPDFPage(n);
    await loadAnnotations(n);
  }, [saveCurrentAnnotations, renderPDFPage, loadAnnotations]);

  // ── File upload ───────────────────────────────────────────────────────────
  const handleUpload = useCallback(async (file: File) => {
    if (!file.type.match(/pdf|image\//)) { toast.error("PDF or image files only"); return; }
    setUploading(true);
    try {
      const objectKey = await uploadToStorage(file);
      const isPDF = file.type === "application/pdf";
      let pageCount = 1;
      if (isPDF) {
        const bytes = await file.arrayBuffer();
        const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
        const pdf = await task.promise;
        pageCount = pdf.numPages;
      }
      const res = await fetch(`${API}/api/sketch-documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: file.name.replace(/\.[^.]+$/, ""),
          objectKey,
          fileType: isPDF ? "pdf" : "image",
          pageCount,
        }),
      });
      if (!res.ok) throw new Error("Record creation failed");
      const doc: SketchDoc = await res.json();
      setDocs((p) => [doc, ...p]);
      await openDocument(doc);
      toast.success("File ready to annotate");
    } catch (err: any) {
      toast.error(err.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }, [openDocument]);

  const handleNewBlank = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/sketch-documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: "Untitled Sketch", fileType: "blank", pageCount: 1 }),
      });
      if (!res.ok) throw new Error();
      const doc: SketchDoc = await res.json();
      setDocs((p) => [doc, ...p]);
      await openDocument(doc);
    } catch { toast.error("Failed to create blank canvas"); }
  }, [openDocument]);

  // ── Save annotations ──────────────────────────────────────────────────────
  const saveDocument = useCallback(async () => {
    const doc = activeDocRef.current;
    if (!doc) return;
    saveCurrentAnnotations();
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/sketch-documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: docName || doc.name,
          pagesData: pageAnnotations.current,
          itemId: linkedItemId,
        }),
      });
      if (!res.ok) throw new Error();
      const updated: SketchDoc = await res.json();
      setActiveDoc(updated);
      setDocs((p) => p.map((d) => (d.id === updated.id ? updated : d)));
      toast.success("Saved");
    } catch { toast.error("Save failed"); }
    finally { setSaving(false); }
  }, [docName, linkedItemId, saveCurrentAnnotations]);

  // ── Clear current page ────────────────────────────────────────────────────
  const clearPage = useCallback(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    if (!confirm("Clear all annotations on this page?")) return;
    fc.remove(...fc.getObjects());
    fc.renderAll();
  }, []);

  // ── Delete document ───────────────────────────────────────────────────────
  const deleteDoc = useCallback(async (doc: SketchDoc) => {
    if (!confirm(`Delete "${doc.name}"?`)) return;
    await fetch(`${API}/api/sketch-documents/${doc.id}`, {
      method: "DELETE", credentials: "include",
    });
    setDocs((p) => p.filter((d) => d.id !== doc.id));
    if (activeDocRef.current?.id === doc.id) {
      setActiveDoc(null);
      pdfDocRef.current = null;
      pageAnnotations.current = {};
      const fc = fabricRef.current;
      if (fc) {
        fc.remove(...fc.getObjects());
        fc.setBackgroundImage(null as any, fc.renderAll.bind(fc));
        fc.backgroundColor = "#ffffff";
        fc.renderAll();
      }
    }
  }, []);

  // ── Export to PDF ─────────────────────────────────────────────────────────
  const exportToPDF = useCallback(async () => {
    const doc = activeDocRef.current;
    const fc = fabricRef.current;
    if (!doc || !fc) return;
    setExporting(true);
    saveCurrentAnnotations();
    try {
      const pdfDoc = await PDFDocument.create();
      const logoUrl = `${window.location.origin}${BASE}logo-onn-point.png`;
      let logoImg: HTMLImageElement | null = null;
      try { logoImg = await loadImage(logoUrl); } catch { /* optional */ }

      const displayW = fc.width!;
      const displayH = fc.height!;
      const MULTIPLIER = 2; // export at 2× display resolution

      for (let p = 1; p <= doc.pageCount; p++) {
        let pageDataUrl: string;

        if (p === currentPageRef.current) {
          // ── Current page: render live canvas then read raw pixels ────────
          // Reset zoom/pan so the full canvas is drawn, force a synchronous
          // render, then copy raw pixels from the lower canvas element.
          // This bypasses all of Fabric's toDataURL/multiplier machinery
          // which has been unreliable across retina + viewport combos.
          const savedTransform = [...fc.viewportTransform!] as [number,number,number,number,number,number];
          fc.setViewportTransform([1, 0, 0, 1, 0, 0]);
          fc.renderAll(); // force synchronous re-render at identity scale

          const lc = (fc as any).lowerCanvasEl as HTMLCanvasElement;
          const out = document.createElement("canvas");
          out.width = lc.width;   // physical pixels (includes devicePixelRatio)
          out.height = lc.height;
          out.getContext("2d")!.drawImage(lc, 0, 0);
          pageDataUrl = out.toDataURL("image/png");

          fc.setViewportTransform(savedTransform);
          fc.renderAll(); // restore user's view
        } else {
          // ── Other pages (only for multi-page PDFs not currently viewed) ──
          let W = displayW * MULTIPLIER;
          let H = displayH * MULTIPLIER;

          // Render the PDF background at MULTIPLIER resolution
          const offscreen = document.createElement("canvas");
          offscreen.width = W;
          offscreen.height = H;
          const octx = offscreen.getContext("2d")!;
          octx.fillStyle = "#ffffff";
          octx.fillRect(0, 0, W, H);

          if (doc.fileType === "pdf" && pdfDocRef.current) {
            const pdfPage = await pdfDocRef.current.getPage(p);
            const nat = pdfPage.getViewport({ scale: 1 });
            const scale = (displayW / nat.width) * MULTIPLIER;
            const vp = pdfPage.getViewport({ scale });
            W = vp.width; H = vp.height;
            offscreen.width = W; offscreen.height = H;
            await pdfPage.render({ canvasContext: offscreen.getContext("2d")!, viewport: vp }).promise;
          }

          // Overlay annotations using a temporary StaticCanvas
          const annotJson = pageAnnotations.current[p];
          if (annotJson) {
            const sX = W / displayW;
            const sY = H / displayH;
            await new Promise<void>((resolve) => {
              fabric.util.enlivenObjects(JSON.parse(annotJson), (enlivened: fabric.Object[]) => {
                const tmpEl = document.createElement("canvas");
                tmpEl.width = W; tmpEl.height = H;
                const tmpFc = new fabric.StaticCanvas(tmpEl, { width: W, height: H, enableRetinaScaling: false });
                enlivened.forEach((o) => {
                  o.set({
                    left: (o.left ?? 0) * sX,
                    top: (o.top ?? 0) * sY,
                    scaleX: (o.scaleX ?? 1) * sX,
                    scaleY: (o.scaleY ?? 1) * sY,
                  });
                  o.setCoords();
                  tmpFc.add(o);
                });
                tmpFc.renderAll();
                const annotImg = new Image();
                annotImg.onload = () => {
                  offscreen.getContext("2d")!.drawImage(annotImg, 0, 0);
                  tmpFc.dispose();
                  resolve();
                };
                annotImg.src = tmpFc.toDataURL({ format: "png", multiplier: 1 });
              }, "fabric");
            });
          }

          pageDataUrl = offscreen.toDataURL("image/png");
        }

        // ── Draw logo watermark + embed in pdf-lib ──────────────────────
        const pageImg = await loadImage(pageDataUrl);
        const W = pageImg.width;
        const H = pageImg.height;
        const final = document.createElement("canvas");
        final.width = W; final.height = H;
        const fctx = final.getContext("2d")!;
        fctx.drawImage(pageImg, 0, 0);
        if (logoImg) {
          const lW = Math.min(180, W * 0.12);
          const lH = (logoImg.height / logoImg.width) * lW;
          fctx.drawImage(logoImg, W - lW - 24, 24, lW, lH);
        }

        const base64 = final.toDataURL("image/png").split(",")[1];
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const pngEmbed = await pdfDoc.embedPng(bytes);
        const pdfPg = pdfDoc.addPage([W, H]);
        pdfPg.drawImage(pngEmbed, { x: 0, y: 0, width: W, height: H });
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${docName || "annotated"}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("PDF exported");
    } catch (err: any) {
      toast.error("Export failed: " + (err.message ?? err));
    } finally {
      setExporting(false);
    }
  }, [docName, saveCurrentAnnotations]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      if (meta && (e.key === "y" || (e.key === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
      if (meta && e.key === "s") { e.preventDefault(); saveDocument(); }
      if (e.key === "Delete" || e.key === "Backspace") {
        const fc = fabricRef.current;
        if (!fc) return;
        const active = fc.getActiveObject();
        if (!active || (active as any).isEditing) return;
        fc.remove(active);
        fc.discardActiveObject();
        fc.renderAll();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo, saveDocument]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <AppShell noPadding>
      <div className="flex h-full overflow-hidden">

        {/* ── Left sidebar: document list ─────────────────────────────── */}
        {/* Mobile overlay backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/40 z-40 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <aside className={`
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          md:translate-x-0 transition-transform duration-200
          fixed md:relative inset-y-0 left-0 z-50 md:z-auto
          w-72 md:w-60 border-r border-slate-200 bg-slate-50 flex flex-col shrink-0
        `}>
          <div className="px-4 py-3 border-b border-slate-200 bg-white shrink-0 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Sketchpad</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">Annotate PDFs &amp; images</p>
            </div>
            <button
              className="md:hidden p-1.5 text-slate-400 hover:text-slate-600 rounded"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-2.5 flex gap-2 border-b border-slate-200 shrink-0">
            <Button size="sm" variant="outline" className="flex-1 text-xs gap-1" onClick={handleNewBlank}>
              <FilePlus className="h-3.5 w-3.5" />
              Blank
            </Button>
            <label className="flex-1 cursor-pointer">
              <div className={`flex items-center justify-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${uploading ? "bg-slate-100 text-slate-400" : "bg-red-700 hover:bg-red-800 text-white cursor-pointer"}`}>
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                {uploading ? "…" : "Upload"}
              </div>
              <input
                type="file"
                className="hidden"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                disabled={uploading}
              />
            </label>
          </div>

          <div className="flex-1 overflow-y-auto">
            {docs.length === 0 ? (
              <div className="p-4 text-center mt-8">
                <FileText className="h-8 w-8 mx-auto text-slate-200 mb-2" />
                <p className="text-xs text-slate-400">No sketches yet</p>
              </div>
            ) : (
              <ul className="p-2 space-y-0.5">
                {docs.map((doc) => (
                  <li key={doc.id}>
                    <button
                      onClick={() => openDocument(doc)}
                      className={`w-full text-left px-3 py-2 rounded-md transition-colors group relative ${
                        activeDoc?.id === doc.id
                          ? "bg-red-50 ring-1 ring-red-200"
                          : "hover:bg-white hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-xs font-medium truncate ${activeDoc?.id === doc.id ? "text-red-800" : "text-slate-700"}`}>
                          {doc.name}
                        </span>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={(e) => { e.stopPropagation(); deleteDoc(doc); }}
                          onKeyDown={(e) => e.key === "Enter" && deleteDoc(doc)}
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase">{doc.fileType}</span>
                        {doc.pageCount > 1 && <span className="text-[10px] text-slate-400">{doc.pageCount}pp</span>}
                        {doc.itemTitle && (
                          <span className="text-[10px] text-blue-600 truncate">→ {doc.itemTitle}</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {format(new Date(doc.updatedAt), "d MMM yyyy")}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* ── Main area ──────────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col overflow-hidden">

          {/* ── Toolbar (only shown when a doc is active) ──────────────── */}
          {activeDoc && (
            <div className="bg-white border-b border-slate-200 flex items-center shrink-0 overflow-x-auto">
              <div className="flex items-center px-2 gap-1 h-12 min-w-max w-full">

                {/* Mobile: sidebar toggle */}
                <button
                  className="md:hidden p-2 text-slate-500 hover:bg-slate-100 rounded shrink-0"
                  onClick={() => setSidebarOpen(true)}
                  title="Documents"
                >
                  <FileText className="h-4 w-4" />
                </button>

                {/* Doc name */}
                <div className="flex items-center min-w-0 mr-1 shrink-0">
                  {editingName ? (
                    <input
                      autoFocus
                      value={docName}
                      onChange={(e) => setDocName(e.target.value)}
                      onBlur={() => setEditingName(false)}
                      onKeyDown={(e) => e.key === "Enter" && setEditingName(false)}
                      className="text-xs font-medium border-b border-red-400 outline-none bg-transparent w-32"
                    />
                  ) : (
                    <button
                      onClick={() => setEditingName(true)}
                      title="Click to rename"
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 truncate max-w-[100px]"
                    >
                      {docName}
                    </button>
                  )}
                </div>

                <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

                {/* Drawing tools */}
                {TOOLS.map(({ id, Icon, label }) => (
                  <Tooltip key={id}>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => setTool(id)}
                        className={`p-2 rounded transition-colors shrink-0 ${
                          tool === id ? "bg-red-100 text-red-700" : "text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{label}</TooltipContent>
                  </Tooltip>
                ))}

                <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

                {/* Colour presets + picker */}
                <div className="flex items-center gap-1 shrink-0">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      title={c}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border transition-transform ${
                        color === c ? "scale-125 border-slate-500" : "border-slate-300"
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-7 h-6 cursor-pointer rounded border border-slate-200 p-0 ml-1"
                    title="Custom colour"
                  />
                </div>

                <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

                {/* Brush size */}
                <div className="flex items-center gap-1 w-20 shrink-0">
                  <span className="text-[10px] text-slate-400">Size</span>
                  <input
                    type="range" min={1} max={30} value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="flex-1 h-1 accent-red-600"
                  />
                  <span className="text-[10px] text-slate-500 w-3">{brushSize}</span>
                </div>

                {/* Opacity */}
                <div className="flex items-center gap-1 w-24 shrink-0">
                  <span className="text-[10px] text-slate-400">Opacity</span>
                  <input
                    type="range" min={10} max={100}
                    value={Math.round(opacity * 100)}
                    onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                    className="flex-1 h-1 accent-red-600"
                  />
                </div>

                <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

                {/* Undo / redo / clear */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button onClick={undo} disabled={!canUndo} className="p-2 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 shrink-0">
                      <Undo2 className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Undo (⌘Z)</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button onClick={redo} disabled={!canRedo} className="p-2 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 shrink-0">
                      <Redo2 className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Redo (⌘Y)</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button onClick={clearPage} className="p-2 rounded text-slate-500 hover:bg-red-50 hover:text-red-600 shrink-0">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Clear page</TooltipContent>
                </Tooltip>

                <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

                {/* Item link */}
                <select
                  value={linkedItemId ?? ""}
                  onChange={(e) => setLinkedItemId(e.target.value ? Number(e.target.value) : null)}
                  className="text-[11px] border border-slate-200 rounded px-1.5 py-1 text-slate-600 max-w-28 shrink-0"
                  title="Link to project item"
                >
                  <option value="">No link</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.refNumber ? `${item.refNumber} — ` : ""}{item.title}
                    </option>
                  ))}
                </select>

                <div className="ml-auto flex items-center gap-1 shrink-0 pl-2">
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={saveDocument} disabled={saving}>
                    {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                    Save
                  </Button>
                  <Button size="sm" className="h-8 text-xs gap-1 bg-red-700 hover:bg-red-800 text-white" onClick={exportToPDF} disabled={exporting}>
                    {exporting ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
                    <span className="hidden sm:inline">Export PDF</span>
                    <span className="sm:hidden">PDF</span>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ── Canvas — always in DOM so Fabric initialises on mount ───── */}
          <div
            ref={containerRef}
            className={`bg-slate-300 flex items-start justify-center p-4 ${activeDoc ? "flex-1 overflow-auto" : "hidden"}`}
          >
            <div className="shadow-2xl rounded-sm">
              <canvas ref={canvasRef} style={{ touchAction: "none" }} />
            </div>
          </div>

          {/* ── Page navigation (multi-page PDFs) ──────────────────────── */}
          {activeDoc && activeDoc.fileType === "pdf" && activeDoc.pageCount > 1 && (
            <div className="h-10 border-t border-slate-200 bg-white flex items-center justify-center gap-4 shrink-0">
              <button
                onClick={() => changePage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs text-slate-600 font-medium">
                Page {currentPage} of {activeDoc.pageCount}
              </span>
              <button
                onClick={() => changePage(currentPage + 1)}
                disabled={currentPage >= activeDoc.pageCount}
                className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* ── Empty state (no doc selected) ──────────────────────────── */}
          {!activeDoc && (
            <div className="flex-1 flex items-center justify-center bg-slate-50">
              <div className="text-center max-w-sm px-6">
                <PenLine className="h-16 w-16 mx-auto text-slate-200 mb-5" />
                <h3 className="text-lg font-semibold text-slate-700 mb-2">Annotation Tool</h3>
                <p className="text-sm text-slate-500 mb-6">
                  Upload a PDF or image to annotate, or start with a blank A4 canvas.
                  Sketches can be linked to any project, quote, or enquiry.
                </p>
                <div className="flex gap-3 justify-center">
                  <Button variant="outline" onClick={handleNewBlank} className="gap-2">
                    <FilePlus className="h-4 w-4" />
                    Blank Canvas
                  </Button>
                  <label className="cursor-pointer">
                    <div className="flex items-center gap-2 px-4 py-2 rounded-md bg-red-700 hover:bg-red-800 text-white text-sm font-medium transition-colors">
                      {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      Upload File
                    </div>
                    <input
                      type="file"
                      className="hidden"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
                      onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                      disabled={uploading}
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-400 mt-5">
                  Supports PDF (multi-page), PNG, JPG · Scroll to zoom · Alt+drag to pan
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
