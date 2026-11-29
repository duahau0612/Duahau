import type {
  AnalysisResult,
  ArrangementPlan,
  BotanicalFlowerStyle,
  FlowerAnalysis,
  VaseVisualProfile,
} from '../types/arrangement';
import {
  computeArrangementStemSlots,
  normalizeFlowerProfile,
  normalizeVaseProfile,
} from './freeCompositorMath';

const W = 900;
const H = 1200;

function hexToRgb(color: string): { r: number; g: number; b: number } {
  const trimmed = color.trim();
  const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(trimmed);
  if (rgbMatch) {
    return {
      r: Math.min(255, Number.parseInt(rgbMatch[1], 10)),
      g: Math.min(255, Number.parseInt(rgbMatch[2], 10)),
      b: Math.min(255, Number.parseInt(rgbMatch[3], 10)),
    };
  }
  const clean = trimmed.replace('#', '');
  const expanded =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  const num = Number.parseInt(expanded, 16);
  if (Number.isNaN(num)) {
    return { r: 200, g: 190, b: 180 };
  }
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * clamped);
  const g = Math.round(a.g + (b.g - a.g) * clamped);
  const bl = Math.round(a.b + (b.b - a.b) * clamped);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

function rgbaFromHex(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawStudioBackground(ctx: CanvasRenderingContext2D) {
  // Warm linen gallery backdrop so both white and pastel blooms stand out softly
  const wallGrad = ctx.createLinearGradient(0, 0, W, H * 0.78);
  wallGrad.addColorStop(0, '#F1EEE7');
  wallGrad.addColorStop(0.55, '#E9E4DA');
  wallGrad.addColorStop(1, '#DFD8CB');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft natural window daylight falloff from top-left
  const sunGrad = ctx.createRadialGradient(W * 0.24, H * 0.18, 40, W * 0.45, H * 0.35, W * 0.85);
  sunGrad.addColorStop(0, 'rgba(255, 253, 248, 0.55)');
  sunGrad.addColorStop(1, 'rgba(255, 253, 248, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, W, H);

  // Clean light oak tabletop
  const tableY = Math.round(H * 0.79);
  const tableGrad = ctx.createLinearGradient(0, tableY, 0, H);
  tableGrad.addColorStop(0, '#E6D9C7');
  tableGrad.addColorStop(0.22, '#DBCBB4');
  tableGrad.addColorStop(1, '#CCB79B');
  ctx.fillStyle = tableGrad;
  ctx.fillRect(0, tableY, W, H - tableY);

  // Subtle wood grain & horizon line
  ctx.fillStyle = 'rgba(115, 96, 75, 0.16)';
  ctx.fillRect(0, tableY, W, 2);
  ctx.strokeStyle = 'rgba(130, 108, 84, 0.08)';
  ctx.lineWidth = 1.5;
  for (let y = tableY + 24; y < H; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.35, y - 4, W * 0.7, y + 5, W, y - 2);
    ctx.stroke();
  }
}

interface VaseMetrics {
  cx: number;
  topY: number;
  bottomY: number;
  vaseH: number;
  bodyW: number;
  mouthW: number;
}

function traceVasePath(
  ctx: CanvasRenderingContext2D,
  profile: VaseVisualProfile,
  m: VaseMetrics
) {
  const { cx, topY, bottomY, vaseH, bodyW, mouthW } = m;
  const halfMouth = mouthW / 2;
  const halfBody = bodyW / 2;
  const halfBase = Math.max(halfMouth * 0.65, halfBody * 0.68);

  ctx.beginPath();

  if (profile.silhouette === 'cylinder') {
    const r = Math.min(28, halfBody * 0.24);
    ctx.moveTo(cx - halfMouth, topY);
    ctx.lineTo(cx + halfMouth, topY);
    ctx.bezierCurveTo(
      cx + halfBody,
      topY + vaseH * 0.05,
      cx + halfBody,
      bottomY - r,
      cx + halfBody - r * 0.45,
      bottomY - 4
    );
    ctx.quadraticCurveTo(cx, bottomY + 12, cx - halfBody + r * 0.45, bottomY - 4);
    ctx.bezierCurveTo(
      cx - halfBody,
      bottomY - r,
      cx - halfBody,
      topY + vaseH * 0.05,
      cx - halfMouth,
      topY
    );
  } else if (profile.silhouette === 'wide-bowl') {
    ctx.moveTo(cx - halfMouth, topY);
    ctx.lineTo(cx + halfMouth, topY);
    ctx.bezierCurveTo(
      cx + halfBody * 1.15,
      topY + vaseH * 0.35,
      cx + halfBody * 0.95,
      bottomY - vaseH * 0.08,
      cx + halfBase * 0.78,
      bottomY
    );
    ctx.quadraticCurveTo(cx, bottomY + 10, cx - halfBase * 0.78, bottomY);
    ctx.bezierCurveTo(
      cx - halfBody * 0.95,
      bottomY - vaseH * 0.08,
      cx - halfBody * 1.15,
      topY + vaseH * 0.35,
      cx - halfMouth,
      topY
    );
  } else if (profile.silhouette === 'bottle') {
    const neckH = vaseH * 0.32;
    const neckHalf = halfMouth * 0.82;
    ctx.moveTo(cx - halfMouth, topY);
    ctx.lineTo(cx + halfMouth, topY);
    ctx.bezierCurveTo(
      cx + neckHalf,
      topY + neckH * 0.4,
      cx + neckHalf,
      topY + neckH,
      cx + halfBody * 0.92,
      topY + vaseH * 0.45
    );
    ctx.bezierCurveTo(
      cx + halfBody * 1.04,
      topY + vaseH * 0.65,
      cx + halfBody * 0.96,
      bottomY - 12,
      cx + halfBase,
      bottomY
    );
    ctx.quadraticCurveTo(cx, bottomY + 10, cx - halfBase, bottomY);
    ctx.bezierCurveTo(
      cx - halfBody * 0.96,
      bottomY - 12,
      cx - halfBody * 1.04,
      topY + vaseH * 0.65,
      cx - halfBody * 0.92,
      topY + vaseH * 0.45
    );
    ctx.bezierCurveTo(
      cx - neckHalf,
      topY + neckH,
      cx - neckHalf,
      topY + neckH * 0.4,
      cx - halfMouth,
      topY
    );
  } else {
    // Classic round-belly / tapered-neck / amphora ceramic silhouette
    const neckY = topY + vaseH * 0.27;
    const neckHalf = Math.max(halfMouth * 0.68, halfBody * 0.34);
    ctx.moveTo(cx - halfMouth, topY);
    ctx.lineTo(cx + halfMouth, topY);
    ctx.bezierCurveTo(
      cx + neckHalf * 0.95,
      topY + vaseH * 0.1,
      cx + neckHalf,
      neckY,
      cx + halfBody * 0.98,
      topY + vaseH * 0.56
    );
    ctx.bezierCurveTo(
      cx + halfBody * 1.05,
      topY + vaseH * 0.78,
      cx + halfBase * 1.15,
      bottomY - vaseH * 0.06,
      cx + halfBase * 0.85,
      bottomY
    );
    ctx.quadraticCurveTo(cx, bottomY + 10, cx - halfBase * 0.85, bottomY);
    ctx.bezierCurveTo(
      cx - halfBase * 1.15,
      bottomY - vaseH * 0.06,
      cx - halfBody * 1.05,
      topY + vaseH * 0.78,
      cx - halfBody * 0.98,
      topY + vaseH * 0.56
    );
    ctx.bezierCurveTo(
      cx - neckHalf,
      neckY,
      cx - neckHalf * 0.95,
      topY + vaseH * 0.1,
      cx - halfMouth,
      topY
    );
  }

  ctx.closePath();
}

function drawVaseInteriorOpening(
  ctx: CanvasRenderingContext2D,
  profile: VaseVisualProfile,
  m: VaseMetrics
) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(m.cx, m.topY + 3, m.mouthW * 0.5, Math.max(10, m.mouthW * 0.12), 0, 0, Math.PI * 2);
  const innerGrad = ctx.createLinearGradient(m.cx, m.topY - 8, m.cx, m.topY + 18);
  innerGrad.addColorStop(0, mixHex(profile.secondaryHex, '#2C2A27', 0.45));
  innerGrad.addColorStop(1, mixHex(profile.secondaryHex, '#181614', 0.72));
  ctx.fillStyle = innerGrad;
  ctx.fill();
  ctx.restore();
}

function drawVaseBody(
  ctx: CanvasRenderingContext2D,
  profile: VaseVisualProfile,
  m: VaseMetrics
) {
  // Contact shadow on tabletop
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    m.cx + 12,
    m.bottomY + 4,
    m.bodyW * 0.14,
    m.cx + 12,
    m.bottomY + 4,
    m.bodyW * 0.78
  );
  shadowGrad.addColorStop(0, 'rgba(62, 50, 38, 0.34)');
  shadowGrad.addColorStop(0.55, 'rgba(62, 50, 38, 0.14)');
  shadowGrad.addColorStop(1, 'rgba(62, 50, 38, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(m.cx + 12, m.bottomY + 4, m.bodyW * 0.75, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceVasePath(ctx, profile, m);

  // 3D cylindrical studio lighting gradient
  const leftX = m.cx - m.bodyW * 0.55;
  const rightX = m.cx + m.bodyW * 0.55;
  const bodyGrad = ctx.createLinearGradient(leftX, m.topY, rightX, m.topY + m.vaseH * 0.2);
  const highlight = mixHex(profile.primaryHex, '#FFFFFF', profile.finish === 'glossy-ceramic' ? 0.45 : 0.28);
  const midTone = profile.primaryHex;
  const shadowTone = mixHex(profile.secondaryHex, '#3A322C', 0.28);
  const rimBounce = mixHex(profile.primaryHex, '#FFFFFF', 0.12);

  if (profile.finish === 'glass') {
    bodyGrad.addColorStop(0, rgbaFromHex(highlight, 0.46));
    bodyGrad.addColorStop(0.28, rgbaFromHex(midTone, 0.22));
    bodyGrad.addColorStop(0.76, rgbaFromHex(shadowTone, 0.34));
    bodyGrad.addColorStop(1, rgbaFromHex(highlight, 0.48));
  } else {
    bodyGrad.addColorStop(0, mixHex(midTone, '#FFFFFF', 0.14));
    bodyGrad.addColorStop(0.24, highlight);
    bodyGrad.addColorStop(0.58, midTone);
    bodyGrad.addColorStop(0.88, shadowTone);
    bodyGrad.addColorStop(1, rimBounce);
  }

  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Clip interior for realistic material textures & vertical ambient occlusion
  ctx.clip();

  // Subtle vertical underside grounding shadow
  const vertShade = ctx.createLinearGradient(m.cx, m.topY, m.cx, m.bottomY);
  vertShade.addColorStop(0, 'rgba(255,255,255,0.06)');
  vertShade.addColorStop(0.75, 'rgba(0,0,0,0)');
  vertShade.addColorStop(1, 'rgba(38, 30, 24, 0.22)');
  ctx.fillStyle = vertShade;
  ctx.fillRect(m.cx - m.bodyW, m.topY, m.bodyW * 2, m.vaseH + 20);

  if (profile.finish === 'speckled-ceramic') {
    // Organic stoneware speckled mineral texture
    const rand = seededRand(4219);
    const speckCount = 1350;
    for (let i = 0; i < speckCount; i++) {
      const px = m.cx - m.bodyW * 0.56 + rand() * m.bodyW * 1.12;
      const py = m.topY + rand() * m.vaseH;
      const radius = 0.7 + rand() * 1.9;
      ctx.fillStyle =
        rand() > 0.42
          ? rgbaFromHex(profile.secondaryHex, 0.16 + rand() * 0.28)
          : 'rgba(255, 250, 246, 0.25)';
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (profile.finish === 'glossy-ceramic' || profile.finish === 'glass') {
    // Crisp curved window light highlight
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = Math.max(8, m.bodyW * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(m.cx - m.mouthW * 0.28, m.topY + m.vaseH * 0.12);
    ctx.quadraticCurveTo(
      m.cx - m.bodyW * 0.34,
      m.topY + m.vaseH * 0.52,
      m.cx - m.bodyW * 0.22,
      m.bottomY - m.vaseH * 0.14
    );
    ctx.stroke();
    ctx.restore();
  } else if (profile.finish === 'wood-rattan') {
    ctx.strokeStyle = rgbaFromHex(profile.secondaryHex, 0.28);
    ctx.lineWidth = 2;
    for (let y = m.topY + 12; y < m.bottomY; y += 12) {
      ctx.beginPath();
      ctx.moveTo(m.cx - m.bodyW * 0.6, y);
      ctx.quadraticCurveTo(m.cx, y + 6, m.cx + m.bodyW * 0.6, y);
      ctx.stroke();
    }
  }

  // Soft hairline vase contour
  traceVasePath(ctx, profile, m);
  ctx.strokeStyle = rgbaFromHex(profile.secondaryHex, 0.45);
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // Crisp front lip rim stroke so stems visibly emerge behind front rim
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(
    m.cx,
    m.topY + 3,
    m.mouthW * 0.5,
    Math.max(10, m.mouthW * 0.12),
    0,
    0.06 * Math.PI,
    0.94 * Math.PI
  );
  ctx.strokeStyle = mixHex(profile.primaryHex, '#FFFFFF', 0.32);
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  color: string,
  roundTip = false
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, length, 0);
  grad.addColorStop(0, mixHex(color, '#1E2D1E', 0.2));
  grad.addColorStop(0.65, color);
  grad.addColorStop(1, mixHex(color, '#FFFFFF', 0.18));

  ctx.fillStyle = grad;
  ctx.beginPath();
  if (roundTip) {
    // Silver-dollar eucalyptus rounded leaf
    ctx.ellipse(length * 0.52, 0, length * 0.5, width * 0.56, 0, 0, Math.PI * 2);
  } else {
    // Pointed botanical leaf
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(length * 0.25, -width * 0.65, length * 0.72, -width * 0.55, length, 0);
    ctx.bezierCurveTo(length * 0.72, width * 0.55, length * 0.25, width * 0.65, 0, 0);
  }
  ctx.closePath();
  ctx.fill();

  // Delicate center vein
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(length * 0.8, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBloom(
  ctx: CanvasRenderingContext2D,
  style: BotanicalFlowerStyle,
  x: number,
  y: number,
  radius: number,
  tiltRad: number,
  primaryHex: string,
  secondaryHex: string,
  centerHex: string,
  stemLeafHex: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad * 0.55);

  // Subtle ambient shadow behind bloom for depth
  ctx.shadowColor = 'rgba(28, 34, 29, 0.14)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  if (style === 'poppy-cup' || style === 'tulip-cup') {
    // Lush silk poppy / cupped petals with crinkled edges and dark velvet stamen center
    const petalCount = style === 'poppy-cup' ? 7 : 5;
    for (let layer = 0; layer < 2; layer++) {
      const rScale = layer === 0 ? 1.0 : 0.74;
      const count = layer === 0 ? petalCount : Math.max(4, petalCount - 1);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + layer * 0.45 - Math.PI / 2;
        ctx.save();
        ctx.rotate(a);
        const pGrad = ctx.createRadialGradient(0, -radius * 0.25, 2, 0, -radius * 0.45, radius * rScale);
        pGrad.addColorStop(0, mixHex(secondaryHex, '#200808', 0.25));
        pGrad.addColorStop(0.55, primaryHex);
        pGrad.addColorStop(1, mixHex(primaryHex, '#FFFFFF', layer === 1 ? 0.24 : 0.12));
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(
          -radius * 0.56 * rScale,
          -radius * 0.28 * rScale,
          -radius * 0.58 * rScale,
          -radius * 0.96 * rScale,
          0,
          -radius * 1.02 * rScale
        );
        ctx.bezierCurveTo(
          radius * 0.58 * rScale,
          -radius * 0.96 * rScale,
          radius * 0.56 * rScale,
          -radius * 0.28 * rScale,
          0,
          0
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    // Velvet textured center
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = style === 'poppy-cup' ? mixHex(centerHex, '#1C1410', 0.6) : centerHex;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mixHex(centerHex, '#F7D774', 0.65);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius * 0.24, Math.sin(a) * radius * 0.24, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'peony-ruffled' || style === 'rose-spiral' || style === 'chrysanthemum-petals') {
    const rings = style === 'chrysanthemum-petals' ? 4 : 3;
    for (let ring = 0; ring < rings; ring++) {
      const r = radius * (1 - ring * 0.22);
      const count = style === 'chrysanthemum-petals' ? 14 - ring * 2 : 9 - ring;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.42;
        ctx.save();
        ctx.rotate(a);
        const shade =
          ring === 0
            ? mixHex(primaryHex, '#FFFFFF', 0.16)
            : ring === 1
              ? primaryHex
              : mixHex(secondaryHex, primaryHex, 0.45);
        const grad = ctx.createLinearGradient(0, 0, 0, -r);
        grad.addColorStop(0, mixHex(secondaryHex, '#2A181C', 0.14));
        grad.addColorStop(0.6, shade);
        grad.addColorStop(1, mixHex(shade, '#FFFFFF', 0.25));
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (style === 'chrysanthemum-petals') {
          ctx.ellipse(0, -r * 0.55, r * 0.16, r * 0.52, 0, 0, Math.PI * 2);
        } else {
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(-r * 0.48, -r * 0.22, -r * 0.52, -r * 0.92, 0, -r);
          ctx.bezierCurveTo(r * 0.52, -r * 0.92, r * 0.48, -r * 0.22, 0, 0);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgbaFromHex(secondaryHex, 0.2);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = centerHex;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'hydrangea-cluster') {
    const rand = seededRand(Math.round(Math.abs(x * 13 + y * 7)));
    const florets = 22;
    for (let i = 0; i < florets; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * radius * 0.85;
      const fx = Math.cos(a) * d;
      const fy = Math.sin(a) * d;
      const fr = radius * (0.2 + rand() * 0.1);
      const col = i % 3 === 0 ? mixHex(primaryHex, '#FFFFFF', 0.22) : i % 3 === 1 ? primaryHex : secondaryHex;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = col;
      for (let p = 0; p < 4; p++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(0, -fr * 0.65, fr * 0.42, fr * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = centerHex;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (style === 'lily-star' || style === 'lotus-pointed') {
    const count = style === 'lotus-pointed' ? 10 : 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      ctx.save();
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(0, 0, 0, -radius * 1.15);
      grad.addColorStop(0, mixHex(secondaryHex, '#FFFFFF', 0.15));
      grad.addColorStop(0.65, primaryHex);
      grad.addColorStop(1, mixHex(primaryHex, '#FFFFFF', 0.25));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-radius * 0.28, -radius * 0.35, -radius * 0.26, -radius * 0.85, 0, -radius * 1.15);
      ctx.bezierCurveTo(radius * 0.26, -radius * 0.85, radius * 0.28, -radius * 0.35, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = centerHex;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'berry-twig') {
    ctx.shadowColor = 'transparent';
    const rand = seededRand(Math.round(Math.abs(x * 17 + y * 11)));
    for (let i = 0; i < 11; i++) {
      const bx = (rand() - 0.5) * radius * 1.3;
      const by = (rand() - 0.5) * radius * 1.4;
      ctx.strokeStyle = stemLeafHex;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.5);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
      ctx.beginPath();
      ctx.arc(bx, by, radius * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(bx - 2, by - 2, radius * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawOrchidBloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  primaryHex: string,
  secondaryHex: string,
  centerHex: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(30, 36, 32, 0.12)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  // Back sepals
  const sepalAngles = [-Math.PI / 2, Math.PI * 0.72, Math.PI * 0.28];
  ctx.fillStyle = mixHex(primaryHex, secondaryHex, 0.22);
  for (const a of sepalAngles) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.52, size * 0.3, size * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Broad butterfly side petals
  ctx.fillStyle = primaryHex;
  ctx.strokeStyle = rgbaFromHex(mixHex(secondaryHex, '#8A8178', 0.45), 0.38);
  ctx.lineWidth = 1.25;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * 1.12);
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.54, size * 0.44, size * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Lip / golden throat
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = centerHex;
  ctx.beginPath();
  ctx.ellipse(0, size * 0.14, size * 0.2, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

interface StemGeometry {
  flower: FlowerAnalysis;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  ctrlX: number;
  ctrlY: number;
  vaseH: number;
}

function getBezierPointAndTangent(g: StemGeometry, t: number) {
  const inv = 1 - t;
  const x = inv * inv * g.startX + 2 * inv * t * g.ctrlX + t * t * g.endX;
  const y = inv * inv * g.startY + 2 * inv * t * g.ctrlY + t * t * g.endY;
  const dx = 2 * inv * (g.ctrlX - g.startX) + 2 * t * (g.endX - g.ctrlX);
  const dy = 2 * inv * (g.ctrlY - g.startY) + 2 * t * (g.endY - g.ctrlY);
  return { x, y, tan: Math.atan2(dy, dx) };
}

function drawBotanicalStemBase(ctx: CanvasRenderingContext2D, g: StemGeometry) {
  const profile = normalizeFlowerProfile(g.flower.visualProfile, g.flower.role);

  // Draw curved wire-like stem tucked into the vase mouth
  ctx.save();
  ctx.strokeStyle = profile.stemLeafHex;
  ctx.lineWidth = g.flower.role === 'la-dem' ? 3.8 : 5.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(g.startX, g.startY);
  ctx.quadraticCurveTo(g.ctrlX, g.ctrlY, g.endX, g.endY);
  ctx.stroke();
  ctx.restore();

  // Foliage branch (airy eucalyptus or fern)
  if (profile.botanicalStyle === 'eucalyptus-leaves' || profile.botanicalStyle === 'fern-greenery') {
    const isRound = profile.botanicalStyle === 'eucalyptus-leaves';
    const pairs = isRound ? 5 : 8;
    const leafCol = profile.petalPrimaryHex || profile.stemLeafHex;
    const altCol = mixHex(leafCol, profile.petalSecondaryHex, 0.35);
    for (let i = 1; i <= pairs; i++) {
      const t = 0.24 + (i / (pairs + 0.6)) * 0.72;
      const ptL = getBezierPointAndTangent(g, t);
      const ptR = getBezierPointAndTangent(g, Math.min(0.98, t + (isRound ? 0.03 : 0)));
      const sizeScale = 1.0 - (i / (pairs + 1)) * 0.42;
      const leafLen = g.vaseH * (isRound ? 0.135 : 0.175) * sizeScale * profile.bloomScale;
      const leafW = leafLen * (isRound ? 0.82 : 0.34);

      drawLeaf(ctx, ptL.x, ptL.y, ptL.tan - 0.92, leafLen, leafW, leafCol, isRound);
      drawLeaf(ctx, ptR.x, ptR.y, ptR.tan + 0.92, leafLen * 0.95, leafW * 0.95, altCol, isRound);
    }
    const tip = getBezierPointAndTangent(g, 1);
    drawLeaf(
      ctx,
      tip.x,
      tip.y,
      tip.tan,
      g.vaseH * 0.075 * profile.bloomScale,
      g.vaseH * 0.062 * profile.bloomScale,
      leafCol,
      isRound
    );
    return;
  }

  // Orchid basal leaves
  if (profile.botanicalStyle === 'orchid-branch') {
    const basePt = getBezierPointAndTangent(g, 0.22);
    drawLeaf(ctx, basePt.x, basePt.y, basePt.tan - 0.65, g.vaseH * 0.21, g.vaseH * 0.065, profile.stemLeafHex, false);
    drawLeaf(ctx, basePt.x, basePt.y, basePt.tan + 0.65, g.vaseH * 0.19, g.vaseH * 0.06, profile.stemLeafHex, false);
    return;
  }

  // Stemmed flower foliage leaves below the bloom
  [0.36, 0.6].forEach((t, idx) => {
    const pt = getBezierPointAndTangent(g, t);
    const leafLen = g.vaseH * (0.18 - idx * 0.03);
    const leafW = leafLen * 0.42;
    drawLeaf(ctx, pt.x, pt.y, pt.tan - 0.82, leafLen, leafW, profile.stemLeafHex, false);
    drawLeaf(
      ctx,
      pt.x,
      pt.y,
      pt.tan + 0.82,
      leafLen * 0.92,
      leafW * 0.92,
      mixHex(profile.stemLeafHex, '#203020', 0.14),
      false
    );
  });
}

function drawBotanicalBloomHead(ctx: CanvasRenderingContext2D, g: StemGeometry) {
  const profile = normalizeFlowerProfile(g.flower.visualProfile, g.flower.role);

  if (profile.botanicalStyle === 'eucalyptus-leaves' || profile.botanicalStyle === 'fern-greenery') {
    return;
  }

  if (profile.botanicalStyle === 'orchid-branch') {
    const bloomTs = [0.46, 0.59, 0.72, 0.84];
    bloomTs.forEach((t, idx) => {
      const pt = getBezierPointAndTangent(g, t);
      const bSize = g.vaseH * (0.14 - idx * 0.014) * profile.bloomScale;
      drawOrchidBloom(
        ctx,
        pt.x,
        pt.y,
        bSize,
        pt.tan + Math.PI / 2 + (idx % 2 === 0 ? 0.2 : -0.2),
        profile.petalPrimaryHex,
        profile.petalSecondaryHex,
        profile.centerHex
      );
    });

    [0.91, 0.96, 1.0].forEach((t, idx) => {
      const pt = getBezierPointAndTangent(g, t);
      const r = Math.max(5.5, g.vaseH * (0.028 - idx * 0.005));
      ctx.fillStyle = mixHex(profile.stemLeafHex, profile.petalPrimaryHex, 0.45);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    return;
  }

  const tip = getBezierPointAndTangent(g, 1);
  const bloomRadius = g.vaseH * 0.175 * profile.bloomScale;
  drawBloom(
    ctx,
    profile.botanicalStyle,
    g.endX,
    g.endY,
    bloomRadius,
    tip.tan + Math.PI / 2,
    profile.petalPrimaryHex,
    profile.petalSecondaryHex,
    profile.centerHex,
    profile.stemLeafHex
  );
}

function drawProportionGuides(
  ctx: CanvasRenderingContext2D,
  m: VaseMetrics,
  plan: ArrangementPlan,
  vaseHeightCm: number
) {
  const totalTopY = Math.max(70, m.bottomY - m.vaseH * plan.totalHeightRatio);

  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = 'rgba(31, 94, 67, 0.48)';
  ctx.lineWidth = 2;

  // Vase height reference line
  ctx.beginPath();
  ctx.moveTo(44, m.topY);
  ctx.lineTo(W - 44, m.topY);
  ctx.stroke();

  // Total arrangement height reference line
  ctx.beginPath();
  ctx.moveTo(44, totalTopY);
  ctx.lineTo(W - 44, totalTopY);
  ctx.stroke();

  // Left vertical dimension bar
  ctx.setLineDash([]);
  ctx.strokeStyle = '#1F5E43';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(64, totalTopY);
  ctx.lineTo(64, m.bottomY);
  ctx.stroke();

  // End ticks
  [totalTopY, m.topY, m.bottomY].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(54, y);
    ctx.lineTo(74, y);
    ctx.stroke();
  });

  // Crisp readable Vietnamese dimension labels
  const drawTag = (text: string, x: number, y: number) => {
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    const padX = 12;
    const textW = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y - 18, textW + padX * 2, 36, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(31, 94, 67, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1F5E43';
    ctx.fillText(text, x + padX, y + 7);
  };

  drawTag(`Tổng cao ~${plan.targetHeightCm} cm (${plan.totalHeightRatio}× bình)`, 86, totalTopY + 4);
  drawTag(`Miệng bình (~${vaseHeightCm} cm)`, 86, m.topY + 4);
  ctx.restore();
}

export interface BotanicalRenderParams {
  analysis: AnalysisResult;
  plan: ArrangementPlan;
  variationSeed?: number;
  showGuides?: boolean;
}

/**
 * 100% Free Botanical Studio Arrangement Renderer.
 * Renders a clean, crisp 3:4 editorial studio illustration directly from Gemini's free
 * color/silhouette/species analysis of the user's real vase & flowers — never leaving
 * messy photo backgrounds or rectangular cutouts.
 */
export function renderBotanicalArrangement(params: BotanicalRenderParams): string {
  const { analysis, plan, variationSeed = 0, showGuides = false } = params;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ vẽ hình minh họa.');
  }

  drawStudioBackground(ctx);

  const vaseProfile = normalizeVaseProfile(analysis.vase.visualProfile);

  // Compute balanced, generous vase dimensions proportional to height & mouth width
  const vaseH = Math.round(
    H * Math.min(0.42, Math.max(0.32, 0.62 / Math.max(1.35, plan.totalHeightRatio)))
  );
  const mouthRatio = Math.max(
    0.28,
    Math.min(0.86, (analysis.vase.mouthWidthCm || 10) / Math.max(12, analysis.vase.estimatedHeightCm || 26))
  );
  const mouthW = Math.round(vaseH * mouthRatio);
  const bodyW =
    vaseProfile.silhouette === 'cylinder'
      ? Math.round(mouthW * 1.06)
      : Math.round(Math.max(mouthW * 1.46, vaseH * 0.64));

  const metrics: VaseMetrics = {
    cx: Math.round(W / 2),
    bottomY: Math.round(H * 0.91),
    topY: Math.round(H * 0.91) - vaseH,
    vaseH,
    bodyW: Math.min(Math.round(W * 0.5), bodyW),
    mouthW: Math.min(Math.round(W * 0.36), Math.max(102, mouthW)),
  };

  // 1. Draw interior dark mouth opening
  drawVaseInteriorOpening(ctx, vaseProfile, metrics);

  // 2. Compute exact stem placements matching Step 3's plan 1-to-1
  const slots = computeArrangementStemSlots(plan.placements, variationSeed);
  const flowerById = new Map(analysis.flowers.map((f) => [f.id, f]));

  const geometries: StemGeometry[] = [];
  for (const slot of slots) {
    const flower = flowerById.get(slot.flowerId);
    if (!flower) continue;

    // Keep all stems tucked cleanly INSIDE the vase mouth opening
    const startX = metrics.cx + slot.mouthOffsetNorm * (metrics.mouthW * 0.34);
    const startY = metrics.topY + 18;
    const stemLen = metrics.vaseH * slot.heightAboveRimRatio;
    const rad = ((slot.angleDeg - 90) * Math.PI) / 180;
    const endX = startX + Math.cos(rad) * stemLen;
    const endY = startY + Math.sin(rad) * stemLen;

    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2;
    const perpX = -(endY - startY) * 0.16 * slot.curveBend;
    const perpY = (endX - startX) * 0.08 * Math.abs(slot.curveBend);

    geometries.push({
      flower,
      startX,
      startY,
      endX,
      endY,
      ctrlX: midX + perpX,
      ctrlY: midY - Math.abs(perpY),
      vaseH: metrics.vaseH,
    });
  }

  // Pass A: Draw ALL stems & foliage emerging from inside the vase opening
  for (const g of geometries) {
    drawBotanicalStemBase(ctx, g);
  }

  // Pass B: Draw vase body in front of every stem base so zero stems overlap the ceramic lip
  drawVaseBody(ctx, vaseProfile, metrics);

  // Pass C: Draw bloom heads in depth order (back -> mid -> front) for clean 3D floral layering
  for (const g of geometries) {
    drawBotanicalBloomHead(ctx, g);
  }

  // Optional proportion guide lines
  if (showGuides) {
    drawProportionGuides(ctx, metrics, plan, analysis.vase.estimatedHeightCm);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}
