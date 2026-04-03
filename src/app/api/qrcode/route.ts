import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import sharp from "sharp";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const text = searchParams.get("text") || "";
  const darkColor = searchParams.get("darkColor") || "#000000";
  const lightColor = searchParams.get("lightColor") || "#FFFFFF";

  if (!text) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  try {
    // Generate QR code as PNG buffer
    const qrBuffer = await QRCode.toBuffer(text, {
      type: "png",
      width: 512,
      margin: 2,
      color: {
        dark: darkColor,
        light: lightColor,
      },
    });

    // Optimize with sharp
    const optimized = await sharp(qrBuffer)
      .png({ quality: 90, compressionLevel: 6 })
      .toBuffer();

    return new NextResponse(new Uint8Array(optimized), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    console.error("QR generation error:", err);
    return NextResponse.json({ error: "Failed to generate QR code" }, { status: 500 });
  }
}
