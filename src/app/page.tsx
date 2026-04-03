"use client";

import { useState, useEffect } from "react";
import GridCrop from "./components/GridCrop";
import BatchResize from "./components/BatchResize";
import QrCode from "./components/QrCode";
import Watermark from "./components/Watermark";
import BackgroundRemoval from "./components/BackgroundRemoval";
import JsonFormat from "./components/JsonFormat";

type Tab = "grid" | "resize" | "qrcode" | "watermark" | "bgre" | "json";

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("bgre");
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const tabs: { id: Tab; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      id: "grid",
      label: "九宫格裁切",
      desc: "自动识别格子",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      id: "resize",
      label: "批量缩放",
      desc: "批量缩小图片",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="23,4 23,10 17,10" />
          <polyline points="1,20 1,14 7,14" />
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </svg>
      ),
    },
    {
      id: "qrcode",
      label: "二维码",
      desc: "生成二维码",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <rect x="14" y="14" width="3" height="3" />
          <rect x="18" y="14" width="3" height="3" />
          <rect x="14" y="18" width="3" height="3" />
          <rect x="18" y="18" width="3" height="3" />
        </svg>
      ),
    },
    {
      id: "watermark",
      label: "图片水印",
      desc: "添加水印",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      ),
    },
    {
      id: "bgre",
      label: "抠图去背景",
      desc: "AI 抠图",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <path d="M8 12h8M12 8v8" />
        </svg>
      ),
    },
    {
      id: "json",
      label: "JSON 格式化",
      desc: "格式化校验",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 6h16M4 12h16M4 18h12" />
        </svg>
      ),
    },
  ];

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
          padding: isMobile ? "16px" : "20px 40px",
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: isMobile ? "flex-start" : "center",
          justifyContent: "space-between",
          gap: isMobile ? 16 : 0,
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
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <div>
            <h1
              style={{
                fontSize: isMobile ? 16 : 18,
                fontWeight: 700,
                color: "var(--text-primary)",
                letterSpacing: "-0.02em",
                fontFamily: "var(--font-fraunces), serif",
              }}
            >
              图片处理工具
            </h1>
            {!isMobile && (
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>
                九宫格裁切 · 批量缩放 · 二维码生成 · 图片水印 · 抠图去背景 · JSON 格式化
              </p>
            )}
          </div>
        </div>

        {/* Tab navigation */}
        <div
          style={{
            display: "flex",
            gap: 4,
            padding: 4,
            borderRadius: 12,
            background: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            overflowX: "auto",
            maxWidth: isMobile ? "100%" : "none",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
          }}
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: isMobile ? 6 : 8,
                  padding: isMobile ? "8px 12px" : "8px 18px",
                  borderRadius: 9,
                  border: "none",
                  cursor: "pointer",
                  fontSize: isMobile ? 12 : 13,
                  fontWeight: active ? 600 : 500,
                  background: active ? "var(--bg-elevated)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-secondary)",
                  transition: "all 0.2s ease",
                  boxShadow: active ? "0 1px 3px rgba(0,0,0,0.3)" : "none",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                <span style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}>
                  {tab.icon}
                </span>
                {tab.label}
                {!isMobile && (
                  <span
                    style={{
                      fontSize: 10,
                      color: active ? "var(--accent)" : "var(--text-muted)",
                      opacity: active ? 0.8 : 0.6,
                    }}
                  >
                    {tab.desc}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Active tab content */}
      {activeTab === "grid" ? <GridCrop /> : activeTab === "resize" ? <BatchResize /> : activeTab === "qrcode" ? <QrCode /> : activeTab === "watermark" ? <Watermark /> : activeTab === "json" ? <JsonFormat /> : <BackgroundRemoval />}

      <footer
        style={{
          padding: isMobile ? "12px 16px" : "16px 40px",
          borderTop: "1px solid var(--border-subtle)",
          textAlign: "center",
          fontSize: isMobile ? 11 : 12,
          color: "var(--text-muted)",
          marginTop: "auto",
        }}
      >
        图片处理在本地完成，仅上传图片用于处理（抠图除外）
      </footer>
    </div>
  );
}
