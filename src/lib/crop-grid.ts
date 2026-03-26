export const GRID_SIZE = 1024;
export const DEFAULT_GRID_SIZE = 3 as const;
export const SUPPORTED_GRID_SIZES = [2, 3, 5] as const;

const ALPHA_MIN = 1;
const NOISE_COMPONENT_AREA = 8;
const CROP_PADDING = 5;
const AUTO_DETECT_FALLBACK = DEFAULT_GRID_SIZE;

export type SupportedGridSize = (typeof SUPPORTED_GRID_SIZES)[number];
export type GridMode = "auto" | SupportedGridSize;

export interface CellRegion {
  index: number;
  hasContent: boolean;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
}

export interface CellDetectionResult {
  cells: CellRegion[];
  gridSize: SupportedGridSize;
}

interface ComponentBounds {
  area: number;
  centerX: number;
  centerY: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface CellBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

type PixelData = Uint8Array | Uint8ClampedArray;

function getGridLine(index: number, segments: number, size: number) {
  return Math.round((index * size) / segments);
}

export function isSupportedGridSize(value: number): value is SupportedGridSize {
  return SUPPORTED_GRID_SIZES.includes(value as SupportedGridSize);
}

export function normalizeGridSize(value: number): SupportedGridSize {
  return isSupportedGridSize(value) ? value : AUTO_DETECT_FALLBACK;
}

export function getCellBounds(
  index: number,
  width: number,
  height: number,
  gridSize: SupportedGridSize = AUTO_DETECT_FALLBACK
): CellBounds {
  const row = Math.floor(index / gridSize);
  const col = index % gridSize;

  return {
    left: getGridLine(col, gridSize, width),
    top: getGridLine(row, gridSize, height),
    right: getGridLine(col + 1, gridSize, width),
    bottom: getGridLine(row + 1, gridSize, height),
  };
}

function getCellIndexForPoint(
  x: number,
  y: number,
  width: number,
  height: number,
  gridSize: SupportedGridSize
) {
  const col = Math.min(gridSize - 1, Math.max(0, Math.floor((x * gridSize) / width)));
  const row = Math.min(gridSize - 1, Math.max(0, Math.floor((y * gridSize) / height)));

  return row * gridSize + col;
}

function collectConnectedComponents(data: PixelData, width: number, height: number) {
  const visited = new Uint8Array(width * height);
  const components: ComponentBounds[] = [];
  const neighbors = [
    -width - 1,
    -width,
    -width + 1,
    -1,
    1,
    width - 1,
    width,
    width + 1,
  ];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (visited[start] || data[start * 4 + 3] < ALPHA_MIN) {
        continue;
      }

      const stack = [start];
      visited[start] = 1;

      let area = 0;
      let minX = x;
      let minY = y;
      let maxX = x;
      let maxY = y;
      let sumX = 0;
      let sumY = 0;

      while (stack.length > 0) {
        const current = stack.pop()!;
        const currentY = Math.floor(current / width);
        const currentX = current % width;

        area += 1;
        sumX += currentX;
        sumY += currentY;
        if (currentX < minX) minX = currentX;
        if (currentY < minY) minY = currentY;
        if (currentX > maxX) maxX = currentX;
        if (currentY > maxY) maxY = currentY;

        const onLeftEdge = currentX === 0;
        const onRightEdge = currentX === width - 1;

        for (const offset of neighbors) {
          if (
            (onLeftEdge && (offset === -width - 1 || offset === -1 || offset === width - 1)) ||
            (onRightEdge && (offset === -width + 1 || offset === 1 || offset === width + 1))
          ) {
            continue;
          }

          const next = current + offset;
          if (next < 0 || next >= width * height || visited[next] || data[next * 4 + 3] < ALPHA_MIN) {
            continue;
          }

          visited[next] = 1;
          stack.push(next);
        }
      }

      if (area < NOISE_COMPONENT_AREA) {
        continue;
      }

      components.push({
        area,
        centerX: sumX / area,
        centerY: sumY / area,
        minX,
        minY,
        maxX,
        maxY,
      });
    }
  }

  return components;
}

function getSignificantComponents(components: ComponentBounds[], width: number, height: number) {
  if (components.length === 0) {
    return [];
  }

  const maxArea = Math.max(...components.map((component) => component.area));
  const areaThreshold = Math.max(Math.round(maxArea * 0.18), Math.round(width * height * 0.002));

  return components.filter((component) => component.area >= areaThreshold);
}

function scoreGridSize(
  components: ComponentBounds[],
  width: number,
  height: number,
  gridSize: SupportedGridSize
) {
  if (components.length === 0) {
    return 0;
  }

  const occupancy = new Map<number, number>();
  for (const component of components) {
    const cellIndex = getCellIndexForPoint(component.centerX, component.centerY, width, height, gridSize);
    occupancy.set(cellIndex, (occupancy.get(cellIndex) ?? 0) + 1);
  }

  const occupiedCellCount = occupancy.size;
  const collisionCount = components.length - occupiedCellCount;
  const completeness = occupiedCellCount / (gridSize * gridSize);
  const collisionPenalty = collisionCount / components.length;

  return completeness - collisionPenalty * 0.9;
}

function autoDetectGridSize(components: ComponentBounds[], width: number, height: number): SupportedGridSize {
  const significantComponents = getSignificantComponents(components, width, height);

  if (significantComponents.length === 0) {
    return AUTO_DETECT_FALLBACK;
  }

  let bestGridSize: SupportedGridSize = AUTO_DETECT_FALLBACK;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const gridSize of SUPPORTED_GRID_SIZES) {
    const score = scoreGridSize(significantComponents, width, height, gridSize);
    if (score > bestScore) {
      bestScore = score;
      bestGridSize = gridSize;
    }
  }

  return bestGridSize;
}

function buildCellRegions(
  components: ComponentBounds[],
  width: number,
  height: number,
  gridSize: SupportedGridSize
): CellRegion[] {
  const cells = Array.from({ length: gridSize * gridSize }, (_, index) => {
    const bounds = getCellBounds(index, width, height, gridSize);

    return {
      index,
      hasContent: false,
      cropX: bounds.left,
      cropY: bounds.top,
      cropW: bounds.right - bounds.left,
      cropH: bounds.bottom - bounds.top,
    };
  });

  const aggregateBounds = Array.from({ length: cells.length }, () => ({
    minX: width,
    minY: height,
    maxX: -1,
    maxY: -1,
  }));

  for (const component of components) {
    const cellIndex = getCellIndexForPoint(component.centerX, component.centerY, width, height, gridSize);
    const aggregate = aggregateBounds[cellIndex];

    cells[cellIndex].hasContent = true;
    if (component.minX < aggregate.minX) aggregate.minX = component.minX;
    if (component.minY < aggregate.minY) aggregate.minY = component.minY;
    if (component.maxX > aggregate.maxX) aggregate.maxX = component.maxX;
    if (component.maxY > aggregate.maxY) aggregate.maxY = component.maxY;
  }

  return cells.map((cell) => {
    if (!cell.hasContent) {
      return cell;
    }

    const bounds = aggregateBounds[cell.index];
    const cropX = Math.max(0, bounds.minX - CROP_PADDING);
    const cropY = Math.max(0, bounds.minY - CROP_PADDING);
    const cropRight = Math.min(width, bounds.maxX + CROP_PADDING + 1);
    const cropBottom = Math.min(height, bounds.maxY + CROP_PADDING + 1);

    return {
      ...cell,
      cropX,
      cropY,
      cropW: Math.max(1, cropRight - cropX),
      cropH: Math.max(1, cropBottom - cropY),
    };
  });
}

export function detectCellRegions(
  data: PixelData,
  width: number,
  height: number,
  gridMode: GridMode = "auto"
): CellDetectionResult {
  const components = collectConnectedComponents(data, width, height);
  const gridSize =
    gridMode === "auto" ? autoDetectGridSize(components, width, height) : normalizeGridSize(gridMode);

  return {
    cells: buildCellRegions(components, width, height, gridSize),
    gridSize,
  };
}
