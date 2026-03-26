"use client";

import NextImage from "next/image";
import { useState, useRef, useCallback, useEffect } from "react";
import {
  DEFAULT_GRID_SIZE,
  detectCellRegions,
  getCellBounds,
  SUPPORTED_GRID_SIZES,
  type CellRegion,
  type GridMode,
  type SupportedGridSize,
} from "@/lib/crop-grid";

const DEFAULT_DISPLAY_SIZE = 700;

interface CropResult extends CellRegion {
  imageData: string;
}

interface ImageDimensions {
  width: number;
  height: number;
}

type AppState = "idle" | "preview" | "cropping" | "done";

function getGridModeLabel(mode: GridMode) {
  return mode === "auto" ? "自动" : `${mode} × ${mode}`;
}

function GridModeSelector({
  value,
  onChange,
}: {
  value: GridMode;
  onChange: (mode: GridMode) => void;
}) {
  const options: GridMode[] = ["auto", ...SUPPORTED_GRID_SIZES];

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: 6,
        borderRadius: 14,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-subtle)",
        flexWrap: "wrap",
      }}
    >
      {options.map((option) => {
        const active = option === value;

        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            style={{
              padding: "8px 12px",
              borderRadius: 10,
              border: "none",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: active ? 700 : 500,
              background: active ? "var(--accent)" : "transparent",
              color: active ? "white" : "var(--text-secondary)",
              transition: "all 0.2s ease",
            }}
          >
            {getGridModeLabel(option)}
          </button>
        );
      })}
    </div>
  );
}

// ─── Canvas drawing ────────────────────────────────────────────────────────────

function drawImageCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  cells: CellRegion[],
  gridSize: SupportedGridSize,
  imageDimensions: ImageDimensions,
  scale: number
) {
  const ctx = canvas.getContext("2d")!;
  const { width: imageWidth, height: imageHeight } = imageDimensions;

  // Checkerboard
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const index = r * gridSize + c;
      const { left, top, right, bottom } = getCellBounds(index, imageWidth, imageHeight, gridSize);
      ctx.fillStyle = (r + c) % 2 === 0 ? "#2a2a2a" : "#222222";
      ctx.fillRect(left * scale, top * scale, (right - left) * scale, (bottom - top) * scale);
    }
  }

  // Image
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1;
  for (let i = 1; i < gridSize; i++) {
    const x = Math.round((i * imageWidth * scale) / gridSize);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let i = 1; i < gridSize; i++) {
    const y = Math.round((i * imageHeight * scale) / gridSize);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Orange crop outlines
  cells.forEach((cell) => {
    if (!cell.hasContent) return;
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      cell.cropX * scale,
      cell.cropY * scale,
      cell.cropW * scale,
      cell.cropH * scale
    );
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

function analyzeImageRegions(
  imageDataUrl: string,
  gridMode: GridMode
): Promise<{ cells: CellRegion[]; gridSize: SupportedGridSize; imageDimensions: ImageDimensions }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      const offscreen = document.createElement("canvas");
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext("2d")!;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const pixelData = ctx.getImageData(0, 0, width, height);
      const detection = detectCellRegions(pixelData.data, width, height, gridMode);

      resolve({
        cells: detection.cells,
        gridSize: detection.gridSize,
        imageDimensions: { width, height },
      });
    };
    img.src = imageDataUrl;
  });
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Home() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [gridMode, setGridMode] = useState<GridMode>("auto");
  const [resolvedGridSize, setResolvedGridSize] = useState<SupportedGridSize>(DEFAULT_GRID_SIZE);
  const [imageDimensions, setImageDimensions] = useState<ImageDimensions | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewCells, setPreviewCells] = useState<CellRegion[]>([]);
  const [results, setResults] = useState<CropResult[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const cellsContainerRef = useRef<HTMLDivElement>(null);
  const analysisRequestRef = useRef(0);
  const [canvasMetrics, setCanvasMetrics] = useState({
    displayWidth: DEFAULT_DISPLAY_SIZE,
    displayHeight: DEFAULT_DISPLAY_SIZE,
    scale: 1,
  });

  const updateCanvasMetrics = useCallback(() => {
    const container = previewContainerRef.current;
    if (!container || !imageDimensions) {
      setCanvasMetrics({
        displayWidth: DEFAULT_DISPLAY_SIZE,
        displayHeight: DEFAULT_DISPLAY_SIZE,
        scale: 1,
      });
      return;
    }

    const rect = container.getBoundingClientRect();
    const containerTop = rect.top;
    const availableWidth = Math.max(240, Math.min(window.innerWidth - 80, 900));
    const availableHeight = Math.max(240, window.innerHeight - containerTop - 240);
    const scale = Math.min(
      availableWidth / imageDimensions.width,
      availableHeight / imageDimensions.height
    );
    const displayWidth = Math.max(1, Math.round(imageDimensions.width * scale));
    const displayHeight = Math.max(1, Math.round(imageDimensions.height * scale));

    setCanvasMetrics((current) => {
      if (
        current.displayWidth === displayWidth &&
        current.displayHeight === displayHeight
      ) {
        return current;
      }

      return { displayWidth, displayHeight, scale };
    });
  }, [imageDimensions]);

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
  }, [appState, imageDataUrl, previewCells.length, results.length, imageDimensions, updateCanvasMetrics]);

  // Redraw image canvas
  const redrawImage = useCallback(() => {
    const canvas = canvasRef.current;
    const container = previewContainerRef.current;
    if (!canvas || !container || !imageDataUrl || !imageDimensions) return;

    const { displayWidth, displayHeight, scale } = canvasMetrics;
    canvas.width = displayWidth;
    canvas.height = displayHeight;
    canvas.style.width = `${displayWidth}px`;
    canvas.style.height = `${displayHeight}px`;
    canvas.style.display = "block";

    const cells = appState === "done" ? results : previewCells;
    const img = new window.Image();
    img.onload = () => {
      requestAnimationFrame(() => {
        drawImageCanvas(canvas, img, cells, resolvedGridSize, imageDimensions, scale);
      });
    };
    img.src = imageDataUrl;
  }, [imageDataUrl, appState, previewCells, results, canvasMetrics, resolvedGridSize, imageDimensions]);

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
  const analyzeAndPreviewImage = useCallback(async (url: string, nextGridMode: GridMode) => {
    const requestId = analysisRequestRef.current + 1;
    analysisRequestRef.current = requestId;

    setIsAnalyzing(true);
    setAppState("preview");
    setResults([]);

    try {
      const { cells, gridSize, imageDimensions: nextImageDimensions } = await analyzeImageRegions(url, nextGridMode);
      if (analysisRequestRef.current !== requestId) {
        return;
      }

      setPreviewCells(cells);
      setResolvedGridSize(gridSize);
      setImageDimensions(nextImageDimensions);
      setError(null);
    } catch (error) {
      if (analysisRequestRef.current !== requestId) {
        return;
      }

      console.error("Analyze error:", error);
      setPreviewCells([]);
      setError("图片分析失败，请重试");
      setAppState("idle");
    } finally {
      if (analysisRequestRef.current === requestId) {
        setIsAnalyzing(false);
      }
    }
  }, []);

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("请上传 PNG、JPG 或 WebP 格式的图片");
      return;
    }
    setError(null);
    setImageFile(file);
    setPreviewCells([]);
    setResults([]);
    setIsAnalyzing(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const url = e.target?.result as string;
      setImageDataUrl(url);
      await analyzeAndPreviewImage(url, gridMode);
    };
    reader.readAsDataURL(file);
  }, [analyzeAndPreviewImage, gridMode]);

  const handleGridModeChange = useCallback(async (nextGridMode: GridMode) => {
    if (gridMode === nextGridMode) {
      return;
    }

    setGridMode(nextGridMode);

    if (!imageDataUrl) {
      setResolvedGridSize(nextGridMode === "auto" ? DEFAULT_GRID_SIZE : nextGridMode);
      return;
    }

    await analyzeAndPreviewImage(imageDataUrl, nextGridMode);
  }, [analyzeAndPreviewImage, gridMode, imageDataUrl]);

  const handleCrop = async () => {
    if (!imageFile || previewCells.length === 0) return;
    setAppState("cropping");
    setError(null);

    const formData = new FormData();
    formData.append("image", imageFile);
    formData.append("cropData", JSON.stringify(previewCells));
    formData.append("gridSize", String(resolvedGridSize));

    try {
      const res = await fetch("/api/crop", { method: "POST", body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "请求失败" }));
        throw new Error(err.error || "裁切失败");
      }
      const data = await res.json();
      setResults(data.cells);
      if (typeof data.gridSize === "number") {
        setResolvedGridSize(data.gridSize as SupportedGridSize);
      }
      setAppState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "裁切失败，请重试");
      setAppState("preview");
    }
  };

  const handleReset = () => {
    analysisRequestRef.current += 1;
    setAppState("idle");
    setImageDataUrl(null);
    setImageFile(null);
    setImageDimensions(null);
    setPreviewCells([]);
    setResults([]);
    setError(null);
    setResolvedGridSize(DEFAULT_GRID_SIZE);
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

  const activePreview = previewCells.filter((c) => c.hasContent);
  const activeResults = results.filter((r) => r.hasContent);
  const displayCells = appState === "done" ? results : previewCells;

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
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>任意尺寸图片 · 推荐方形透明 PNG</p>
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
                <span className="text-gradient">宫格</span> 表情包
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: 15 }}>
                保持原图坐标分析与裁切，支持自动识别或手动选择 2 × 2、3 × 3、5 × 5
              </p>
            </div>

            <div style={{ marginBottom: 20, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>网格模式</span>
              <GridModeSelector value={gridMode} onChange={handleGridModeChange} />
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                当前模式：{getGridModeLabel(gridMode)}
                {gridMode === "auto" ? "，上传后自动判断" : ""}
              </span>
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
                支持 PNG、JPG、WebP，推荐方形布局以获得更稳定的识别结果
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
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${resolvedGridSize}, 8px)`, gap: 2 }}>
                  {Array.from({ length: resolvedGridSize * resolvedGridSize }).map((_, i) => (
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
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {gridMode === "auto"
                    ? `自动识别 ${resolvedGridSize} × ${resolvedGridSize}`
                    : `${resolvedGridSize} × ${resolvedGridSize} 手动模式`}
                </span>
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
                <span style={{ fontSize: 11, color: "var(--accent)", background: "var(--accent-dim)", padding: "2px 8px", borderRadius: 10 }}>
                  {gridMode === "auto"
                    ? `自动识别为 ${resolvedGridSize} × ${resolvedGridSize}`
                    : `手动锁定 ${resolvedGridSize} × ${resolvedGridSize}`}
                </span>
                {imageDimensions && (
                  <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-elevated)", padding: "2px 8px", borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                    原图 {imageDimensions.width} × {imageDimensions.height}
                  </span>
                )}
              </div>

              <GridModeSelector value={gridMode} onChange={handleGridModeChange} />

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
                />
              </div>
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
                    {activePreview.length > 0 ? activePreview.length : activeResults.length} 个表情包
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
                  当前按 <strong style={{ color: "var(--accent)" }}>{resolvedGridSize} × {resolvedGridSize}</strong> 网格检测到{" "}
                  <strong style={{ color: "var(--accent)" }}>{activePreview.length}</strong> 个表情包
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
                  {resolvedGridSize} × {resolvedGridSize} 网格，共 {activeResults.length} 个表情包 · 点击图片下载单个 · 打包下载全部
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
