# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

```bash
npm run dev      # Start dev server at http://localhost:3000
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint
```

## Architecture

- **Next.js App Router** (`src/app/`) — all page components are Client Components (`"use client"`) due to interactivity requirements.
- **React 19** with React Compiler enabled in `next.config.ts`.
- **Tailwind CSS v4** — configured via `@import "tailwindcss"` in `globals.css`. Theme uses CSS variables and `@theme inline {}`.
- **sharp** — used in API routes for server-side image processing (alpha channel analysis, cropping, PNG encoding). Never import sharp in client components.
- **JSZip** — used client-side for packaging multiple cropped images into a zip file for download.
- **Path alias**: `@/*` maps to `./src/*`.

## Key Routes

- `src/app/page.tsx` — main application (upload → preview → crop → download)
- `src/app/api/crop/route.ts` — `POST /api/crop` — receives image file, uses sharp to detect content bounds in each 3x3 grid cell (alpha threshold > 10), crops regions, returns base64 PNGs

## Image Processing Logic

The 1024×1024 image is divided into 3×3 grid cells (~341px each). For each cell:
1. Client-side analysis on upload: scan RGBA alpha channel (threshold > 10), compute bounding box, draw orange preview rectangles on canvas immediately
2. Server-side on crop: extract cropped regions using the same bounding box logic, return base64 PNGs
3. Cells with no content are marked `hasContent: false`
