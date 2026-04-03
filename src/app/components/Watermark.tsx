"use client";

import { useState, useRef, useCallback, useEffect } from "react";

const FONT_SIZES = [20, 30, 40, 60, 80];
const DENSITY_OPTIONS = [1, 2, 3, 4, 5];
const ROTATION_OPTIONS = [-60, -45, -30, -15, 0, 15, 30, 45, 60];
const PRESET_COLORS = ["#ffffff", "#000000", "#f97316", "#3b82f6", "#10b981", "#ef4444"];

export default function Watermark() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [text, setText] = useState("watermark");
  const [fontSize, setFontSize] = useState(40);
  const [opacity, setOpacity] = useState(0.3);
  const [color, setColor] = useState("#ffffff");
  const [rotation, setRotation] = useState(-30);
  const [density, setDensity] = useState(3);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Draw watermark preview on canvas
  const drawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !img.complete) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;

    // Draw original image
    ctx.drawImage(img, 0, 0);

    // Draw watermark
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.font = `${fontSize}px sans-serif`;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-canvas.width / 2, -canvas.height / 2);

    const lines = text.split("\n");
    const lineHeight = fontSize * 1.2;
    const stepX = canvas.width / density;
    const stepY = canvas.height / density;

    for (let x = -canvas.width; x < canvas.width * 2; x += stepX) {
      for (let y = -canvas.height; y < canvas.height * 2; y += stepY) {
        lines.forEach((line, i) => {
          ctx.fillText(line, x, y + i * lineHeight);
        });
      }
    }
    ctx.restore();

    // Update preview URL
    const dataUrl = canvas.toDataURL("image/png");
    setPreviewUrl(dataUrl);
  }, [text, fontSize, opacity, color, rotation, density]);

  // Load image and redraw when params change
  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.onload = () => {
      imageRef.current = img;
      drawPreview();
    };
    img.src = imageSrc;
  }, [imageSrc, drawPreview]);

  // Redraw when watermark params change
  useEffect(() => {
    if (imageRef.current?.complete) {
      drawPreview();
    }
  }, [text, fontSize, opacity, color, rotation, density, drawPreview]);

  const handleFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    setImageFile(file);
    setPreviewUrl(null);
    setDone(false);
    imageRef.current = null;
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) handleFile(file);
    },
    [handleFile]
  );

  const handleGenerateAndDownload = useCallback(async () => {
    if (!imageFile || !text.trim()) return;
    setLoading(true);
    setDone(false);

    const formData = new FormData();
    formData.append("image", imageFile);
    formData.append("text", text);
    formData.append("fontSize", String(fontSize));
    formData.append("opacity", String(opacity));
    formData.append("color", color);
    formData.append("rotation", String(rotation));
    formData.append("density", String(density));

    try {
      const res = await fetch("/api/watermark", { method: "POST", body: formData });
      if (!res.ok) throw new Error("failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setDone(true);

      // Auto download
      const a = document.createElement("a");
      a.href = url;
      a.download = `watermarked-${Date.now()}.png`;
      a.click();
    } catch {
      alert("水印处理失败");
    } finally {
      setLoading(false);
    }
  }, [imageFile, text, fontSize, opacity, color, rotation, density]);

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

  return (
    <div
      className="animate-fade-in"
      style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? "16px" : "40px 20px" }}
    >
      <div className="glass" style={{ width: "100%", maxWidth: 860, padding: isMobile ? 20 : 40, borderRadius: isMobile ? 16 : 20, display: "flex", flexDirection: "column", gap: isMobile ? 20 : 28 }}>

        {/* Title */}
        <div>
          <h2 style={{ fontSize: isMobile ? 18 : 20, fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-fraunces), serif" }}>
            图片水印
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
            添加文字水印到图片上
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: isMobile ? 20 : 32 }}>

          {/* Left: upload & preview */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <span style={sectionLabel}>上传图片</span>
              {!imageSrc ? (
                <div
                  onDrop={handleDrop}
                  onDragOver={(e) => e.preventDefault()}
                  onClick={() => fileRef.current?.click()}
                  style={{
                    border: "2px dashed var(--border-subtle)",
                    borderRadius: isMobile ? 12 : 16,
                    padding: isMobile ? "24px 16px" : "40px 20px",
                    textAlign: "center",
                    cursor: "pointer",
                    color: "var(--text-muted)",
                    fontSize: 14,
                    transition: "border-color 0.2s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--accent)")}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border-subtle)")}
                >
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: "0 auto 8px", display: "block", opacity: 0.5 }}>
                    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  点击或拖拽上传图片
                  <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
                </div>
              ) : (
                <div style={{ position: "relative", borderRadius: 16, overflow: "hidden", border: "1px solid var(--border-subtle)" }}>
                  <canvas ref={canvasRef} style={{ width: "100%", display: "block" }} />
                  {done && (
                    <div style={{ position: "absolute", top: 10, left: 10, background: "var(--accent)", color: "white", fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 20 }}>
                      ✓ 已生成
                    </div>
                  )}
                </div>
              )}
              {imageSrc && (
                <button
                  onClick={() => { setImageSrc(null); setImageFile(null); setPreviewUrl(null); setDone(false); imageRef.current = null; }}
                  style={{ marginTop: 8, ...rowBtn, width: "100%", fontSize: 12 }}
                >
                  重新选择图片
                </button>
              )}
            </div>
          </div>

          {/* Right: controls */}
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

            {/* Text input */}
            <div>
              <span style={sectionLabel}>水印文字</span>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入水印文字..."
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-surface)",
                  color: "var(--text-primary)",
                  fontSize: 14,
                  outline: "none",
                  boxSizing: "border-box",
                }}
                onFocus={(e) => (e.target.style.borderColor = "var(--accent)")}
                onBlur={(e) => (e.target.style.borderColor = "var(--border-subtle)")}
              />
            </div>

            {/* Color */}
            <div>
              <span style={sectionLabel}>文字颜色</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: c,
                      border: color === c ? "2px solid var(--accent)" : "1px solid var(--border-subtle)",
                      cursor: "pointer",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid var(--border-subtle)", cursor: "pointer", background: "none", padding: 2 }}
                />
              </div>
            </div>

            {/* Font size */}
            <div>
              <span style={sectionLabel}>字体大小 &nbsp;<span style={{ color: "var(--accent)", fontWeight: 400 }}>{fontSize}px</span></span>
              <div style={{ display: "flex", gap: 6 }}>
                {FONT_SIZES.map((s) => (
                  <button key={s} onClick={() => setFontSize(s)} style={fontSize === s ? rowBtnActive : rowBtn}>{s}</button>
                ))}
              </div>
            </div>

            {/* Opacity */}
            <div>
              <span style={sectionLabel}>透明度 &nbsp;<span style={{ color: "var(--accent)", fontWeight: 400 }}>{Math.round(opacity * 100)}%</span></span>
              <input
                type="range"
                min={0.05}
                max={0.9}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                style={{ width: "100%", accentColor: "var(--accent)", cursor: "pointer" }}
              />
            </div>

            {/* Rotation */}
            <div>
              <span style={sectionLabel}>旋转角度 &nbsp;<span style={{ color: "var(--accent)", fontWeight: 400 }}>{rotation}°</span></span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {ROTATION_OPTIONS.map((r) => (
                  <button key={r} onClick={() => setRotation(r)} style={rotation === r ? rowBtnActive : rowBtn}>{r}°</button>
                ))}
              </div>
            </div>

            {/* Density */}
            <div>
              <span style={sectionLabel}>密集程度 &nbsp;<span style={{ color: "var(--accent)", fontWeight: 400 }}>{density}x</span></span>
              <div style={{ display: "flex", gap: 6 }}>
                {DENSITY_OPTIONS.map((d) => (
                  <button key={d} onClick={() => setDensity(d)} style={density === d ? rowBtnActive : rowBtn}>{d}x</button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <button
              className="btn-primary"
              onClick={handleGenerateAndDownload}
              disabled={!imageFile || !text.trim() || loading}
              style={{ padding: "12px 0", borderRadius: 11, opacity: !imageFile || !text.trim() ? 0.4 : 1, cursor: !imageFile || !text.trim() ? "not-allowed" : "pointer", width: "100%" }}
            >
              {loading ? "生成中..." : "生成并下载"}
            </button>

          </div>
        </div>
      </div>
    </div>
  );
}
