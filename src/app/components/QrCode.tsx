"use client";

import { useState, useEffect, useCallback, useRef } from "react";

const QR_SIZES = [128, 256, 512, 1024] as const;
type QrSize = (typeof QR_SIZES)[number];

export default function QrCode() {
  const [text, setText] = useState("");
  const [size, setSize] = useState<QrSize>(256);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const generate = useCallback(async (input: string, s: QrSize) => {
    if (!input.trim()) {
      setQrDataUrl(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/qrcode?text=${encodeURIComponent(input)}&size=${s}`);
      if (!res.ok) throw new Error("Failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setQrDataUrl(url);
    } catch {
      setQrDataUrl(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      generate(text, size);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [text, size, generate]);

  const download = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `qrcode-${Date.now()}.png`;
    a.click();
  };

  return (
    <div
      className="animate-fade-in"
      style={{
        flex: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
      }}
    >
      <div
        className="glass"
        style={{
          width: "100%",
          maxWidth: 520,
          padding: 40,
          borderRadius: 20,
          display: "flex",
          flexDirection: "column",
          gap: 32,
        }}
      >
        {/* Title */}
        <div>
          <h2
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: "var(--text-primary)",
              fontFamily: "var(--font-fraunces), serif",
            }}
          >
            二维码生成器
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
            输入文本或链接，自动生成高清二维码
          </p>
        </div>

        {/* Input */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label
            style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}
          >
            内容
          </label>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="输入文本或网址..."
            style={{
              width: "100%",
              padding: "12px 16px",
              borderRadius: 12,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              color: "var(--text-primary)",
              fontSize: 15,
              outline: "none",
              boxSizing: "border-box",
              transition: "border-color 0.2s",
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--accent)")}
            onBlur={(e) => (e.target.style.borderColor = "var(--border-subtle)")}
          />
        </div>

        {/* Size selector */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label
            style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}
          >
            尺寸
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            {QR_SIZES.map((s) => (
              <button
                key={s}
                onClick={() => setSize(s)}
                style={{
                  flex: 1,
                  padding: "8px 0",
                  borderRadius: 9,
                  border: "1px solid",
                  borderColor: size === s ? "var(--accent)" : "var(--border-subtle)",
                  background: size === s ? "var(--accent-dim)" : "transparent",
                  color: size === s ? "var(--accent)" : "var(--text-secondary)",
                  fontSize: 13,
                  fontWeight: size === s ? 600 : 400,
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
              >
                {s}px
              </button>
            ))}
          </div>
        </div>

        {/* QR Preview */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 280,
            borderRadius: 16,
            background: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            padding: 20,
          }}
        >
          {loading ? (
            <div
              style={{
                width: 48,
                height: 48,
                border: "3px solid var(--border-subtle)",
                borderTopColor: "var(--accent)",
                borderRadius: "50%",
                animation: "spin 1s linear infinite",
              }}
            />
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="QR Code"
              style={{ maxWidth: "100%", maxHeight: 240, imageRendering: "pixelated" }}
            />
          ) : (
            <div style={{ color: "var(--text-muted)", fontSize: 14 }}>
              {text ? "生成中..." : "输入内容后自动生成"}
            </div>
          )}
        </div>

        {/* Download */}
        <button
          className="btn-primary"
          onClick={download}
          disabled={!qrDataUrl}
          style={{
            width: "100%",
            padding: "13px 0",
            borderRadius: 12,
            opacity: qrDataUrl ? 1 : 0.4,
            cursor: qrDataUrl ? "pointer" : "not-allowed",
          }}
        >
          下载二维码
        </button>
      </div>
    </div>
  );
}
