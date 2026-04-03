import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import {
  detectCellRegions,
  normalizeGridSize,
  type CellRegion,
  type GridMode,
  type SupportedGridSize,
} from "@/lib/crop-grid";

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
    const gridSizeStr = formData.get("gridSize") as string | null;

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

    const { data: rgbaBuffer, info } = await sharp(buffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const imgWidth = info.width;
    const imgHeight = info.height;

    const requestedGridSize = gridSizeStr
      ? normalizeGridSize(Number(gridSizeStr))
      : null;
    const detected = detectCellRegions(
      rgbaBuffer,
      imgWidth,
      imgHeight,
      (requestedGridSize ?? "auto") as GridMode,
    );
    const resolvedGridSize: SupportedGridSize =
      requestedGridSize ?? detected.gridSize;

    const cells: CellResult[] = [];

    for (let index = 0; index < resolvedGridSize * resolvedGridSize; index++) {
      // Use client-provided crop coordinates if available
      const clientCell = clientCropData?.find((c) => c.index === index);
      let hasContent = clientCell?.hasContent ?? false;

      let cropX: number, cropY: number, cropW: number, cropH: number;
      let imageData = "";

      if (clientCell && clientCell.hasContent) {
        cropX = Math.max(
          0,
          Math.min(imgWidth - 1, Math.round(clientCell.cropX)),
        );
        cropY = Math.max(
          0,
          Math.min(imgHeight - 1, Math.round(clientCell.cropY)),
        );
        const maxWidth = imgWidth - cropX;
        const maxHeight = imgHeight - cropY;
        cropW = Math.max(1, Math.min(maxWidth, Math.round(clientCell.cropW)));
        cropH = Math.max(1, Math.min(maxHeight, Math.round(clientCell.cropH)));
        hasContent = true;
      } else {
        const detectedCell = detected.cells[index];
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

    return NextResponse.json({ cells, gridSize: resolvedGridSize });
  } catch (error) {
    console.error("Crop error:", error);
    return NextResponse.json(
      { error: "图片处理失败，请确保上传的是有效图片" },
      { status: 500 },
    );
  }
}
