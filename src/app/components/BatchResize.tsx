"use client";

import { useState, useRef, useCallback, useEffect } from "react";

interface ResizedImage {
  id: string;
  name: string;
  originalWidth: number;
  originalHeight: number;
  resizedWidth: number;
  resizedHeight: number;
  imageData: string;
}

type Scale = 2 | 3 | 4;

interface UploadedFile {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  status: "pending" | "resizing" | "done" | "error";
  result?: ResizedImage;
}

async function resizeImage(
  file: File,
  scale: Scale
): Promise<ResizedImage> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const newWidth = Math.round(img.naturalWidth / scale);
      const newHeight = Math.round(img.naturalHeight / scale);
      const canvas = document.createElement("canvas");
      canvas.width = newWidth;
      canvas.height = newHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, newWidth, newHeight);
      URL.revokeObjectURL(url);

      const mimeType = file.type === "image/jpeg" || file.type === "image/jpg" ? "image/jpeg" : file.type === "image/webp" ? "image/webp" : "image/png";
      const quality = 0.92;

      const dataUrl = canvas.toDataURL(mimeType, quality);
      const name = file.name.replace(/\.[^.]+$/, "");

      resolve({
        id: Math.random().toString(36).slice(2),
        name,
        originalWidth: img.naturalWidth,
        originalHeight: img.naturalHeight,
        resizedWidth: newWidth,
        resizedHeight: newHeight,
        imageData: dataUrl,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };
    img.src = url;
  });
}

function downloadImage(data: string, name: string) {
  const link = document.createElement("a");
  link.href = data;
  link.download = name;
  link.click();
}

async function downloadAllAsZip(results: ResizedImage[]) {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  results.forEach((img) => {
    const base64 = img.imageData.split(",")[1];
    const ext = img.imageData.startsWith("data:image/png") ? "png" : "jpg";
    zip.file(`${img.name}-${img.resizedWidth}x${img.resizedHeight}.${ext}`, base64, {
      base64: true,
    });
  });
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `resized-${results.length}-images.zip`;
  link.click();
  URL.revokeObjectURL(url);
}

const SCALE_OPTIONS: { value: Scale; label: string; desc: string }[] = [
  { value: 2, label: "1/2", desc: "缩小一半" },
  { value: 3, label: "1/3", desc: "缩小至三分之一" },
  { value: 4, label: "1/4", desc: "缩小至四分之一" },
];

export default function BatchResize() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [selectedScale, setSelectedScale] = useState<Scale>(2);
  const [isResizing, setIsResizing] = useState(false);
  const [results, setResults] = useState<ResizedImage[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const processFiles = useCallback(async (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      setError("请上传图片文件（PNG、JPG、WebP）");
      return;
    }

    setError(null);

    const newFiles: UploadedFile[] = await Promise.all(
      imageFiles.map(
        (file) =>
          new Promise<UploadedFile>((resolve) => {
            const url = URL.createObjectURL(file);
            const img = new window.Image();
            img.onload = () => {
              resolve({
                id: Math.random().toString(36).slice(2),
                file,
                previewUrl: url,
                width: img.naturalWidth,
                height: img.naturalHeight,
                status: "pending",
              });
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve({
                id: Math.random().toString(36).slice(2),
                file,
                previewUrl: url,
                width: 0,
                height: 0,
                status: "error",
              });
            };
            img.src = url;
          })
      )
    );

    setUploadedFiles((prev) => [...prev, ...newFiles]);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      if (e.dataTransfer.files.length > 0) {
        processFiles(e.dataTransfer.files);
      }
    },
    [processFiles]
  );

  const handleResizeAll = async () => {
    if (uploadedFiles.length === 0) return;
    setIsResizing(true);
    setError(null);
    setResults([]);

    const pendingFiles = uploadedFiles.filter((f) => f.status === "pending");

    const newResults: ResizedImage[] = [];
    for (const file of pendingFiles) {
      setUploadedFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, status: "resizing" as const } : f))
      );
      try {
        const result = await resizeImage(file.file, selectedScale);
        newResults.push(result);
        setUploadedFiles((prev) =>
          prev.map((f) =>
            f.id === file.id ? { ...f, status: "done" as const, result } : f
          )
        );
      } catch {
        setUploadedFiles((prev) =>
          prev.map((f) => (f.id === file.id ? { ...f, status: "error" as const } : f))
        );
      }
    }

    setResults((prev) => [...prev, ...newResults]);
    setIsResizing(false);
  };

  const handleRemove = (id: string) => {
    setUploadedFiles((prev) => {
      const file = prev.find((f) => f.id === id);
      if (file) URL.revokeObjectURL(file.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
    setResults((prev) => prev.filter((r) => r.id !== id));
  };

  const handleReset = () => {
    uploadedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    setUploadedFiles([]);
    setResults([]);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const hasPending = uploadedFiles.some((f) => f.status === "pending");
  const hasResults = results.length > 0;

  return (
    <>
      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: isMobile ? "16px" : "40px 24px",
          gap: isMobile ? 20 : 32,
        }}
      >
        {/* Upload zone */}
        <div className="animate-slide-up" style={{ width: "100%", maxWidth: 680 }}>
          <div style={{ textAlign: "center", marginBottom: isMobile ? 20 : 28 }}>
            <h2
              style={{
                fontSize: isMobile ? 24 : 30,
                fontWeight: 700,
                color: "var(--text-primary)",
                letterSpacing: "-0.03em",
                marginBottom: 10,
                fontFamily: "var(--font-fraunces), serif",
              }}
            >
              批量
              <span className="text-gradient">缩放</span>图片
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: isMobile ? 13 : 15 }}>
              一键缩小图片尺寸，保持画质，适合批量导出小尺寸素材
            </p>
          </div>

          {/* Scale selector */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
              marginBottom: 20,
            }}
          >
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>缩放比例</span>
            <div
              style={{
                display: "inline-flex",
                gap: 4,
                padding: 6,
                borderRadius: 14,
                background: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {SCALE_OPTIONS.map((opt) => {
                const active = opt.value === selectedScale;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedScale(opt.value)}
                    style={{
                      padding: "8px 20px",
                      borderRadius: 10,
                      border: "none",
                      cursor: "pointer",
                      fontSize: 14,
                      fontWeight: active ? 700 : 500,
                      background: active ? "var(--accent)" : "transparent",
                      color: active ? "white" : "var(--text-secondary)",
                      transition: "all 0.2s ease",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 2,
                    }}
                  >
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{opt.label}</span>
                    <span style={{ fontSize: 10, opacity: 0.7 }}>{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drop zone */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: `2px dashed ${isDragOver ? "var(--accent)" : "var(--border-default)"}`,
              borderRadius: isMobile ? 16 : 20,
              padding: isMobile ? "32px 20px" : "48px 32px",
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
                  position: "absolute",
                  inset: 0,
                  background: "radial-gradient(circle at center, var(--accent-dim) 0%, transparent 70%)",
                  pointerEvents: "none",
                }}
              />
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              onChange={(e) => {
                const files = e.target.files;
                if (files) processFiles(files);
              }}
            />
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 14,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-default)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 16px",
              }}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="1.5"
              >
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21,15 16,10 5,21" />
              </svg>
            </div>
            <p
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {isDragOver ? "释放以上传" : "点击上传或拖拽多张图片"}
            </p>
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
              支持 PNG、JPG、WebP，可同时上传多张图片
            </p>

            {uploadedFiles.length > 0 && (
              <div
                style={{
                  marginTop: 20,
                  paddingTop: 16,
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    color: "var(--accent)",
                    background: "var(--accent-dim)",
                    padding: "2px 10px",
                    borderRadius: 10,
                  }}
                >
                  {uploadedFiles.length} 张图片待处理
                </span>
              </div>
            )}
          </div>

          {error && (
            <p
              style={{
                marginTop: 12,
                padding: "10px 16px",
                borderRadius: 8,
                background: "rgba(239,68,68,0.1)",
                border: "1px solid rgba(239,68,68,0.3)",
                color: "var(--danger)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {error}
            </p>
          )}
        </div>

        {/* File list */}
        {uploadedFiles.length > 0 && (
          <div
            className="animate-fade-in"
            style={{ width: "100%", maxWidth: 900 }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: isMobile ? "column" : "row",
                alignItems: isMobile ? "stretch" : "center",
                justifyContent: "space-between",
                marginBottom: 14,
                gap: isMobile ? 12 : 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 2,
                    background: "var(--accent)",
                  }}
                />
                <span style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>
                  待处理图片
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--text-muted)",
                    background: "var(--bg-elevated)",
                    padding: "2px 8px",
                    borderRadius: 10,
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  {uploadedFiles.length} 张
                </span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn-secondary"
                  onClick={handleReset}
                  style={{ fontSize: 13, padding: "8px 16px" }}
                >
                  清空
                </button>
                <button
                  className="btn-primary"
                  onClick={handleResizeAll}
                  disabled={isResizing || !hasPending}
                  style={{ minWidth: 140 }}
                >
                  {isResizing ? (
                    <>
                      <div
                        className="animate-spin"
                        style={{
                          width: 14,
                          height: 14,
                          border: "2px solid rgba(255,255,255,0.3)",
                          borderTopColor: "white",
                          borderRadius: "50%",
                        }}
                      />
                      缩放中...
                    </>
                  ) : (
                    <>
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <polyline points="23,4 23,10 17,10" />
                        <polyline points="1,20 1,14 7,14" />
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                      </svg>
                      开始缩放 ({uploadedFiles.length})
                    </>
                  )}
                </button>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 150 : 200}px, 1fr))`,
                gap: isMobile ? 8 : 10,
              }}
            >
              {uploadedFiles.map((file) => (
                <div
                  key={file.id}
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 12,
                    overflow: "hidden",
                    position: "relative",
                    transition: "all 0.2s ease",
                  }}
                >
                  <div
                    style={{
                      aspectRatio: "16/10",
                      backgroundImage: `
                        linear-gradient(45deg, #1e1e1e 25%, transparent 25%),
                        linear-gradient(-45deg, #1e1e1e 25%, transparent 25%),
                        linear-gradient(45deg, transparent 75%, #1e1e1e 75%),
                        linear-gradient(-45deg, transparent 75%, #1e1e1e 75%)
                      `,
                      backgroundSize: "12px 12px",
                      backgroundPosition: "0 0, 0 6px, 6px -6px, -6px 0px",
                      backgroundColor: "#161616",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      position: "relative",
                    }}
                  >
                    <img
                      src={file.previewUrl}
                      alt={file.file.name}
                      style={{
                        maxWidth: "100%",
                        maxHeight: "100%",
                        objectFit: "contain",
                      }}
                    />
                    {/* Status overlay */}
                    {file.status === "resizing" && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "rgba(12,10,20,0.7)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <div
                          className="animate-spin"
                          style={{
                            width: 24,
                            height: 24,
                            border: "2px solid var(--border-default)",
                            borderTopColor: "var(--accent)",
                            borderRadius: "50%",
                          }}
                        />
                      </div>
                    )}
                    {file.status === "done" && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "rgba(34,197,94,0.15)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            background: "var(--success)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            strokeWidth="3"
                          >
                            <polyline points="20,6 9,17 4,12" />
                          </svg>
                        </div>
                      </div>
                    )}
                    {file.status === "error" && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "rgba(239,68,68,0.15)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            background: "var(--danger)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            strokeWidth="3"
                          >
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </div>
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      padding: "8px 10px",
                      borderTop: "1px solid var(--border-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ overflow: "hidden", flex: 1 }}>
                      <p
                        style={{
                          fontSize: 11,
                          color: "var(--text-secondary)",
                          fontWeight: 500,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={file.file.name}
                      >
                        {file.file.name}
                      </p>
                      <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                        {file.width > 0 ? `${file.width} × ${file.height}` : "加载失败"}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRemove(file.id)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        padding: "4px",
                        color: "var(--text-muted)",
                        display: "flex",
                        alignItems: "center",
                        borderRadius: 4,
                        transition: "color 0.2s ease",
                        flexShrink: 0,
                      }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLButtonElement).style.color = "var(--danger)";
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLButtonElement).style.color = "var(--text-muted)";
                      }}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Results */}
        {hasResults && (
          <div
            className="animate-slide-up"
            style={{ width: "100%", maxWidth: 900 }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: isMobile ? "column" : "row",
                alignItems: isMobile ? "stretch" : "center",
                justifyContent: "space-between",
                marginBottom: 16,
                gap: isMobile ? 12 : 0,
              }}
            >
              <div>
                <h3
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    color: "var(--text-primary)",
                    marginBottom: 4,
                    fontFamily: "var(--font-fraunces), serif",
                  }}
                >
                  缩放完成
                </h3>
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {results.length} 张图片 · 比例 1/{selectedScale} ·{" "}
                  {results[0] &&
                    `${results[0].resizedWidth} × ${results[0].resizedHeight}`}
                </p>
              </div>
              <button className="btn-primary" onClick={() => downloadAllAsZip(results)}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7,10 12,15 17,10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                打包下载 ({results.length})
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 150 : 220}px, 1fr))`,
                gap: isMobile ? 8 : 12,
              }}
            >
              {results.map((img, idx) => (
                <div
                  key={img.id}
                  className={`animate-fade-in stagger-${(idx % 9) + 1}`}
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 14,
                    overflow: "hidden",
                    transition: "all 0.2s ease",
                    cursor: "pointer",
                  }}
                  onClick={() =>
                    downloadImage(
                      img.imageData,
                      `${img.name}-${img.resizedWidth}x${img.resizedHeight}.${
                        img.imageData.startsWith("data:image/png") ? "png" : "jpg"
                      }`
                    )
                  }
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
                    <img
                      src={img.imageData}
                      alt={img.name}
                      style={{
                        maxWidth: "100%",
                        maxHeight: "100%",
                        objectFit: "contain",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        background: "rgba(0,0,0,0.5)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: 0,
                        transition: "opacity 0.2s ease",
                      }}
                      className="download-overlay"
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "8px 16px",
                          borderRadius: 8,
                          background: "var(--accent)",
                          fontSize: 13,
                          fontWeight: 600,
                          color: "white",
                        }}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7,10 12,15 17,10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        下载
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "10px 12px",
                      borderTop: "1px solid var(--border-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        flex: 1,
                      }}
                      title={img.name}
                    >
                      {img.name}
                    </span>
                    <span style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0, marginLeft: 8 }}>
                      {img.resizedWidth} × {img.resizedHeight}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <style>{`
        div:hover > .download-overlay { opacity: 1 !important; }
      `}</style>
    </>
  );
}
