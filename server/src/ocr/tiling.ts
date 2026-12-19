/**
 * 긴 안내 이미지의 축소·분할. 명세 10.1절:
 * 원본 크기, 리사이즈 비율, 타일 위치를 보존하고 분할 경계에서 문장이 누락되지 않게 한다.
 *
 * 방식: 타일끼리 overlap 만큼 겹쳐 자르고, 각 타일은 겹침 구간의 절반씩을 "소유"한다.
 * 줄의 세로 중심이 소유 구간에 있는 타일의 결과만 채택 → 경계 줄은 정확히 한 번만 남는다.
 */
import sharp from 'sharp';
import type { OcrConfig } from '../config.js';
import { OcrError } from './types.js';

export interface TilePlan {
  index: number;
  /** 축소 이미지 좌표의 타일 상단/높이 */
  top: number;
  height: number;
  /** 이 타일이 결과를 채택하는 세로 구간 [ownStart, ownEnd) — 축소 이미지 좌표 */
  ownStart: number;
  ownEnd: number;
}

export function planTiles(
  scaledHeight: number,
  tileHeight: number,
  overlap: number,
): TilePlan[] {
  if (overlap * 2 >= tileHeight) throw new Error('tileOverlap must be < tileHeight / 2');
  if (scaledHeight <= tileHeight) {
    return [{ index: 0, top: 0, height: scaledHeight, ownStart: 0, ownEnd: scaledHeight }];
  }
  const step = tileHeight - overlap;
  const tiles: TilePlan[] = [];
  for (let top = 0, i = 0; ; top += step, i++) {
    const last = top + tileHeight >= scaledHeight;
    const realTop = last ? Math.max(0, scaledHeight - tileHeight) : top;
    tiles.push({ index: i, top: realTop, height: Math.min(tileHeight, scaledHeight - realTop), ownStart: 0, ownEnd: 0 });
    if (last) break;
  }
  // 인접 타일 겹침 구간의 중간을 경계로 소유 구간을 나눈다.
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!;
    const prev = tiles[i - 1];
    const next = tiles[i + 1];
    t.ownStart = prev ? Math.round((t.top + (prev.top + prev.height)) / 2) : 0;
    t.ownEnd = next ? Math.round((next.top + (t.top + t.height)) / 2) : scaledHeight;
  }
  return tiles;
}

export interface PreparedTile extends TilePlan {
  png: Buffer;
  width: number;
}

export interface PreparedImage {
  naturalWidth: number;
  naturalHeight: number;
  /** 축소 비율 (축소 좌표 = 원본 좌표 × scale) */
  scale: number;
  tiles: PreparedTile[];
}

export async function prepareImage(bytes: Buffer, cfg: OcrConfig): Promise<PreparedImage> {
  let meta: sharp.Metadata;
  try {
    meta = await sharp(bytes, { limitInputPixels: cfg.maxImagePixels }).metadata();
  } catch {
    throw new OcrError('image_unsupported', 'cannot decode image');
  }
  const w0 = meta.width;
  const h0 = meta.height;
  if (!w0 || !h0) throw new OcrError('image_unsupported', 'missing dimensions');
  if (w0 * h0 > cfg.maxImagePixels) throw new OcrError('image_too_large', 'pixel limit');

  // EXIF 회전 반영 후 크기 (90/270도 회전이면 가로세로 교체)
  const rotated = (meta.orientation ?? 1) >= 5;
  const naturalWidth = rotated ? h0 : w0;
  const naturalHeight = rotated ? w0 : h0;

  const scale = Math.min(1, cfg.tileMaxWidth / naturalWidth);
  const scaledWidth = Math.max(1, Math.round(naturalWidth * scale));
  const scaledHeight = Math.max(1, Math.round(naturalHeight * scale));

  const plan = planTiles(scaledHeight, cfg.tileHeight, cfg.tileOverlap);
  if (plan.length > cfg.maxTilesPerImage) throw new OcrError('image_too_large', 'too many tiles');

  let base: Buffer;
  try {
    // 투명 배경(PNG 안내문)은 흰색으로 채워 글자 대비를 확보한다. 애니메이션은 첫 프레임만.
    base = await sharp(bytes, { limitInputPixels: cfg.maxImagePixels, animated: false })
      .rotate()
      .resize({ width: scaledWidth, height: scaledHeight, fit: 'fill' })
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer();
  } catch {
    throw new OcrError('image_unsupported', 'cannot process image');
  }

  const tiles: PreparedTile[] = [];
  for (const t of plan) {
    const png =
      plan.length === 1
        ? base
        : await sharp(base)
            .extract({ left: 0, top: t.top, width: scaledWidth, height: t.height })
            .png()
            .toBuffer();
    tiles.push({ ...t, png, width: scaledWidth });
  }
  return { naturalWidth, naturalHeight, scale, tiles };
}
