import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { registerFont, createCanvas } from "canvas";
import { readFileSync } from "fs";
import path from "path";

// Lazy load canvas to avoid issues in serverless
function getCanvasModule() {
  return require("canvas");
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("image") as File | null;
    const text = (formData.get("text") as string) || "水印文字";
    const fontSize = Number(formData.get("fontSize") || 40);
    const opacity = Number(formData.get("opacity") || 0.3);
    const color = (formData.get("color") as string) || "#ffffff";
    const rotation = Number(formData.get("rotation") || -30);
    const density = Number(formData.get("density") || 3);

    if (!file) {
      return NextResponse.json({ error: "未找到上传的图片" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const image = sharp(buffer);
    const meta = await image.metadata();
    const imgWidth = meta.width || 1024;
    const imgHeight = meta.height || 1024;

    // Parse color and apply opacity
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const alphaByte = Math.round(opacity * 255);
    const colorWithAlpha = `rgba(${r},${g},${b},${opacity})`;

    // Measure text
    const { createCanvas, registerFont } = getCanvasModule();
    const tempCanvas = createCanvas(1, 1);
    const tempCtx = tempCanvas.getContext("2d");
    tempCtx.font = `${fontSize}px sans-serif`;
    const metrics = tempCtx.measureText(text);
    const textWidth = metrics.width;
    const textHeight = fontSize;

    // Calculate tile spacing based on density
    const spacingX = Math.max(textWidth * 1.5, 100);
    const spacingY = Math.max(textHeight * 3, 100);

    // Create watermark canvas
    const tileW = Math.ceil(textWidth + spacingX);
    const tileH = Math.ceil(textHeight * 2 + spacingY);
    const watermarkCanvas = createCanvas(tileW, tileH);
    const ctx = watermarkCanvas.getContext("2d");

    // Rotate canvas
    ctx.translate(tileW / 2, tileH / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-tileW / 2, -tileH / 2);

    // Draw text
    ctx.font = `${fontSize}px sans-serif`;
    ctx.fillStyle = colorWithAlpha;
    ctx.globalAlpha = opacity;
    ctx.fillText(text, (tileW - textWidth) / 2, tileH / 2 + fontSize * 0.35);

    // Convert canvas to sharp image
    const watermarkBuffer = watermarkCanvas.toBuffer("image/png");
    const watermarkImage = sharp(watermarkBuffer);
    const wmMeta = await watermarkImage.metadata();
    const wmWidth = wmMeta.width || tileW;
    const wmHeight = wmMeta.height || tileH;

    // Tile the watermark across the image
    const compositeOps: sharp.OverlayOptions[] = [];
    for (let y = -wmHeight; y < imgHeight + wmHeight; y += tileH) {
      for (let x = -wmWidth; x < imgWidth + wmWidth; x += tileW) {
        compositeOps.push({
          input: watermarkBuffer,
          left: x,
          top: y,
        });
      }
    }

    const resultBuffer = await image
      .composite(compositeOps)
      .png({ quality: 90 })
      .toBuffer();

    return new NextResponse(new Uint8Array(resultBuffer), {
      headers: { "Content-Type": "image/png" },
    });
  } catch (error) {
    console.error("Watermark error:", error);
    return NextResponse.json({ error: "水印处理失败" }, { status: 500 });
  }
}
