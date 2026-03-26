"use client";

import NextImage from "next/image";
import { useState, useRef, useCallback, useEffect } from "react";
import {
  detectCellRegions,
  getCellBounds,
  GRID_COLS,
  GRID_ROWS,
  GRID_SIZE,
  type CellRegion,
} from "@/lib/crop-grid";

const HANDLE_SIZE = 10; // handle pixel size on canvas
const DEFAULT_DISPLAY_SIZE = 700;

interface CropResult extends CellRegion {
  imageData: string;
}

type AppState = "idle" | "preview" | "cropping" | "done";

// ─── Canvas drawing ────────────────────────────────────────────────────────────

function drawImageCanvas(
  canvas: HTMLCanvasElement,
  container: HTMLDivElement,
  img: HTMLImageElement,
  cells: CellRegion[],
  selectedCell: number | null,
  scale: number
) {
  const ctx = canvas.getContext("2d")!;

  // Checkerboard
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const index = r * GRID_COLS + c;
      const { left, top, right, bottom } = getCellBounds(index, GRID_SIZE, GRID_SIZE);
      ctx.fillStyle = (r + c) % 2 === 0 ? "#2a2a2a" : "#222222";
      ctx.fillRect(left * scale, top * scale, (right - left) * scale, (bottom - top) * scale);
    }
  }

  // Image
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID_COLS; i++) {
    const x = Math.round((i * GRID_SIZE * scale) / GRID_COLS);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let i = 1; i < GRID_ROWS; i++) {
    const y = Math.round((i * GRID_SIZE * scale) / GRID_ROWS);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Orange crop outlines
  cells.forEach((cell) => {
    if (!cell.hasContent) return;
    const isSelected = cell.index === selectedCell;
    ctx.strokeStyle = isSelected ? "#fb923c" : "#f97316";
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.setLineDash(isSelected ? [] : []);
    ctx.strokeRect(
      cell.cropX * scale,
      cell.cropY * scale,
      cell.cropW * scale,
      cell.cropH * scale
    );
    ctx.setLineDash([]);
  });

  // Outer border
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, canvas.width - 1.5, canvas.height - 1.5);
}

// ─── Cell preview renderer ──────────────────────────────────────────────────────

function renderCellPreview(
  container: HTMLDivElement,
  img: HTMLImageElement,
  cell: CellRegion
) {
  container.innerHTML = "";

  const MAX = 140;
  const scale = Math.min(MAX / cell.cropW, MAX / cell.cropH, 1);
  const w = Math.round(cell.cropW * scale);
  const h = Math.round(cell.cropH * scale);

  container.style.width = `${w}px`;
  container.style.height = `${h}px`;
  container.style.position = "relative";
  container.style.display = "flex";
  container.style.alignItems = "center";
  container.style.justifyContent = "center";
  container.style.borderRadius = "8px";
  container.style.overflow = "hidden";
  container.style.backgroundImage = `
    linear-gradient(45deg, #1e1e1e 25%, transparent 25%),
    linear-gradient(-45deg, #1e1e1e 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #1e1e1e 75%),
    linear-gradient(-45deg, transparent 75%, #1e1e1e 75%)
  `;
  container.style.backgroundSize = "12px 12px";
  container.style.backgroundPosition = "0 0, 0 6px, 6px -6px, -6px 0px";
  container.style.backgroundColor = "#161616";
  container.style.flexShrink = "0";

  if (!cell.hasContent) {
    const placeholder = document.createElement("div");
    placeholder.style.cssText = `
      display: flex; flex-direction: column; align-items: center; gap: 6px;
      opacity: 0.35; pointer-events: none;
    `;
    placeholder.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2"/>
        <line x1="9" y1="3" x2="9" y2="21"/>
        <line x1="15" y1="3" x2="15" y2="21"/>
        <line x1="3" y1="9" x2="21" y2="9"/>
        <line x1="3" y1="15" x2="21" y2="15"/>
      </svg>
    `;
    container.appendChild(placeholder);
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, cell.cropX, cell.cropY, cell.cropW, cell.cropH, 0, 0, w, h);
  container.appendChild(canvas);

  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  const badge = document.createElement("div");
  badge.style.cssText = `
    position: absolute; top: 5px; left: 5px;
    width: 20px; height: 20px; border-radius: 5px;
    background: rgba(249,115,22,0.92);
    display: flex; align-items: center; justify-content: center;
    font-size: 10px; font-weight: 700; color: white;
    flex-shrink: 0;
  `;
  badge.textContent = String(cell.index + 1);
  container.appendChild(badge);

  const label = document.createElement("div");
  label.style.cssText = `
    position: absolute; bottom: 4px; right: 5px;
    font-size: 9px; color: rgba(255,255,255,0.55);
    background: rgba(0,0,0,0.45);
    padding: 1px 5px; border-radius: 4px;
    font-family: monospace;
  `;
  label.textContent = `${cell.cropW}×${cell.cropH}`;
  container.appendChild(label);
}

// ─── Image region analysis ────────────────────────────────────────────────────

function analyzeImageRegions(imageDataUrl: string): Promise<CellRegion[]> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const offscreen = document.createElement("canvas");
      offscreen.width = GRID_SIZE;
      offscreen.height = GRID_SIZE;
      const ctx = offscreen.getContext("2d")!;
      ctx.clearRect(0, 0, GRID_SIZE, GRID_SIZE);
      ctx.drawImage(img, 0, 0, GRID_SIZE, GRID_SIZE);
      const pixelData = ctx.getImageData(0, 0, GRID_SIZE, GRID_SIZE);
      resolve(detectCellRegions(pixelData.data, GRID_SIZE, GRID_SIZE));
    };
    img.src = imageDataUrl;
  });
}

// ─── Drag handle type ─────────────────────────────────────────────────────────

type HandleType = "nw" | "n" | "ne" | "w" | "e" | "sw" | "s" | "se";

// ─── Main component ───────────────────────────────────────────────────────────

export default function Home() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewCells, setPreviewCells] = useState<CellRegion[]>([]);
  const [results, setResults] = useState<CropResult[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);

  // Drag state
  const dragRef = useRef<{
    cellIndex: number;
    handle: HandleType;
    startMouseX: number;
    startMouseY: number;
    startCropX: number;
    startCropY: number;
    startCropW: number;
    startCropH: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const cellsContainerRef = useRef<HTMLDivElement>(null);
  const [canvasMetrics, setCanvasMetrics] = useState({
    displaySize: DEFAULT_DISPLAY_SIZE,
    scale: DEFAULT_DISPLAY_SIZE / GRID_SIZE,
  });

  const updateCanvasMetrics = useCallback(() => {
    const container = previewContainerRef.current;
    if (!container) {
      setCanvasMetrics({
        displaySize: DEFAULT_DISPLAY_SIZE,
        scale: DEFAULT_DISPLAY_SIZE / GRID_SIZE,
      });
      return;
    }

    const rect = container.getBoundingClientRect();
    const containerTop = rect.top;
    const availableH = window.innerHeight - containerTop - 240;
    const displaySize = Math.min(window.innerWidth - 80, availableH, 900);
    setCanvasMetrics((current) => {
      if (current.displaySize === displaySize) {
        return current;
      }

      return { displaySize, scale: displaySize / GRID_SIZE };
    });
  }, []);

  useEffect(() => {
    updateCanvasMetrics();

    window.addEventListener("resize", updateCanvasMetrics);
    return () => {
      window.removeEventListener("resize", updateCanvasMetrics);
    };
  }, [updateCanvasMetrics]);

  useEffect(() => {
    if (appState === "preview" || appState === "cropping" || appState === "done") {
      updateCanvasMetrics();
    }
  }, [appState, imageDataUrl, previewCells.length, results.length, updateCanvasMetrics]);

  // Redraw image canvas
  const redrawImage = useCallback(() => {
    const canvas = canvasRef.current;
    const container = previewContainerRef.current;
    if (!canvas || !container || !imageDataUrl) return;

    const { displaySize, scale } = canvasMetrics;
    canvas.width = displaySize;
    canvas.height = displaySize;
    canvas.style.width = `${displaySize}px`;
    canvas.style.height = `${displaySize}px`;
    canvas.style.display = "block";

    const cells = appState === "done" ? results : previewCells;
    const img = new window.Image();
    img.onload = () => {
      requestAnimationFrame(() => {
        drawImageCanvas(canvas, container, img, cells, selectedCell, scale);
      });
    };
    img.src = imageDataUrl;
  }, [imageDataUrl, appState, previewCells, results, selectedCell, canvasMetrics]);

  // Render individual cell previews
  const renderCellPreviews = useCallback(() => {
    const container = cellsContainerRef.current;
    if (!container || !imageDataUrl) return;

    const cells = appState === "done" ? results : previewCells;
    if (cells.length === 0) return;

    const img = new window.Image();
    img.onload = () => {
      requestAnimationFrame(() => {
        const divs = container.querySelectorAll<HTMLDivElement>("[data-cell]");
        cells.forEach((cell, i) => {
          const div = divs[i];
          if (div) renderCellPreview(div, img, cell);
        });
      });
    };
    img.src = imageDataUrl;
  }, [imageDataUrl, previewCells, results, appState]);

  useEffect(() => {
    redrawImage();
  }, [redrawImage]);

  useEffect(() => {
    if (!imageDataUrl || (previewCells.length === 0 && results.length === 0)) {
      return;
    }

    renderCellPreviews();
  }, [imageDataUrl, previewCells.length, results.length, renderCellPreviews]);

  // Handle file
  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("请上传 PNG、JPG 或 WebP 格式的图片");
      return;
    }
    setError(null);
    setImageFile(file);
    setPreviewCells([]);
    setResults([]);
    setSelectedCell(null);
    setIsAnalyzing(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const url = e.target?.result as string;
      setImageDataUrl(url);

      const img = new window.Image();
      img.onload = async () => {
        setAppState("preview");
        setIsAnalyzing(true);
        const cells = await analyzeImageRegions(url);
        setPreviewCells(cells);
        setIsAnalyzing(false);
        requestAnimationFrame(() => redrawImage());
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  }, [redrawImage]);

  const handleCrop = async () => {
    if (!imageFile || previewCells.length === 0) return;
    setAppState("cropping");
    setError(null);

    const formData = new FormData();
    formData.append("image", imageFile);
    // Send current (possibly adjusted) crop coordinates to API
    formData.append("cropData", JSON.stringify(previewCells));

    try {
      const res = await fetch("/api/crop", { method: "POST", body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "请求失败" }));
        throw new Error(err.error || "裁切失败");
      }
      const data = await res.json();
      setResults(data.cells);
      setAppState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "裁切失败，请重试");
      setAppState("preview");
    }
  };

  const handleReset = () => {
    setAppState("idle");
    setImageDataUrl(null);
    setImageFile(null);
    setPreviewCells([]);
    setResults([]);
    setError(null);
    setSelectedCell(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const downloadImage = (data: string, name: string) => {
    const link = document.createElement("a");
    link.href = data;
    link.download = name;
    link.click();
  };

  const downloadAll = async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    results.forEach((cell) => {
      if (cell.hasContent && cell.imageData) {
        const base64 = cell.imageData.split(",")[1];
        zip.file(`emoji-${String(cell.index + 1).padStart(2, "0")}.png`, base64, { base64: true });
      }
    });
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "emoji-crops.zip";
    link.click();
    URL.revokeObjectURL(url);
  };

  // ─── Drag handlers ──────────────────────────────────────────────────────────

  const getCanvasRect = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return canvas.getBoundingClientRect();
  }, []);

  const clampCrop = (cropX: number, cropY: number, cropW: number, cropH: number) => {
    const x = Math.max(0, cropX);
    const y = Math.max(0, cropY);
    const r = Math.min(GRID_SIZE, cropX + cropW);
    const b = Math.min(GRID_SIZE, cropY + cropH);
    return {
      cropX: x,
      cropY: y,
      cropW: Math.max(1, r - x),
      cropH: Math.max(1, b - y),
    };
  };

  const onHandleMouseDown = useCallback((e: React.MouseEvent, cellIndex: number, handle: HandleType) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedCell(cellIndex);

    const cell = previewCells[cellIndex];
    if (!cell || !cell.hasContent) return;

    const canvasRect = getCanvasRect();
    if (!canvasRect) return;

    dragRef.current = {
      cellIndex,
      handle,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startCropX: cell.cropX,
      startCropY: cell.cropY,
      startCropW: cell.cropW,
      startCropH: cell.cropH,
    };
  }, [previewCells, getCanvasRect]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      const canvasRect = getCanvasRect();
      if (!canvasRect) return;

      const { scale } = canvasMetrics;

      const dx = (e.clientX - drag.startMouseX) / scale;
      const dy = (e.clientY - drag.startMouseY) / scale;

      let { startCropX: cropX, startCropY: cropY, startCropW: cropW, startCropH: cropH } = drag;
      const { handle } = drag;

      switch (handle) {
        case "se":
          cropW = Math.max(1, drag.startCropW + dx);
          cropH = Math.max(1, drag.startCropH + dy);
          break;
        case "sw":
          cropX = drag.startCropX + dx;
          cropW = Math.max(1, drag.startCropW - dx);
          cropH = Math.max(1, drag.startCropH + dy);
          break;
        case "ne":
          cropW = Math.max(1, drag.startCropW + dx);
          cropY = drag.startCropY + dy;
          cropH = Math.max(1, drag.startCropH - dy);
          break;
        case "nw":
          cropX = drag.startCropX + dx;
          cropY = drag.startCropY + dy;
          cropW = Math.max(1, drag.startCropW - dx);
          cropH = Math.max(1, drag.startCropH - dy);
          break;
        case "n":
          cropY = drag.startCropY + dy;
          cropH = Math.max(1, drag.startCropH - dy);
          break;
        case "s":
          cropH = Math.max(1, drag.startCropH + dy);
          break;
        case "e":
          cropW = Math.max(1, drag.startCropW + dx);
          break;
        case "w":
          cropX = drag.startCropX + dx;
          cropW = Math.max(1, drag.startCropW - dx);
          break;
      }

      const clamped = clampCrop(cropX, cropY, cropW, cropH);
      const finalX = clamped.cropX;
      const finalY = clamped.cropY;
      const finalR = clamped.cropX + clamped.cropW;
      const finalB = clamped.cropY + clamped.cropH;

      const updated = previewCells.map((c) =>
        c.index === drag.cellIndex
          ? { ...c, cropX: finalX, cropY: finalY, cropW: Math.max(1, finalR - finalX), cropH: Math.max(1, finalB - finalY) }
          : c
      );

      setPreviewCells(updated);
    };

    const onMouseUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        // Redraw canvas and cell previews after drag
        setTimeout(() => {
          redrawImage();
          renderCellPreviews();
        }, 0);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [previewCells, getCanvasRect, redrawImage, renderCellPreviews, canvasMetrics]);

  // ─── Compute handle positions ───────────────────────────────────────────────

  const activePreview = previewCells.filter((c) => c.hasContent);
  const activeResults = results.filter((r) => r.hasContent);
  const displayCells = appState === "done" ? results : previewCells;
  const { scale } = canvasMetrics;

  // Handle positions in display-pixel space
  const handlePositions = displayCells.flatMap((cell) => {
    if (!cell.hasContent) return [];
    const px = cell.cropX * scale;
    const py = cell.cropY * scale;
    const pw = cell.cropW * scale;
    const ph = cell.cropH * scale;
    const hs = HANDLE_SIZE;
    return [
      { cellIndex: cell.index, handle: "nw" as HandleType, x: px - hs / 2, y: py - hs / 2 },
      { cellIndex: cell.index, handle: "n"  as HandleType, x: px + pw / 2 - hs / 2, y: py - hs / 2 },
      { cellIndex: cell.index, handle: "ne" as HandleType, x: px + pw - hs / 2, y: py - hs / 2 },
      { cellIndex: cell.index, handle: "w"  as HandleType, x: px - hs / 2, y: py + ph / 2 - hs / 2 },
      { cellIndex: cell.index, handle: "e"  as HandleType, x: px + pw - hs / 2, y: py + ph / 2 - hs / 2 },
      { cellIndex: cell.index, handle: "sw" as HandleType, x: px - hs / 2, y: py + ph - hs / 2 },
      { cellIndex: cell.index, handle: "s"  as HandleType, x: px + pw / 2 - hs / 2, y: py + ph - hs / 2 },
      { cellIndex: cell.index, handle: "se" as HandleType, x: px + pw - hs / 2, y: py + ph - hs / 2 },
    ];
  });

  const getHandleCursor = (h: HandleType) => {
    const map: Record<HandleType, string> = {
      nw: "nw-resize", se: "nw-resize",
      ne: "ne-resize", sw: "ne-resize",
      n: "n-resize", s: "n-resize",
      e: "e-resize", w: "e-resize",
    };
    return map[h];
  };

  const handleColor = (cellIndex: number) =>
    cellIndex === selectedCell ? "#fb923c" : "#f97316";

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-base)",
        backgroundImage: `
          radial-gradient(ellipse at 20% 0%, rgba(249,115,22,0.04) 0%, transparent 50%),
          radial-gradient(ellipse at 80% 100%, rgba(139,92,246,0.04) 0%, transparent 50%)
        `,
      }}
    >
      {/* Header */}
      <header
        className="animate-fade-in"
        style={{
          padding: "24px 40px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "var(--accent)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="white" strokeWidth="2" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="white" strokeWidth="2" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="white" strokeWidth="2" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" stroke="white" strokeWidth="2" />
            </svg>
          </div>
          <div>
            <h1
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: "var(--text-primary)",
                letterSpacing: "-0.02em",
                fontFamily: "var(--font-fraunces), serif",
              }}
            >
              九宫格裁切器
            </h1>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>1024 × 1024 透明背景 PNG</p>
          </div>
        </div>
        {appState !== "idle" && (
          <button className="btn-secondary" onClick={handleReset}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            重新上传
          </button>
        )}
      </header>

      {/* Main */}
      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "40px 24px",
          gap: 32,
        }}
      >
        {/* Idle: Upload zone */}
        {appState === "idle" && (
          <div className="animate-slide-up" style={{ width: "100%", maxWidth: 560 }}>
            <div style={{ textAlign: "center", marginBottom: 36 }}>
              <h2
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  letterSpacing: "-0.03em",
                  marginBottom: 10,
                  fontFamily: "var(--font-fraunces), serif",
                }}
              >
                裁切你的{" "}
                <span className="text-gradient">九宫格</span> 表情包
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: 15 }}>
                上传 1024 × 1024 透明背景 PNG，自动检测并预览每一格内容区域
              </p>
            </div>

            <div
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                const f = e.dataTransfer.files[0];
                if (f) handleFile(f);
              }}
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `2px dashed ${isDragOver ? "var(--accent)" : "var(--border-default)"}`,
                borderRadius: 20,
                padding: "60px 32px",
                textAlign: "center",
                cursor: "pointer",
                background: isDragOver ? "var(--cell-active)" : "var(--bg-surface)",
                transition: "all 0.2s ease",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {isDragOver && (
                <div
                  style={{
                    position: "absolute", inset: 0,
                    background: "radial-gradient(circle at center, var(--accent-dim) 0%, transparent 70%)",
                    pointerEvents: "none",
                  }}
                />
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 16,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-default)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 20px",
                }}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17,8 12,3 7,8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>
              <p style={{ fontSize: 16, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>
                {isDragOver ? "释放以上传" : "点击上传或拖拽图片"}
              </p>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                支持 PNG、JPG、WebP，建议 1024 × 1024 px
              </p>
              <div
                style={{
                  marginTop: 24,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 20,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 8px)", gap: 2 }}>
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div
                      key={i}
                      style={{
                        width: 8, height: 8, borderRadius: 2,
                        background: i % 2 === 0 ? "var(--text-muted)" : "var(--text-secondary)",
                        opacity: 0.6,
                      }}
                    />
                  ))}
                </div>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>3 × 3 九宫格</span>
              </div>
            </div>

            {error && (
              <p style={{
                marginTop: 16, padding: "10px 16px", borderRadius: 8,
                background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
                color: "var(--danger)", fontSize: 13, textAlign: "center",
              }}>
                {error}
              </p>
            )}
          </div>
        )}

        {/* Preview / Cropping / Done */}
        {(appState === "preview" || appState === "cropping" || appState === "done") && (
          <div
            className="animate-fade-in-scale"
            style={{ width: "100%", maxWidth: 1100, display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}
          >
            {/* 1. Original image + grid */}
            <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 8, height: 8, borderRadius: 2,
                    background: "var(--accent)",
                  }}
                />
                <span style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>
                  原图预览
                </span>
                {displayCells.length > 0 && (
                  <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-elevated)", padding: "2px 8px", borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                    橙色线 = 待裁切区域
                  </span>
                )}
                {appState === "preview" && (
                  <span style={{ fontSize: 11, color: "var(--accent)", background: "var(--accent-dim)", padding: "2px 8px", borderRadius: 10 }}>
                    拖动边角调整区域
                  </span>
                )}
              </div>

              <div
                ref={previewContainerRef}
                style={{
                  borderRadius: 14,
                  overflow: "hidden",
                  border: "1px solid var(--border-default)",
                  boxShadow: "0 0 0 1px rgba(255,255,255,0.03), 0 20px 50px rgba(0,0,0,0.5)",
                  display: "flex",
                  justifyContent: "center",
                  position: "relative",
                }}
              >
                <canvas
                  ref={canvasRef}
                  style={{ display: "block" }}
                  onClick={(e) => {
                    // Deselect on canvas click
                    const rect = canvasRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    const x = e.clientX - rect.left;
                    const y = e.clientY - rect.top;
                    // Check if click is inside any cell
                    let hit = false;
                    displayCells.forEach((cell) => {
                      if (!cell.hasContent) return;
                      const px = cell.cropX * scale;
                      const py = cell.cropY * scale;
                      const pw = cell.cropW * scale;
                      const ph = cell.cropH * scale;
                      if (x >= px && x <= px + pw && y >= py && y <= py + ph) {
                        setSelectedCell(cell.index);
                        hit = true;
                      }
                    });
                    if (!hit) setSelectedCell(null);
                  }}
                />

                {/* Handle overlay — only in preview state */}
                {appState === "preview" && (
                  <div
                    ref={canvasWrapperRef}
                    style={{
                      position: "absolute",
                      inset: 0,
                      pointerEvents: "none",
                    }}
                  >
                    {handlePositions.map(({ cellIndex, handle, x, y }) => (
                      <div
                        key={`${cellIndex}-${handle}`}
                        onMouseDown={(e) => onHandleMouseDown(e, cellIndex, handle)}
                        style={{
                          position: "absolute",
                          left: x,
                          top: y,
                          width: HANDLE_SIZE,
                          height: HANDLE_SIZE,
                          background: handleColor(cellIndex),
                          border: "2px solid rgba(255,255,255,0.9)",
                          borderRadius: handle === "n" || handle === "s" ? "50%" : handle === "w" || handle === "e" ? "50%" : "3px",
                          cursor: getHandleCursor(handle),
                          pointerEvents: "all",
                          boxShadow: "0 1px 4px rgba(0,0,0,0.5)",
                          transition: "transform 0.1s ease",
                          zIndex: cellIndex === selectedCell ? 10 : 5,
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLDivElement).style.transform = "scale(1.3)";
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLDivElement).style.transform = "scale(1)";
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Selected cell info */}
              {appState === "preview" && selectedCell !== null && previewCells[selectedCell]?.hasContent && (
                <div style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: "6px 14px", borderRadius: 12,
                  background: "var(--bg-elevated)", border: "1px solid var(--border-default)",
                  fontSize: 12, color: "var(--text-secondary)",
                }}>
                  <span style={{ color: "var(--accent)", fontWeight: 600 }}>#{selectedCell + 1}</span>
                  <span>
                    {previewCells[selectedCell].cropW} × {previewCells[selectedCell].cropH} px
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>
                    ({previewCells[selectedCell].cropX}, {previewCells[selectedCell].cropY})
                  </span>
                  <button
                    onClick={() => setSelectedCell(null)}
                    style={{
                      background: "none", border: "none", color: "var(--text-muted)",
                      cursor: "pointer", fontSize: 16, lineHeight: 1, padding: "0 0 0 4px",
                    }}
                  >
                    ×
                  </button>
                </div>
              )}
            </div>

            {/* 2. Crop region previews */}
            {displayCells.length > 0 && (
              <div
                className="animate-slide-up"
                style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2">
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                  <span style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>
                    裁切预览
                  </span>
                  <span style={{
                    fontSize: 11, color: "var(--accent)",
                    background: "var(--accent-dim)", padding: "2px 8px",
                    borderRadius: 10,
                  }}>
                    {activePreview.length > 0 ? activePreview.length : activeResults.filter(c => c.hasContent).length} 个表情包
                  </span>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    gap: 10,
                    width: "100%",
                    maxWidth: 640,
                    overflowX: "auto",
                    paddingBottom: 4,
                  }}
                >
                  {displayCells.map((cell, idx) => (
                    <div key={idx} data-cell={idx} />
                  ))}
                </div>
              </div>
            )}

            {/* Loading overlay */}
            {(appState === "cropping" || isAnalyzing) && (
              <div
                style={{
                  position: "absolute", inset: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: "rgba(12,10,20,0.75)", backdropFilter: "blur(4px)",
                  borderRadius: 14,
                  zIndex: 20,
                }}
              >
                <div style={{ textAlign: "center" }}>
                  <div className="animate-spin" style={{
                    width: 36, height: 36,
                    border: "3px solid var(--border-default)",
                    borderTopColor: "var(--accent)",
                    borderRadius: "50%",
                    margin: "0 auto 12px",
                  }} />
                  <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                    {isAnalyzing ? "正在分析内容区域..." : "正在裁切中..."}
                  </p>
                </div>
              </div>
            )}

            {/* Status + Crop button */}
            {appState === "preview" && !isAnalyzing && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "8px 16px", borderRadius: 20,
                    background: "var(--bg-surface)", border: "1px solid var(--border-subtle)",
                    fontSize: 13, color: "var(--text-secondary)",
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.5">
                    <polyline points="20,6 9,17 4,12" />
                  </svg>
                  检测到 <strong style={{ color: "var(--accent)" }}>{activePreview.length}</strong> 个表情包，确认无误后点击裁切
                </div>
                <button className="btn-primary" onClick={handleCrop} style={{ minWidth: 160 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                  裁切 {activePreview.length > 0 ? `(${activePreview.length})` : ""}
                </button>
              </div>
            )}

            {error && (
              <p style={{
                padding: "10px 16px", borderRadius: 8,
                background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
                color: "var(--danger)", fontSize: 13,
              }}>
                {error}
              </p>
            )}
          </div>
        )}

        {/* Results */}
        {appState === "done" && results.length > 0 && (
          <div className="animate-slide-up" style={{ width: "100%", maxWidth: 1100 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
              <div>
                <h3 style={{
                  fontSize: 18, fontWeight: 700, color: "var(--text-primary)",
                  marginBottom: 4, fontFamily: "var(--font-fraunces), serif",
                }}>
                  裁切完成
                </h3>
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  共 {activeResults.length} 个表情包 · 点击图片下载单个 · 打包下载全部
                </p>
              </div>
              <button className="btn-primary" onClick={downloadAll}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7,10 12,15 17,10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                打包下载 ({activeResults.length})
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
              {results.map((cell, idx) =>
                cell.hasContent ? (
                  <div
                    key={idx}
                    className={`animate-fade-in stagger-${(idx % 9) + 1}`}
                    style={{
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 14,
                      overflow: "hidden",
                      transition: "all 0.2s ease",
                      cursor: "pointer",
                    }}
                    onClick={() => downloadImage(cell.imageData, `emoji-${String(idx + 1).padStart(2, "0")}.png`)}
                    onMouseEnter={(e) => {
                      const el = e.currentTarget as HTMLDivElement;
                      el.style.borderColor = "var(--accent)";
                      el.style.transform = "translateY(-2px)";
                      el.style.boxShadow = "0 8px 24px rgba(249,115,22,0.15)";
                    }}
                    onMouseLeave={(e) => {
                      const el = e.currentTarget as HTMLDivElement;
                      el.style.borderColor = "var(--border-subtle)";
                      el.style.transform = "translateY(0)";
                      el.style.boxShadow = "none";
                    }}
                  >
                    <div
                      style={{
                        aspectRatio: "1",
                        backgroundImage: `
                          linear-gradient(45deg, #1e1e1e 25%, transparent 25%),
                          linear-gradient(-45deg, #1e1e1e 25%, transparent 25%),
                          linear-gradient(45deg, transparent 75%, #1e1e1e 75%),
                          linear-gradient(-45deg, transparent 75%, #1e1e1e 75%)
                        `,
                        backgroundSize: "16px 16px",
                        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                        backgroundColor: "#161616",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 16,
                        position: "relative",
                      }}
                    >
                      <NextImage
                        src={cell.imageData}
                        alt={`Emoji ${idx + 1}`}
                        width={cell.cropW}
                        height={cell.cropH}
                        unoptimized
                        sizes="(max-width: 768px) 42vw, 180px"
                        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                        draggable={false}
                      />
                      <div style={{
                        position: "absolute", top: 8, left: 8,
                        width: 24, height: 24, borderRadius: 6,
                        background: "rgba(249,115,22,0.9)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 11, fontWeight: 700, color: "white",
                      }}>
                        {idx + 1}
                      </div>
                      <div
                        style={{
                          position: "absolute", inset: 0,
                          background: "rgba(0,0,0,0.5)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          opacity: 0, transition: "opacity 0.2s ease",
                        }}
                        className="download-overlay"
                      >
                        <div style={{
                          display: "flex", alignItems: "center", gap: 6,
                          padding: "8px 16px", borderRadius: 8,
                          background: "var(--accent)", fontSize: 13, fontWeight: 600, color: "white",
                        }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7,10 12,15 17,10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          下载
                        </div>
                      </div>
                    </div>
                    <div style={{
                      padding: "10px 12px",
                      borderTop: "1px solid var(--border-subtle)",
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                    }}>
                      <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}>#{idx + 1}</span>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {cell.cropW} × {cell.cropH}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    key={idx}
                    className={`animate-fade-in stagger-${(idx % 9) + 1}`}
                    style={{
                      background: "var(--bg-surface)",
                      border: "1px dashed var(--border-subtle)",
                      borderRadius: 14,
                      aspectRatio: "1",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      opacity: 0.4,
                    }}
                  >
                    <div style={{
                      width: 32, height: 32, borderRadius: 8,
                      background: "var(--bg-elevated)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <line x1="9" y1="3" x2="9" y2="21" />
                        <line x1="15" y1="3" x2="15" y2="21" />
                        <line x1="3" y1="9" x2="21" y2="9" />
                        <line x1="3" y1="15" x2="21" y2="15" />
                      </svg>
                    </div>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>#{idx + 1} 无内容</span>
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </main>

      <footer style={{
        padding: "20px 40px",
        borderTop: "1px solid var(--border-subtle)",
        textAlign: "center",
        fontSize: 12,
        color: "var(--text-muted)",
      }}>
        九宫格裁切器 · 图片处理在本地完成，仅上传图片用于裁切
      </footer>

      <style>{`
        div:hover > .download-overlay { opacity: 1 !important; }
      `}</style>
    </div>
  );
}
