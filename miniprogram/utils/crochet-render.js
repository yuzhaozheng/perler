// 毛线钩织立体预览：Canvas 2D 正交投影渲染器（替代 Web 端 three.js，零依赖）
// 直接消费 geometry3d 的 tube / core / cap / slab 数据，用画家算法按深度排序绘制。
const Engine = require('../lib/engine.js');
const C = Engine.crochet;
const P = Engine.pindou;

const TAU = Math.PI * 2;

function shadeColor(hex, k, mixWhite) {
  const rgb = P.hexToRgb(hex);
  const w = mixWhite || 0;
  const r = rgb.r * k * (1 - w) + 255 * w;
  const g = rgb.g * k * (1 - w) + 255 * w;
  const b = rgb.b * k * (1 - w) + 255 * w;
  return P.rgbToHex(r, g, b);
}

/** 解析整份文档并生成各部件几何（带缝合摆位偏移） */
function buildScene(doc, activeIndex) {
  const analyses = doc.parts.map((p) => C.analyzePart(p, doc));
  const inputs = doc.parts.map((p, i) => ({ id: p.id, name: p.name, parsed: analyses[i].parsed }));
  const placements = C.computePlacements(inputs, doc.attaches);
  const parts = analyses.map((a, i) => {
    const pl = placements.get(doc.parts[i].id);
    const offset = pl && pl.offset ? pl.offset : { x: 0, y: 0, z: 0 };
    const geo = C.buildPartGeometry(a.parsed, { offset, scale: 1 });
    return { geo, offset, isActive: i === activeIndex };
  });
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let tubeCount = 0;
  for (const part of parts) {
    const b = part.geo.bounds;
    minX = Math.min(minX, b.cx - b.radius);
    maxX = Math.max(maxX, b.cx + b.radius);
    minY = Math.min(minY, b.minY);
    maxY = Math.max(maxY, b.maxY);
    minZ = Math.min(minZ, b.cz - b.radius);
    maxZ = Math.max(maxZ, b.cz + b.radius);
    tubeCount += part.geo.tubes.length;
  }
  if (!isFinite(minX)) {
    minX = -1;
    maxX = 1;
    minY = -1;
    maxY = 1;
    minZ = -1;
    maxZ = 1;
  }
  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
  const radius = Math.max(1, 0.5 * Math.hypot(dx, dy, dz));
  const flat = analyses[activeIndex] && analyses[activeIndex].parsed.rounds.some((r) => r.flat);
  return { analyses, parts, center, radius, tubeCount, flat, attaches: doc.attaches || [] };
}

function projectPoint(p, center) {
  return { x: p.x - center.x, y: p.y - center.y, z: p.z - center.z };
}

function makeProjector(view, width, height, scene, zoom) {
  const az = ((view.az || 0) * Math.PI) / 180;
  const el = ((view.el || 0) * Math.PI) / 180;
  const cosAz = Math.cos(az);
  const sinAz = Math.sin(az);
  const cosEl = Math.cos(el);
  const sinEl = Math.sin(el);
  const scale = (Math.min(width, height) * 0.5 * 0.86 * (zoom || 1)) / scene.radius;
  const cx = width / 2;
  const cy = height / 2;
  return {
    scale,
    project(p) {
      const x = p.x - scene.center.x;
      const y = p.y - scene.center.y;
      const z = p.z - scene.center.z;
      const x1 = x * cosAz + z * sinAz;
      const z1 = -x * sinAz + z * cosAz;
      const y2 = y * cosEl - z1 * sinEl;
      const z2 = y * sinEl + z1 * cosEl;
      return { sx: cx + x1 * scale, sy: cy - y2 * scale, depth: z2 };
    },
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Catmull-Rom 采样 tube 中心线 */
function sampleTube(points) {
  if (points.length < 2) return points;
  const out = [];
  const n = points.length;
  const perSeg = 3;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      out.push({
        x: catmull(p0.x, p1.x, p2.x, p3.x, t),
        y: catmull(p0.y, p1.y, p2.y, p3.y, t),
        z: catmull(p0.z, p1.z, p2.z, p3.z, t),
      });
    }
  }
  out.push(points[n - 1]);
  return out;
}

function convexHull(pts) {
  const arr = pts.slice().sort((a, b) => a.sx - b.sx || a.sy - b.sy);
  if (arr.length <= 2) return arr;
  const cross = (o, a, b) => (a.sx - o.sx) * (b.sy - o.sy) - (a.sy - o.sy) * (b.sx - o.sx);
  const lower = [];
  for (const p of arr) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * 绘制立体预览。
 * opts: { width, height, dpr, scene, view:{az,el,zoom}, highlight:{round,selected}|null, practice:boolean }
 */
function drawScene(ctx, opts) {
  const { width, height, dpr, scene, view, highlight, practice, markers } = opts;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#F3EEE3';
  ctx.fillRect(0, 0, width, height);

  const proj = makeProjector(view, width, height, scene, view.zoom);
  const scale = proj.scale;
  const prims = [];

  const pushRingCylinder = (ox, oz, ring, isActive, shaded) => {
    const segs = 18;
    const pts = [];
    let depth = 0;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU;
      const p = proj.project({ x: ox + Math.cos(a) * ring.rTop, y: ring.y + ring.h / 2, z: oz + Math.sin(a) * ring.rTop });
      pts.push(p);
      depth += p.depth;
    }
    for (let k = segs - 1; k >= 0; k--) {
      const a = (k / segs) * TAU;
      const p = proj.project({ x: ox + Math.cos(a) * ring.rBottom, y: ring.y - ring.h / 2, z: oz + Math.sin(a) * ring.rBottom });
      pts.push(p);
      depth += p.depth;
    }
    depth /= segs * 2;
    prims.push({
      depth: depth - 0.15,
      draw() {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          if (i === 0) ctx.moveTo(pts[i].sx, pts[i].sy);
          else ctx.lineTo(pts[i].sx, pts[i].sy);
        }
        ctx.closePath();
        ctx.fillStyle = shaded;
        ctx.fill();
      },
    });
  };

  const pushCap = (ox, oz, cap, isActive, shaded) => {
    const segs = 18;
    const pts = [];
    let depth = 0;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU;
      const r = cap.r * 0.98;
      const yy = cap.y + (cap.up ? 1 : -1) * cap.squash * cap.r * 0.28;
      const p = proj.project({ x: ox + Math.cos(a) * r, y: yy, z: oz + Math.sin(a) * r });
      pts.push(p);
      depth += p.depth;
    }
    depth /= segs;
    prims.push({
      depth: depth - 0.1,
      draw() {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          if (i === 0) ctx.moveTo(pts[i].sx, pts[i].sy);
          else ctx.lineTo(pts[i].sx, pts[i].sy);
        }
        ctx.closePath();
        ctx.fillStyle = shaded;
        ctx.fill();
      },
    });
  };

  const pushSlab = (slab, shaded) => {
    const hw = slab.w / 2;
    const hh = slab.h / 2;
    const hd = slab.d / 2;
    const corners = [];
    for (let ix = 0; ix < 2; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        for (let iz = 0; iz < 2; iz++) {
          corners.push(
            proj.project({
              x: slab.x + (ix ? hw : -hw),
              y: slab.y + (iy ? hh : -hh),
              z: slab.z + (iz ? hd : -hd),
            }),
          );
        }
      }
    }
    const hull = convexHull(corners);
    const c = proj.project({ x: slab.x, y: slab.y, z: slab.z });
    prims.push({
      depth: c.depth - 0.25,
      draw() {
        if (hull.length < 3) return;
        ctx.beginPath();
        for (let i = 0; i < hull.length; i++) {
          if (i === 0) ctx.moveTo(hull[i].sx, hull[i].sy);
          else ctx.lineTo(hull[i].sx, hull[i].sy);
        }
        ctx.closePath();
        ctx.fillStyle = shaded;
        ctx.fill();
      },
    });
  };

  // 收集所有图元
  for (const part of scene.parts) {
    const { geo, offset, isActive } = part;
    const dimK = isActive ? 1 : 0.94;
    const mixW = isActive ? 0 : 0.12;

    for (const ring of geo.core) {
      pushRingCylinder(offset.x, offset.z, ring, isActive, shadeColor(ring.color, 0.84 * dimK, mixW));
    }
    for (const cap of geo.caps) {
      pushCap(offset.x, offset.z, cap, isActive, shadeColor(cap.color, 0.9 * dimK, mixW));
    }
    for (const slab of geo.slabs) {
      pushSlab(slab, shadeColor(slab.color, 0.88 * dimK, mixW));
    }

    for (const tube of geo.tubes) {
      const pts3 = sampleTube(tube.points);
      const projected = pts3.map((p) => proj.project(p));
      const crestIdx = Math.min(projected.length - 1, Math.floor(projected.length / 2));
      const depth = projected[crestIdx].depth;
      const width = Math.max(1.1, tube.radius * 2 * scale * 0.94);
      const color = shadeColor(tube.color, dimK, mixW);
      const isHighlighted = isActive && highlight && highlight.selected !== null && tube.round === highlight.round && tube.index === highlight.selected;
      prims.push({
        depth,
        draw() {
          ctx.beginPath();
          for (let i = 0; i < projected.length; i++) {
            if (i === 0) ctx.moveTo(projected[i].sx, projected[i].sy);
            else ctx.lineTo(projected[i].sx, projected[i].sy);
          }
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.stroke();
          // 毛线高光细线
          if (width > 3) {
            ctx.beginPath();
            for (let i = 0; i < projected.length; i++) {
              const px = projected[i].sx - width * 0.12;
              const py = projected[i].sy - width * 0.16;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = 'rgba(255,255,255,0.20)';
            ctx.lineWidth = Math.max(0.8, width * 0.3);
            ctx.stroke();
          }
        },
      });
      if (isHighlighted) {
        prims.push({
          depth: depth + 1000,
          draw() {
            ctx.beginPath();
            for (let i = 0; i < projected.length; i++) {
              if (i === 0) ctx.moveTo(projected[i].sx, projected[i].sy);
              else ctx.lineTo(projected[i].sx, projected[i].sy);
            }
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#F07818';
            ctx.lineWidth = width + 2.4;
            ctx.globalAlpha = 0.5;
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.strokeStyle = '#FFE08A';
            ctx.lineWidth = width;
            ctx.stroke();
          },
        });
      }
    }
  }

  prims.sort((a, b) => a.depth - b.depth);
  for (const p of prims) p.draw();

  // 来源针 / 缝合点等辅助标记
  const activePart = scene.parts[opts.activeIndex != null ? opts.activeIndex : 0];
  if (activePart && markers && markers.length) {
    for (const mk of markers) {
      const id = C.stitchId(mk.round, mk.index);
      const top = activePart.geo.tops.get(id);
      const hole = activePart.geo.holes.get(id);
      const anchor = mk.anchor === 'hole' ? hole : top;
      if (!anchor) continue;
      const p = proj.project(anchor);
      const r = Math.max(2.6, scale * (mk.anchor === 'hole' ? 0.17 : 0.15));
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, TAU);
      ctx.fillStyle = mk.color || '#2FA36B';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // 高亮当前针的入针孔与顶部
  if (highlight && highlight.selected !== null) {
    const part = activePart;
    if (part) {
      const id = C.stitchId(highlight.round, highlight.selected);
      const hole = part.geo.holes.get(id);
      const top = part.geo.tops.get(id);
      if (hole && top) {
        const ph = proj.project(hole);
        const pt = proj.project(top);
        ctx.save();
        if (ctx.setLineDash) ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(36,24,18,0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ph.sx, ph.sy);
        ctx.lineTo(pt.sx, pt.sy);
        ctx.stroke();
        ctx.restore();
        const r = Math.max(3.2, scale * 0.22);
        ctx.fillStyle = '#3E9B5F';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ph.sx, ph.sy, r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F08A24';
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        if (practice) {
          ctx.fillStyle = '#241812';
          ctx.font = '700 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('入针', ph.sx, ph.sy - r - 4);
          ctx.fillText('顶部', pt.sx, pt.sy - r - 4);
        }
      }
    }
  }
}

/**
 * 屏幕坐标命中测试：把当前部件每根线圈的顶点投影到屏幕，返回最近的一针。
 * 返回 { round, index, dist } 或 null。
 */
function hitTest(scene, activeIndex, view, width, height, x, y) {
  const part = scene.parts[activeIndex != null ? activeIndex : 0];
  if (!part) return null;
  const proj = makeProjector(view, width, height, scene, view.zoom);
  let best = null;
  let bestD = Infinity;
  for (const tube of part.geo.tubes) {
    const pts = sampleTube(tube.points);
    for (const pt of pts) {
      const p = proj.project(pt);
      const d = Math.hypot(p.sx - x, p.sy - y);
      if (d < bestD) {
        bestD = d;
        best = { round: tube.round, index: tube.index };
      }
    }
  }
  if (!best) return null;
  const threshold = Math.max(12, (Math.max(1.1, 0.8 * proj.scale)) * 1.6);
  if (bestD > threshold) return null;
  return { round: best.round, index: best.index, dist: bestD };
}

module.exports = { buildScene, drawScene, shadeColor, hitTest };
