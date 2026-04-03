"use client";

import { useState, useRef, useCallback, useEffect } from "react";

type ModelSize = "isnet" | "isnet_fp16" | "isnet_quint8";

const MODEL_OPTIONS: { id: ModelSize; label: string; desc: string }[] = [
  { id: "isnet", label: "快速", desc: "较小" },
  { id: "isnet_fp16", label: "均衡", desc: "中等" },
  { id: "isnet_quint8", label: "精准", desc: "较大" },
];

export default function BackgroundRemoval() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState("");
  const [error, setError] = useState("");
  const [modelSize, setModelSize] = useState<ModelSize>("isnet");
  const [isMobile, setIsMobile] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const handleFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    setImageFile(file);
    setResultUrl(null);
    setDone(false);
    setError("");
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) handleFile(file);
    },
    [handleFile]
  );

  const handleRemove = useCallback(async () => {
    if (!imageFile) return;
    setLoading(true);
    setDone(false);
    setError("");
    setProgress(0);
    setProgressText("加载 AI 模型中...");

    try {
      const { removeBackground } = await import("@imgly/background-removal");

      const blob = await removeBackground(imageFile, {
        model: modelSize,
        progress: (key: string, current: number, total: number) => {
          if (key === "model" || key === "model-loading") {
            if (total > 0) {
              const pct = Math.round((current / total) * 90);
              setProgress(pct);
              setProgressText(`处理中... ${pct}%`);
            }
          } else if (key === "ort-wasm") {
            setProgressText("加载 WebAssembly...");
            setProgress(5);
          } else {
            setProgressText("识别主体中...");
          }
        },
      });

      setProgress(100);
      setProgressText("完成");
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setDone(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "处理失败");
    } finally {
      setLoading(false);
    }
  }, [imageFile, modelSize]);

  const download = () => {
    if (!resultUrl) return;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = `nobg-${Date.now()}.png`;
    a.click();
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: 12,
    fontWeight: 600,
    color: "var(--text-secondary)",
    marginBottom: 8,
    display: "block",
  };

  const rowBtn: React.CSSProperties = {
    padding: "7px 14px",
    borderRadius: 8,
    border: "1px solid var(--border-subtle)",
    background: "transparent",
    color: "var(--text-secondary)",
    fontSize: 13,
    cursor: "pointer",
    transition: "all 0.15s",
  };

  const rowBtnActive: React.CSSProperties = {
    ...rowBtn,
    borderColor: "var(--accent)",
    background: "var(--accent-dim)",
    color: "var(--accent)",
    fontWeight: 600,
  };

  const PreviewPanel = ({ src, label, badge }: { src: string | null; label: string; badge?: string }) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={sectionLabel}>{label}</span>
      <div
        style={{
          borderRadius: 16,
          overflow: "hidden",
          border: "1px solid var(--border-subtle)",
          aspectRatio: "4/3",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          background: "repeating-conic-gradient(#808080 0% 25%, transparent 0% 50%)",
          backgroundSize: "16px 16px",
        }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={label}
            style={{
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
              display: "block",
            }}
          />
        ) : (
          <div style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: "0 auto 8px", display: "block", opacity: 0.4 }}>
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            等待上传
          </div>
        )}
        {badge && (
          <div style={{ position: "absolute", top: 10, left: 10, background: "var(--accent)", color: "white", fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 20 }}>
            {badge}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="animate-fade-in"
      style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? "16px" : "40px 20px" }}
    >
      <div className="glass" style={{ width: "100%", maxWidth: 1020, padding: isMobile ? 20 : 40, borderRadius: isMobile ? 16 : 20, display: "flex", flexDirection: "column", gap: isMobile ? 20 : 28 }}>

        {/* Title */}
        <div>
          <h2 style={{ fontSize: isMobile ? 18 : 20, fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-fraunces), serif" }}>
            抠图去背景
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
            AI 智能识别主体，一键去除背景
          </p>
        </div>

        {/* Upload area — shown only when no image */}
        {!imageSrc && (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileRef.current?.click()}
            style={{
              border: "2px dashed var(--border-subtle)",
              borderRadius: isMobile ? 12 : 16,
              padding: isMobile ? "32px 16px" : "48px 20px",
              textAlign: "center",
              cursor: "pointer",
              color: "var(--text-muted)",
              fontSize: 14,
              transition: "border-color 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--accent)")}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border-subtle)")}
          >
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: "0 auto 12px", display: "block", opacity: 0.5 }}>
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            点击或拖拽上传图片
            <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </div>
        )}

        {/* Side-by-side preview when image uploaded */}
        {imageSrc && (
          <>
            {/* Preview panels */}
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: isMobile ? 16 : 20 }}>
              <PreviewPanel
                src={imageSrc}
                label="原图"
              />
              <PreviewPanel
                src={resultUrl}
                label="去背景结果"
                badge={done ? "✓ 已完成" : undefined}
              />
            </div>

            {/* Model size selector */}
            <div>
              <span style={sectionLabel}>模型精度</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {MODEL_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setModelSize(m.id)}
                    style={modelSize === m.id ? rowBtnActive : rowBtn}
                  >
                    {m.label} · {m.desc}
                  </button>
                ))}
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: "var(--text-muted)" }}>
                {modelSize === "isnet" && "速度最快，适合日常图片"}
                {modelSize === "isnet_fp16" && "速度和精度平衡"}
                {modelSize === "isnet_quint8" && "精度最高，处理较慢"}
              </div>
            </div>

            {/* Progress */}
            {loading && (
              <div>
                <span style={sectionLabel}>{progressText}</span>
                <div style={{ height: 6, background: "var(--border-subtle)", borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${progress}%`, background: "var(--accent)", borderRadius: 3, transition: "width 0.3s" }} />
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                  首次使用需下载模型（约 10-20MB），之后会缓存
                </div>
              </div>
            )}

            {/* Error */}
            {error && (
              <div style={{ padding: "10px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 10, fontSize: 13, color: "#ef4444" }}>
                {error}
              </div>
            )}

            {/* Actions */}
            <div style={{ display: "flex", gap: isMobile ? 8 : 10, flexDirection: isMobile ? "column" : "row" }}>
              <button
                className="btn-primary"
                onClick={handleRemove}
                disabled={!imageFile || loading}
                style={{ flex: 1, padding: "12px 0", borderRadius: 11, opacity: !imageFile || loading ? 0.4 : 1, cursor: !imageFile || loading ? "not-allowed" : "pointer" }}
              >
                {loading ? "处理中..." : "去除背景"}
              </button>
              <button
                className="btn-secondary"
                onClick={download}
                disabled={!resultUrl}
                style={{ flex: 1, padding: "12px 0", borderRadius: 11, opacity: !resultUrl ? 0.4 : 1, cursor: !resultUrl ? "not-allowed" : "pointer" }}
              >
                下载结果
              </button>
            </div>

            {/* Re-select */}
            <button
              onClick={() => { setImageSrc(null); setImageFile(null); setResultUrl(null); setDone(false); setError(""); setProgress(0); fileRef.current?.click(); }}
              style={{ ...rowBtn, width: "100%", fontSize: 12 }}
            >
              重新选择图片
            </button>
          </>
        )}

        <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
          处理在本地完成，图片不会上传到服务器
        </div>

      </div>
    </div>
  );
}
