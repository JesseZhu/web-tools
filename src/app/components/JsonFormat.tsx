"use client";

import { useState, useCallback, useEffect } from "react";

type JsonError = { message: string; line?: number; column?: number } | null;

export default function JsonFormat() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState<JsonError>(null);
  const [indent, setIndent] = useState(2);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const formatJson = useCallback(() => {
    if (!input.trim()) {
      setOutput("");
      setError(null);
      return;
    }
    try {
      const parsed = JSON.parse(input);
      const formatted = JSON.stringify(parsed, null, indent);
      setOutput(formatted);
      setError(null);
    } catch (e) {
      setOutput("");
      setError({
        message: e instanceof Error ? e.message : "Invalid JSON",
      });
    }
  }, [input, indent]);

  const minifyJson = useCallback(() => {
    if (!input.trim()) return;
    try {
      const parsed = JSON.parse(input);
      setOutput(JSON.stringify(parsed));
      setError(null);
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : "Invalid JSON" });
    }
  }, [input]);

  const copyOutput = useCallback(() => {
    if (output) {
      navigator.clipboard.writeText(output);
    }
  }, [output]);

  const clearAll = useCallback(() => {
    setInput("");
    setOutput("");
    setError(null);
  }, []);

  return (
    <div style={{ padding: isMobile ? "16px" : "32px 40px", maxWidth: 1200, margin: "0 auto" }}>
      <div style={{ marginBottom: isMobile ? 16 : 24 }}>
        <h2 style={{ fontSize: isMobile ? 18 : 20, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>
          JSON 格式化
        </h2>
        <p style={{ fontSize: isMobile ? 12 : 14, color: "var(--text-muted)" }}>
          格式化、压缩、校验 JSON 数据
        </p>
      </div>

      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: isMobile ? 8 : 12,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ fontSize: isMobile ? 12 : 13, color: "var(--text-secondary)" }}>缩进:</label>
          <select
            value={indent}
            onChange={(e) => setIndent(Number(e.target.value))}
            style={{
              padding: isMobile ? "6px 8px" : "6px 12px",
              borderRadius: 8,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              color: "var(--text-primary)",
              fontSize: isMobile ? 12 : 13,
              cursor: "pointer",
            }}
          >
            <option value={2}>2 空格</option>
            <option value={4}>4 空格</option>
            <option value={1}>1 空格</option>
            <option value={0}>无缩进</option>
          </select>
        </div>

        <button
          onClick={formatJson}
          style={{
            padding: isMobile ? "8px 12px" : "8px 16px",
            borderRadius: 8,
            border: "none",
            background: "var(--accent)",
            color: "white",
            fontSize: isMobile ? 12 : 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          格式化
        </button>
        <button
          onClick={minifyJson}
          style={{
            padding: isMobile ? "8px 12px" : "8px 16px",
            borderRadius: 8,
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-surface)",
            color: "var(--text-primary)",
            fontSize: isMobile ? 12 : 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          压缩
        </button>
        <button
          onClick={copyOutput}
          disabled={!output}
          style={{
            padding: isMobile ? "8px 12px" : "8px 16px",
            borderRadius: 8,
            border: "1px solid var(--border-subtle)",
            background: output ? "var(--bg-surface)" : "var(--bg-base)",
            color: output ? "var(--text-primary)" : "var(--text-muted)",
            fontSize: isMobile ? 12 : 13,
            fontWeight: 500,
            cursor: output ? "pointer" : "not-allowed",
          }}
        >
          复制结果
        </button>
        <button
          onClick={clearAll}
          style={{
            padding: isMobile ? "8px 12px" : "8px 16px",
            borderRadius: 8,
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-surface)",
            color: "var(--text-secondary)",
            fontSize: isMobile ? 12 : 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          清空
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: 8,
            background: "rgba(239,68,68,0.1)",
            border: "1px solid rgba(239,68,68,0.3)",
            color: "#ef4444",
            fontSize: isMobile ? 12 : 13,
            marginBottom: 16,
            fontFamily: "monospace",
            wordBreak: "break-all",
          }}
        >
          {error.message}
        </div>
      )}

      {/* Editor area */}
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          gap: isMobile ? 16 : 16,
          height: isMobile ? "auto" : "calc(100vh - 280px)",
          minHeight: isMobile ? 600 : 400,
        }}
      >
        {/* Input */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <label
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-muted)",
              marginBottom: 8,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            输入 JSON
          </label>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="粘贴或输入 JSON 数据..."
            style={{
              flex: 1,
              padding: isMobile ? 12 : 16,
              borderRadius: 12,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              color: "var(--text-primary)",
              fontSize: isMobile ? 12 : 13,
              fontFamily: "monospace",
              resize: "none",
              outline: "none",
              lineHeight: 1.6,
              minHeight: isMobile ? 200 : "100%",
            }}
            onFocus={(e) => {
              e.target.style.borderColor = "var(--accent)";
            }}
            onBlur={(e) => {
              e.target.style.borderColor = "var(--border-subtle)";
            }}
          />
        </div>

        {/* Output */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <label
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-muted)",
              marginBottom: 8,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            输出结果
          </label>
          <textarea
            value={output}
            readOnly
            placeholder="格式化后的 JSON 将显示在这里..."
            style={{
              flex: 1,
              padding: isMobile ? 12 : 16,
              borderRadius: 12,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-base)",
              color: output ? "var(--text-primary)" : "var(--text-muted)",
              fontSize: isMobile ? 12 : 13,
              fontFamily: "monospace",
              resize: "none",
              outline: "none",
              lineHeight: 1.6,
              minHeight: isMobile ? 200 : "100%",
            }}
          />
        </div>
      </div>
    </div>
  );
}
