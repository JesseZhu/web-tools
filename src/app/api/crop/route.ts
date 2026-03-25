import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

const GRID_SIZE = 1024;
const GRID_COLS = 3;
const GRID_ROWS = 3;
const CELL_SIZE = Math.floor(GRID_SIZE / GRID_COLS); // 341
const ALPHA_THRESHOLD = 10;

interface CellResult {
  index: number;
  hasContent: boolean;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  imageData: string;
}

function detectContentBounds(
  data: Buffer,
  width: number,
  height: number,
  cellCol: number,
  cellRow: number
): { cropX: number; cropY: number; cropW: number; cropH: number; hasContent: boolean } {
  const startX = cellCol * CELL_SIZE;
  const startY = cellRow * CELL_SIZE;
  const endX = Math.min(startX + CELL_SIZE, width);
  const endY = Math.min(startY + CELL_SIZE, height);

  let minX = endX,
    minY = endY,
    maxX = startX,
    maxY = startY;
  let hasContent = false;

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const idx = (y * width + x) * 4;
      const alpha = data[idx + 3];
      if (alpha > ALPHA_THRESHOLD) {
        hasContent = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasContent) {
    return {
      cropX: startX,
      cropY: startY,
      cropW: CELL_SIZE,
      cropH: CELL_SIZE,
      hasContent: false,
    };
  }

  // Add 1px padding
  const PAD = 1;
  const cropX = Math.max(startX, minX - PAD);
  const cropY = Math.max(startY, minY - PAD);
  const cropW = Math.min(endX, maxX + PAD + 1) - cropX;
  const cropH = Math.min(endY, maxY + PAD + 1) - cropY;

  return { cropX, cropY, cropW, cropH, hasContent: true };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("image") as File | null;

    if (!file) {
      return NextResponse.json({ error: "未找到上传的图片" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Load image and get raw pixel data
    const image = sharp(buffer);
    const metadata = await image.metadata();
    const { width = GRID_SIZE, height = GRID_SIZE } = metadata;

    // Ensure we have enough pixels
    const imgWidth = Math.max(width, GRID_SIZE);
    const imgHeight = Math.max(height, GRID_SIZE);

    const rgbaBuffer = await sharp(buffer)
      .ensureAlpha()
      .resize(imgWidth, imgHeight, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .raw()
      .toBuffer();

    const cells: CellResult[] = [];

    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const index = row * GRID_COLS + col;
        const { cropX, cropY, cropW, cropH, hasContent } = detectContentBounds(
          rgbaBuffer,
          imgWidth,
          imgHeight,
          col,
          row
        );

        let imageData = "";

        if (hasContent) {
          // Crop the region from the image
          const croppedBuffer = await sharp(rgbaBuffer, {
            raw: { width: imgWidth, height: imgHeight, channels: 4 },
          })
            .extract({
              left: cropX,
              top: cropY,
              width: cropW,
              height: cropH,
            })
            .png()
            .toBuffer();

          imageData = `data:image/png;base64,${croppedBuffer.toString("base64")}`;
        }

        cells.push({
          index,
          hasContent,
          cropX,
          cropY,
          cropW,
          cropH,
          imageData,
        });
      }
    }

    return NextResponse.json({ cells });
  } catch (error) {
    console.error("Crop error:", error);
    return NextResponse.json(
      { error: "图片处理失败，请确保上传的是有效图片" },
      { status: 500 }
    );
  }
}
