import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { detectCellRegions, GRID_COLS, GRID_ROWS, GRID_SIZE, type CellRegion } from "@/lib/crop-grid";

interface CellResult {
  index: number;
  hasContent: boolean;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  imageData: string;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("image") as File | null;
    const cropDataStr = formData.get("cropData") as string | null;

    if (!file) {
      return NextResponse.json({ error: "未找到上传的图片" }, { status: 400 });
    }

    // Parse cropData if provided (adjusted coordinates from client)
    let clientCropData: CellRegion[] | null = null;
    if (cropDataStr) {
      try {
        clientCropData = JSON.parse(cropDataStr);
      } catch {
        // ignore invalid JSON, fall back to auto-detection
      }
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

    const detectedCells = detectCellRegions(rgbaBuffer, imgWidth, imgHeight);

    const cells: CellResult[] = [];

    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const index = row * GRID_COLS + col;

        // Use client-provided crop coordinates if available
        const clientCell = clientCropData?.find((c) => c.index === index);
        let hasContent = clientCell?.hasContent ?? false;

        let cropX: number, cropY: number, cropW: number, cropH: number;
        let imageData = "";

        if (clientCell && clientCell.hasContent) {
          // Use client's adjusted crop coordinates
          cropX = clientCell.cropX;
          cropY = clientCell.cropY;
          cropW = clientCell.cropW;
          cropH = clientCell.cropH;
          hasContent = true;
        } else {
          const detectedCell = detectedCells[index];
          cropX = detectedCell.cropX;
          cropY = detectedCell.cropY;
          cropW = detectedCell.cropW;
          cropH = detectedCell.cropH;
          hasContent = detectedCell.hasContent;
        }

        if (hasContent) {
          const croppedBuffer = await sharp(rgbaBuffer, {
            raw: { width: imgWidth, height: imgHeight, channels: 4 },
          })
            .extract({ left: cropX, top: cropY, width: cropW, height: cropH })
            .png()
            .toBuffer();
          imageData = `data:image/png;base64,${croppedBuffer.toString("base64")}`;
        }

        cells.push({ index, hasContent, cropX, cropY, cropW, cropH, imageData });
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
