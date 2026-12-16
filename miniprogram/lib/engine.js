Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
// \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, flags) => {
	let target = Object.setPrototypeOf({}, null);
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return flags & 2 ? target : Object.preventExtensions(target);
};
// src/engine/color.ts
var color_exports = /* @__PURE__ */ __exportAll({
	INK_DARK: () => INK_DARK,
	INK_LIGHT: () => INK_LIGHT,
	clamp: () => clamp$1,
	contrastInk: () => contrastInk,
	deltaE2000: () => deltaE2000,
	deltaE2000v: () => deltaE2000v,
	hexToLab: () => hexToLab,
	hexToRgb: () => hexToRgb$1,
	hueSortKey: () => hueSortKey,
	isHexColor: () => isHexColor,
	labToRgb: () => labToRgb,
	linearToSrgb: () => linearToSrgb,
	mixHex: () => mixHex,
	normalizeHex: () => normalizeHex,
	relativeLuminance: () => relativeLuminance,
	rgbToHex: () => rgbToHex$1,
	rgbToHsl: () => rgbToHsl,
	rgbToLab: () => rgbToLab,
	srgbToLinear: () => srgbToLinear
});
function clamp$1(v, min, max) {
	return v < min ? min : v > max ? max : v;
}
function isHexColor(s) {
	return /^#[0-9a-fA-F]{6}$/.test(s);
}
function normalizeHex(s) {
	let v = s.trim();
	if (!v.startsWith("#")) v = "#" + v;
	if (/^#[0-9a-fA-F]{3}$/.test(v)) v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
	return isHexColor(v) ? v.toUpperCase() : null;
}
function hexToRgb$1(hex) {
	var _normalizeHex;
	const v = (_normalizeHex = normalizeHex(hex)) !== null && _normalizeHex !== void 0 ? _normalizeHex : "#000000";
	return {
		r: parseInt(v.slice(1, 3), 16),
		g: parseInt(v.slice(3, 5), 16),
		b: parseInt(v.slice(5, 7), 16)
	};
}
function rgbToHex$1(r, g, b) {
	const h = (n) => clamp$1(Math.round(n), 0, 255).toString(16).padStart(2, "0");
	return ("#" + h(r) + h(g) + h(b)).toUpperCase();
}
function srgbToLinear(c) {
	const v = c / 255;
	return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
}
function linearToSrgb(v) {
	return clamp$1((v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055) * 255, 0, 255);
}
var XN = .95047;
var YN = 1;
var ZN = 1.08883;
function labF(t) {
	return t > .008856451679035631 ? Math.cbrt(t) : 7.787037037037037 * t + 16 / 116;
}
function rgbToLab(r, g, b) {
	const rl = srgbToLinear(r);
	const gl = srgbToLinear(g);
	const bl = srgbToLinear(b);
	const x = (.4124564 * rl + .3575761 * gl + .1804375 * bl) / XN;
	const y = (.2126729 * rl + .7151522 * gl + .072175 * bl) / YN;
	const z = (.0193339 * rl + .119192 * gl + .9503041 * bl) / ZN;
	const fx = labF(x);
	const fy = labF(y);
	const fz = labF(z);
	return {
		L: 116 * fy - 16,
		a: 500 * (fx - fy),
		b: 200 * (fy - fz)
	};
}
function labToRgb(L, a, b) {
	const fy = (L + 16) / 116;
	const fx = fy + a / 500;
	const fz = fy - b / 200;
	const inv = (t) => t * t * t > .008856451679035631 ? t * t * t : (t - 16 / 116) / 7.787037037037037;
	const x = inv(fx) * XN;
	const y = inv(fy) * YN;
	const z = inv(fz) * ZN;
	const rl = 3.2404542 * x - 1.5371385 * y - .4985314 * z;
	const gl = -.969266 * x + 1.8760108 * y + .041556 * z;
	const bl = .0556434 * x - .2040259 * y + 1.0572252 * z;
	return {
		r: linearToSrgb(rl),
		g: linearToSrgb(gl),
		b: linearToSrgb(bl)
	};
}
function hexToLab(hex) {
	const { r, g, b } = hexToRgb$1(hex);
	return rgbToLab(r, g, b);
}
var DEG = Math.PI / 180;
var POW25_7 = 6103515625;
function deltaE2000v(L1, a1, b1, L2, a2, b2) {
	const Cm = (Math.sqrt(a1 * a1 + b1 * b1) + Math.sqrt(a2 * a2 + b2 * b2)) / 2;
	const Cm7 = Math.pow(Cm, 7);
	const G = .5 * (1 - Math.sqrt(Cm7 / (Cm7 + POW25_7)));
	const a1p = (1 + G) * a1;
	const a2p = (1 + G) * a2;
	const C1p = Math.sqrt(a1p * a1p + b1 * b1);
	const C2p = Math.sqrt(a2p * a2p + b2 * b2);
	let h1p = C1p === 0 ? 0 : Math.atan2(b1, a1p);
	if (h1p < 0) h1p += 2 * Math.PI;
	let h2p = C2p === 0 ? 0 : Math.atan2(b2, a2p);
	if (h2p < 0) h2p += 2 * Math.PI;
	const dLp = L2 - L1;
	const dCp = C2p - C1p;
	let dhp = 0;
	if (C1p * C2p !== 0) {
		dhp = h2p - h1p;
		if (dhp > Math.PI) dhp -= 2 * Math.PI;
		else if (dhp < -Math.PI) dhp += 2 * Math.PI;
	}
	const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp / 2);
	const Lpm = (L1 + L2) / 2;
	const Cpm = (C1p + C2p) / 2;
	let hpm;
	if (C1p * C2p === 0) hpm = h1p + h2p;
	else if (Math.abs(h1p - h2p) <= Math.PI) hpm = (h1p + h2p) / 2;
	else if (h1p + h2p < 2 * Math.PI) hpm = (h1p + h2p + 2 * Math.PI) / 2;
	else hpm = (h1p + h2p - 2 * Math.PI) / 2;
	const T = 1 - .17 * Math.cos(hpm - 30 * DEG) + .24 * Math.cos(2 * hpm) + .32 * Math.cos(3 * hpm + 6 * DEG) - .2 * Math.cos(4 * hpm - 63 * DEG);
	const dx = (hpm / DEG - 275) / 25;
	const dTheta = 30 * DEG * Math.exp(-dx * dx);
	const Cpm7 = Math.pow(Cpm, 7);
	const Rc = 2 * Math.sqrt(Cpm7 / (Cpm7 + POW25_7));
	const Lm = Lpm - 50;
	const Sl = 1 + .015 * Lm * Lm / Math.sqrt(20 + Lm * Lm);
	const Sc = 1 + .045 * Cpm;
	const Sh = 1 + .015 * Cpm * T;
	const Rt = -Math.sin(2 * dTheta) * Rc;
	const tL = dLp / Sl;
	const tC = dCp / Sc;
	const tH = dHp / Sh;
	return Math.sqrt(tL * tL + tC * tC + tH * tH + Rt * tC * tH);
}
function deltaE2000(l1, l2) {
	return deltaE2000v(l1.L, l1.a, l1.b, l2.L, l2.a, l2.b);
}
function relativeLuminance(r, g, b) {
	return .2126 * srgbToLinear(r) + .7152 * srgbToLinear(g) + .0722 * srgbToLinear(b);
}
var INK_DARK = "#241812";
var INK_LIGHT = "#FFFDF6";
function contrastInk(hex) {
	const { r, g, b } = hexToRgb$1(hex);
	return relativeLuminance(r, g, b) > .34 ? INK_DARK : INK_LIGHT;
}
function mixHex(a, b, t) {
	const ca = hexToRgb$1(a);
	const cb = hexToRgb$1(b);
	return rgbToHex$1(ca.r + (cb.r - ca.r) * t, ca.g + (cb.g - ca.g) * t, ca.b + (cb.b - ca.b) * t);
}
function rgbToHsl(r, g, b) {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	let h = 0;
	let s = 0;
	const d = max - min;
	if (d !== 0) {
		s = l > .5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case rn:
				h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
				break;
			case gn:
				h = ((bn - rn) / d + 2) * 60;
				break;
			default: h = ((rn - gn) / d + 4) * 60;
		}
	}
	return {
		h,
		s,
		l
	};
}
function hueSortKey(hex) {
	const { r, g, b } = hexToRgb$1(hex);
	const { h, s, l } = rgbToHsl(r, g, b);
	if (s < .08 || l < .06 || l > .96) return -1 + l;
	return h;
}
var palettes_default = {
	version: 1,
	palettes: [
		{
			"id": "mard",
			"name": "MARD 全套 291 色",
			"short": "MARD 291",
			"group": "MARD",
			"brand": "MARD",
			"series": "291-color reference",
			"sizeMm": 5,
			"notes": "221 classic colors plus 70 special-effect screen approximations.",
			"colors": [
				{
					"code": "A1",
					"name": "A1",
					"hex": "#F9F0CD",
					"finish": "solid"
				},
				{
					"code": "A2",
					"name": "A2",
					"hex": "#FBFBD4",
					"finish": "solid"
				},
				{
					"code": "A3",
					"name": "A3",
					"hex": "#FAFC9F",
					"finish": "solid"
				},
				{
					"code": "A4",
					"name": "A4",
					"hex": "#FFE953",
					"finish": "solid"
				},
				{
					"code": "A5",
					"name": "A5",
					"hex": "#F4D738",
					"finish": "solid"
				},
				{
					"code": "A6",
					"name": "A6",
					"hex": "#FDAD49",
					"finish": "solid"
				},
				{
					"code": "A7",
					"name": "A7",
					"hex": "#FF7C2F",
					"finish": "solid"
				},
				{
					"code": "A8",
					"name": "A8",
					"hex": "#EACA49",
					"finish": "solid"
				},
				{
					"code": "A9",
					"name": "A9",
					"hex": "#FF995A",
					"finish": "solid"
				},
				{
					"code": "A10",
					"name": "A10",
					"hex": "#FF9D55",
					"finish": "solid"
				},
				{
					"code": "A11",
					"name": "A11",
					"hex": "#FFDD99",
					"finish": "solid"
				},
				{
					"code": "A12",
					"name": "A12",
					"hex": "#FCB58F",
					"finish": "solid"
				},
				{
					"code": "A13",
					"name": "A13",
					"hex": "#FFBB59",
					"finish": "solid"
				},
				{
					"code": "A14",
					"name": "A14",
					"hex": "#FF6D40",
					"finish": "solid"
				},
				{
					"code": "A15",
					"name": "A15",
					"hex": "#FDFF44",
					"finish": "solid"
				},
				{
					"code": "A16",
					"name": "A16",
					"hex": "#FEF9AE",
					"finish": "solid"
				},
				{
					"code": "A17",
					"name": "A17",
					"hex": "#FFE36E",
					"finish": "solid"
				},
				{
					"code": "A18",
					"name": "A18",
					"hex": "#FECF98",
					"finish": "solid"
				},
				{
					"code": "A19",
					"name": "A19",
					"hex": "#FD7B72",
					"finish": "solid"
				},
				{
					"code": "A20",
					"name": "A20",
					"hex": "#EFCD67",
					"finish": "solid"
				},
				{
					"code": "A21",
					"name": "A21",
					"hex": "#FFE395",
					"finish": "solid"
				},
				{
					"code": "A22",
					"name": "A22",
					"hex": "#FFF3A4",
					"finish": "solid"
				},
				{
					"code": "A23",
					"name": "A23",
					"hex": "#F3D5BF",
					"finish": "solid"
				},
				{
					"code": "A24",
					"name": "A24",
					"hex": "#FBF8C9",
					"finish": "solid"
				},
				{
					"code": "A25",
					"name": "A25",
					"hex": "#FFD67D",
					"finish": "solid"
				},
				{
					"code": "A26",
					"name": "A26",
					"hex": "#FFBB27",
					"finish": "solid"
				},
				{
					"code": "B1",
					"name": "B1",
					"hex": "#E6EE32",
					"finish": "solid"
				},
				{
					"code": "B2",
					"name": "B2",
					"hex": "#5BE419",
					"finish": "solid"
				},
				{
					"code": "B3",
					"name": "B3",
					"hex": "#7CEE9D",
					"finish": "solid"
				},
				{
					"code": "B4",
					"name": "B4",
					"hex": "#1EF942",
					"finish": "solid"
				},
				{
					"code": "B5",
					"name": "B5",
					"hex": "#00BD35",
					"finish": "solid"
				},
				{
					"code": "B6",
					"name": "B6",
					"hex": "#5AE8BA",
					"finish": "solid"
				},
				{
					"code": "B7",
					"name": "B7",
					"hex": "#03AC88",
					"finish": "solid"
				},
				{
					"code": "B8",
					"name": "B8",
					"hex": "#029D26",
					"finish": "solid"
				},
				{
					"code": "B9",
					"name": "B9",
					"hex": "#26523A",
					"finish": "solid"
				},
				{
					"code": "B10",
					"name": "B10",
					"hex": "#95D3C2",
					"finish": "solid"
				},
				{
					"code": "B11",
					"name": "B11",
					"hex": "#5D722A",
					"finish": "solid"
				},
				{
					"code": "B12",
					"name": "B12",
					"hex": "#156F40",
					"finish": "solid"
				},
				{
					"code": "B13",
					"name": "B13",
					"hex": "#D9F794",
					"finish": "solid"
				},
				{
					"code": "B14",
					"name": "B14",
					"hex": "#ADE945",
					"finish": "solid"
				},
				{
					"code": "B15",
					"name": "B15",
					"hex": "#2E5132",
					"finish": "solid"
				},
				{
					"code": "B16",
					"name": "B16",
					"hex": "#C6ED9C",
					"finish": "solid"
				},
				{
					"code": "B17",
					"name": "B17",
					"hex": "#9BB13A",
					"finish": "solid"
				},
				{
					"code": "B18",
					"name": "B18",
					"hex": "#E6EE49",
					"finish": "solid"
				},
				{
					"code": "B19",
					"name": "B19",
					"hex": "#25B88C",
					"finish": "solid"
				},
				{
					"code": "B20",
					"name": "B20",
					"hex": "#C2F0CC",
					"finish": "solid"
				},
				{
					"code": "B21",
					"name": "B21",
					"hex": "#146A6B",
					"finish": "solid"
				},
				{
					"code": "B22",
					"name": "B22",
					"hex": "#0B3C43",
					"finish": "solid"
				},
				{
					"code": "B23",
					"name": "B23",
					"hex": "#303921",
					"finish": "solid"
				},
				{
					"code": "B24",
					"name": "B24",
					"hex": "#EEFCA5",
					"finish": "solid"
				},
				{
					"code": "B25",
					"name": "B25",
					"hex": "#4E846D",
					"finish": "solid"
				},
				{
					"code": "B26",
					"name": "B26",
					"hex": "#8C7A36",
					"finish": "solid"
				},
				{
					"code": "B27",
					"name": "B27",
					"hex": "#D1DCC1",
					"finish": "solid"
				},
				{
					"code": "B28",
					"name": "B28",
					"hex": "#9EE5B9",
					"finish": "solid"
				},
				{
					"code": "B29",
					"name": "B29",
					"hex": "#C5E254",
					"finish": "solid"
				},
				{
					"code": "B30",
					"name": "B30",
					"hex": "#ECFBD0",
					"finish": "solid"
				},
				{
					"code": "B31",
					"name": "B31",
					"hex": "#C4E6B5",
					"finish": "solid"
				},
				{
					"code": "B32",
					"name": "B32",
					"hex": "#9BAB5A",
					"finish": "solid"
				},
				{
					"code": "C1",
					"name": "C1",
					"hex": "#E8FFE7",
					"finish": "solid"
				},
				{
					"code": "C2",
					"name": "C2",
					"hex": "#BCF9F6",
					"finish": "solid"
				},
				{
					"code": "C3",
					"name": "C3",
					"hex": "#A0E2FB",
					"finish": "solid"
				},
				{
					"code": "C4",
					"name": "C4",
					"hex": "#42CCFF",
					"finish": "solid"
				},
				{
					"code": "C5",
					"name": "C5",
					"hex": "#01ACEB",
					"finish": "solid"
				},
				{
					"code": "C6",
					"name": "C6",
					"hex": "#50A9F0",
					"finish": "solid"
				},
				{
					"code": "C7",
					"name": "C7",
					"hex": "#0188D3",
					"finish": "solid"
				},
				{
					"code": "C8",
					"name": "C8",
					"hex": "#1054C0",
					"finish": "solid"
				},
				{
					"code": "C9",
					"name": "C9",
					"hex": "#314BCA",
					"finish": "solid"
				},
				{
					"code": "C10",
					"name": "C10",
					"hex": "#3EBCE2",
					"finish": "solid"
				},
				{
					"code": "C11",
					"name": "C11",
					"hex": "#03B9B9",
					"finish": "solid"
				},
				{
					"code": "C12",
					"name": "C12",
					"hex": "#1C334D",
					"finish": "solid"
				},
				{
					"code": "C13",
					"name": "C13",
					"hex": "#CDE8FF",
					"finish": "solid"
				},
				{
					"code": "C14",
					"name": "C14",
					"hex": "#D5FDFF",
					"finish": "solid"
				},
				{
					"code": "C15",
					"name": "C15",
					"hex": "#23C4C6",
					"finish": "solid"
				},
				{
					"code": "C16",
					"name": "C16",
					"hex": "#1757A8",
					"finish": "solid"
				},
				{
					"code": "C17",
					"name": "C17",
					"hex": "#50D3EC",
					"finish": "solid"
				},
				{
					"code": "C18",
					"name": "C18",
					"hex": "#1C3344",
					"finish": "solid"
				},
				{
					"code": "C19",
					"name": "C19",
					"hex": "#1787A2",
					"finish": "solid"
				},
				{
					"code": "C20",
					"name": "C20",
					"hex": "#0082BE",
					"finish": "solid"
				},
				{
					"code": "C21",
					"name": "C21",
					"hex": "#BEDDFF",
					"finish": "solid"
				},
				{
					"code": "C22",
					"name": "C22",
					"hex": "#67B4BE",
					"finish": "solid"
				},
				{
					"code": "C23",
					"name": "C23",
					"hex": "#C2DCEB",
					"finish": "solid"
				},
				{
					"code": "C24",
					"name": "C24",
					"hex": "#7DC4FF",
					"finish": "solid"
				},
				{
					"code": "C25",
					"name": "C25",
					"hex": "#A9E5E5",
					"finish": "solid"
				},
				{
					"code": "C26",
					"name": "C26",
					"hex": "#2F99B3",
					"finish": "solid"
				},
				{
					"code": "C27",
					"name": "C27",
					"hex": "#EBF5FC",
					"finish": "solid"
				},
				{
					"code": "C28",
					"name": "C28",
					"hex": "#BBCFED",
					"finish": "solid"
				},
				{
					"code": "C29",
					"name": "C29",
					"hex": "#4B5BA3",
					"finish": "solid"
				},
				{
					"code": "D1",
					"name": "D1",
					"hex": "#AEB4F2",
					"finish": "solid"
				},
				{
					"code": "D2",
					"name": "D2",
					"hex": "#858EDD",
					"finish": "solid"
				},
				{
					"code": "D3",
					"name": "D3",
					"hex": "#3054AF",
					"finish": "solid"
				},
				{
					"code": "D4",
					"name": "D4",
					"hex": "#182A84",
					"finish": "solid"
				},
				{
					"code": "D5",
					"name": "D5",
					"hex": "#B843C5",
					"finish": "solid"
				},
				{
					"code": "D6",
					"name": "D6",
					"hex": "#AC7BDE",
					"finish": "solid"
				},
				{
					"code": "D7",
					"name": "D7",
					"hex": "#6E399A",
					"finish": "solid"
				},
				{
					"code": "D8",
					"name": "D8",
					"hex": "#E2D3FF",
					"finish": "solid"
				},
				{
					"code": "D9",
					"name": "D9",
					"hex": "#D5B9F8",
					"finish": "solid"
				},
				{
					"code": "D10",
					"name": "D10",
					"hex": "#361B50",
					"finish": "solid"
				},
				{
					"code": "D11",
					"name": "D11",
					"hex": "#B9BAE1",
					"finish": "solid"
				},
				{
					"code": "D12",
					"name": "D12",
					"hex": "#DE9AD4",
					"finish": "solid"
				},
				{
					"code": "D13",
					"name": "D13",
					"hex": "#B90295",
					"finish": "solid"
				},
				{
					"code": "D14",
					"name": "D14",
					"hex": "#8B279B",
					"finish": "solid"
				},
				{
					"code": "D15",
					"name": "D15",
					"hex": "#2F1F90",
					"finish": "solid"
				},
				{
					"code": "D16",
					"name": "D16",
					"hex": "#E2E1EE",
					"finish": "solid"
				},
				{
					"code": "D17",
					"name": "D17",
					"hex": "#C4D4F6",
					"finish": "solid"
				},
				{
					"code": "D18",
					"name": "D18",
					"hex": "#A45EC7",
					"finish": "solid"
				},
				{
					"code": "D19",
					"name": "D19",
					"hex": "#D8C3D7",
					"finish": "solid"
				},
				{
					"code": "D20",
					"name": "D20",
					"hex": "#9C32B2",
					"finish": "solid"
				},
				{
					"code": "D21",
					"name": "D21",
					"hex": "#9A009B",
					"finish": "solid"
				},
				{
					"code": "D22",
					"name": "D22",
					"hex": "#333995",
					"finish": "solid"
				},
				{
					"code": "D23",
					"name": "D23",
					"hex": "#EADAFC",
					"finish": "solid"
				},
				{
					"code": "D24",
					"name": "D24",
					"hex": "#7786E5",
					"finish": "solid"
				},
				{
					"code": "D25",
					"name": "D25",
					"hex": "#484FC7",
					"finish": "solid"
				},
				{
					"code": "D26",
					"name": "D26",
					"hex": "#E9C3F6",
					"finish": "solid"
				},
				{
					"code": "E1",
					"name": "E1",
					"hex": "#FDD3CC",
					"finish": "solid"
				},
				{
					"code": "E2",
					"name": "E2",
					"hex": "#FECDDF",
					"finish": "solid"
				},
				{
					"code": "E3",
					"name": "E3",
					"hex": "#FF97C3",
					"finish": "solid"
				},
				{
					"code": "E4",
					"name": "E4",
					"hex": "#E8649E",
					"finish": "solid"
				},
				{
					"code": "E5",
					"name": "E5",
					"hex": "#F551A2",
					"finish": "solid"
				},
				{
					"code": "E6",
					"name": "E6",
					"hex": "#FF346B",
					"finish": "solid"
				},
				{
					"code": "E7",
					"name": "E7",
					"hex": "#C63578",
					"finish": "solid"
				},
				{
					"code": "E8",
					"name": "E8",
					"hex": "#FFDBE9",
					"finish": "solid"
				},
				{
					"code": "E9",
					"name": "E9",
					"hex": "#E970CC",
					"finish": "solid"
				},
				{
					"code": "E10",
					"name": "E10",
					"hex": "#D33893",
					"finish": "solid"
				},
				{
					"code": "E11",
					"name": "E11",
					"hex": "#FCDDD2",
					"finish": "solid"
				},
				{
					"code": "E12",
					"name": "E12",
					"hex": "#FFA1C5",
					"finish": "solid"
				},
				{
					"code": "E13",
					"name": "E13",
					"hex": "#B6006D",
					"finish": "solid"
				},
				{
					"code": "E14",
					"name": "E14",
					"hex": "#FFD1BA",
					"finish": "solid"
				},
				{
					"code": "E15",
					"name": "E15",
					"hex": "#F2CFD0",
					"finish": "solid"
				},
				{
					"code": "E16",
					"name": "E16",
					"hex": "#FFECDE",
					"finish": "solid"
				},
				{
					"code": "E17",
					"name": "E17",
					"hex": "#FFE2EA",
					"finish": "solid"
				},
				{
					"code": "E18",
					"name": "E18",
					"hex": "#FFC9D6",
					"finish": "solid"
				},
				{
					"code": "E19",
					"name": "E19",
					"hex": "#FFD2E7",
					"finish": "solid"
				},
				{
					"code": "E20",
					"name": "E20",
					"hex": "#D8C7D1",
					"finish": "solid"
				},
				{
					"code": "E21",
					"name": "E21",
					"hex": "#BD9DA1",
					"finish": "solid"
				},
				{
					"code": "E22",
					"name": "E22",
					"hex": "#CC78A7",
					"finish": "solid"
				},
				{
					"code": "E23",
					"name": "E23",
					"hex": "#937A8D",
					"finish": "solid"
				},
				{
					"code": "E24",
					"name": "E24",
					"hex": "#F6E4F9",
					"finish": "solid"
				},
				{
					"code": "F1",
					"name": "F1",
					"hex": "#FD957B",
					"finish": "solid"
				},
				{
					"code": "F2",
					"name": "F2",
					"hex": "#FC3D45",
					"finish": "solid"
				},
				{
					"code": "F3",
					"name": "F3",
					"hex": "#F74941",
					"finish": "solid"
				},
				{
					"code": "F4",
					"name": "F4",
					"hex": "#FC283C",
					"finish": "solid"
				},
				{
					"code": "F5",
					"name": "F5",
					"hex": "#D80127",
					"finish": "solid"
				},
				{
					"code": "F6",
					"name": "F6",
					"hex": "#B0443D",
					"finish": "solid"
				},
				{
					"code": "F7",
					"name": "F7",
					"hex": "#971937",
					"finish": "solid"
				},
				{
					"code": "F8",
					"name": "F8",
					"hex": "#BC0127",
					"finish": "solid"
				},
				{
					"code": "F9",
					"name": "F9",
					"hex": "#E2677A",
					"finish": "solid"
				},
				{
					"code": "F10",
					"name": "F10",
					"hex": "#A74D22",
					"finish": "solid"
				},
				{
					"code": "F11",
					"name": "F11",
					"hex": "#6F201F",
					"finish": "solid"
				},
				{
					"code": "F12",
					"name": "F12",
					"hex": "#FD4D6A",
					"finish": "solid"
				},
				{
					"code": "F13",
					"name": "F13",
					"hex": "#DD422F",
					"finish": "solid"
				},
				{
					"code": "F14",
					"name": "F14",
					"hex": "#FFA9AD",
					"finish": "solid"
				},
				{
					"code": "F15",
					"name": "F15",
					"hex": "#C80020",
					"finish": "solid"
				},
				{
					"code": "F16",
					"name": "F16",
					"hex": "#FFD9C8",
					"finish": "solid"
				},
				{
					"code": "F17",
					"name": "F17",
					"hex": "#F79B71",
					"finish": "solid"
				},
				{
					"code": "F18",
					"name": "F18",
					"hex": "#D37C46",
					"finish": "solid"
				},
				{
					"code": "F19",
					"name": "F19",
					"hex": "#C1444A",
					"finish": "solid"
				},
				{
					"code": "F20",
					"name": "F20",
					"hex": "#CD9391",
					"finish": "solid"
				},
				{
					"code": "F21",
					"name": "F21",
					"hex": "#F4B1B4",
					"finish": "solid"
				},
				{
					"code": "F22",
					"name": "F22",
					"hex": "#FFD0CB",
					"finish": "solid"
				},
				{
					"code": "F23",
					"name": "F23",
					"hex": "#F57E66",
					"finish": "solid"
				},
				{
					"code": "F24",
					"name": "F24",
					"hex": "#FCC1C4",
					"finish": "solid"
				},
				{
					"code": "F25",
					"name": "F25",
					"hex": "#E54B4F",
					"finish": "solid"
				},
				{
					"code": "G1",
					"name": "G1",
					"hex": "#FFE2CE",
					"finish": "solid"
				},
				{
					"code": "G2",
					"name": "G2",
					"hex": "#FFCAAA",
					"finish": "solid"
				},
				{
					"code": "G3",
					"name": "G3",
					"hex": "#F4C3A5",
					"finish": "solid"
				},
				{
					"code": "G4",
					"name": "G4",
					"hex": "#E1B383",
					"finish": "solid"
				},
				{
					"code": "G5",
					"name": "G5",
					"hex": "#ED9435",
					"finish": "solid"
				},
				{
					"code": "G6",
					"name": "G6",
					"hex": "#F59734",
					"finish": "solid"
				},
				{
					"code": "G7",
					"name": "G7",
					"hex": "#9D5B3E",
					"finish": "solid"
				},
				{
					"code": "G8",
					"name": "G8",
					"hex": "#592A21",
					"finish": "solid"
				},
				{
					"code": "G9",
					"name": "G9",
					"hex": "#E6B483",
					"finish": "solid"
				},
				{
					"code": "G10",
					"name": "G10",
					"hex": "#C88135",
					"finish": "solid"
				},
				{
					"code": "G11",
					"name": "G11",
					"hex": "#E0C593",
					"finish": "solid"
				},
				{
					"code": "G12",
					"name": "G12",
					"hex": "#EBBB83",
					"finish": "solid"
				},
				{
					"code": "G13",
					"name": "G13",
					"hex": "#B7714A",
					"finish": "solid"
				},
				{
					"code": "G14",
					"name": "G14",
					"hex": "#8D614C",
					"finish": "solid"
				},
				{
					"code": "G15",
					"name": "G15",
					"hex": "#FCF9E0",
					"finish": "solid"
				},
				{
					"code": "G16",
					"name": "G16",
					"hex": "#F2D9BA",
					"finish": "solid"
				},
				{
					"code": "G17",
					"name": "G17",
					"hex": "#56403C",
					"finish": "solid"
				},
				{
					"code": "G18",
					"name": "G18",
					"hex": "#FFE4CC",
					"finish": "solid"
				},
				{
					"code": "G19",
					"name": "G19",
					"hex": "#E1943A",
					"finish": "solid"
				},
				{
					"code": "G20",
					"name": "G20",
					"hex": "#A94023",
					"finish": "solid"
				},
				{
					"code": "G21",
					"name": "G21",
					"hex": "#CB8E77",
					"finish": "solid"
				},
				{
					"code": "H1",
					"name": "H1",
					"hex": "#E2E2E2",
					"finish": "solid"
				},
				{
					"code": "H2",
					"name": "H2",
					"hex": "#FFFFFF",
					"finish": "solid"
				},
				{
					"code": "H3",
					"name": "H3",
					"hex": "#B3B3B3",
					"finish": "solid"
				},
				{
					"code": "H4",
					"name": "H4",
					"hex": "#868686",
					"finish": "solid"
				},
				{
					"code": "H5",
					"name": "H5",
					"hex": "#474747",
					"finish": "solid"
				},
				{
					"code": "H6",
					"name": "H6",
					"hex": "#2C2C2C",
					"finish": "solid"
				},
				{
					"code": "H7",
					"name": "H7",
					"hex": "#000000",
					"finish": "solid"
				},
				{
					"code": "H8",
					"name": "H8",
					"hex": "#E7D6DB",
					"finish": "solid"
				},
				{
					"code": "H9",
					"name": "H9",
					"hex": "#E4E7E3",
					"finish": "solid"
				},
				{
					"code": "H10",
					"name": "H10",
					"hex": "#EEE9EA",
					"finish": "solid"
				},
				{
					"code": "H11",
					"name": "H11",
					"hex": "#CECDD5",
					"finish": "solid"
				},
				{
					"code": "H12",
					"name": "H12",
					"hex": "#FFF5ED",
					"finish": "solid"
				},
				{
					"code": "H13",
					"name": "H13",
					"hex": "#F3E1C9",
					"finish": "solid"
				},
				{
					"code": "H14",
					"name": "H14",
					"hex": "#CFD7D3",
					"finish": "solid"
				},
				{
					"code": "H15",
					"name": "H15",
					"hex": "#98A6A8",
					"finish": "solid"
				},
				{
					"code": "H16",
					"name": "H16",
					"hex": "#3B2F23",
					"finish": "solid"
				},
				{
					"code": "H17",
					"name": "H17",
					"hex": "#F1EDED",
					"finish": "solid"
				},
				{
					"code": "H18",
					"name": "H18",
					"hex": "#FFFDF0",
					"finish": "solid"
				},
				{
					"code": "H19",
					"name": "H19",
					"hex": "#F6EFE2",
					"finish": "solid"
				},
				{
					"code": "H20",
					"name": "H20",
					"hex": "#949FA3",
					"finish": "solid"
				},
				{
					"code": "H21",
					"name": "H21",
					"hex": "#F7F3E4",
					"finish": "solid"
				},
				{
					"code": "H22",
					"name": "H22",
					"hex": "#CACAD5",
					"finish": "solid"
				},
				{
					"code": "H23",
					"name": "H23",
					"hex": "#9A9D94",
					"finish": "solid"
				},
				{
					"code": "M1",
					"name": "M1",
					"hex": "#BCC6B8",
					"finish": "solid"
				},
				{
					"code": "M2",
					"name": "M2",
					"hex": "#8AA385",
					"finish": "solid"
				},
				{
					"code": "M3",
					"name": "M3",
					"hex": "#697D80",
					"finish": "solid"
				},
				{
					"code": "M4",
					"name": "M4",
					"hex": "#DACEBE",
					"finish": "solid"
				},
				{
					"code": "M5",
					"name": "M5",
					"hex": "#D0CCAA",
					"finish": "solid"
				},
				{
					"code": "M6",
					"name": "M6",
					"hex": "#B0A782",
					"finish": "solid"
				},
				{
					"code": "M7",
					"name": "M7",
					"hex": "#B4A497",
					"finish": "solid"
				},
				{
					"code": "M8",
					"name": "M8",
					"hex": "#B38281",
					"finish": "solid"
				},
				{
					"code": "M9",
					"name": "M9",
					"hex": "#A58767",
					"finish": "solid"
				},
				{
					"code": "M10",
					"name": "M10",
					"hex": "#C5B1BC",
					"finish": "solid"
				},
				{
					"code": "M11",
					"name": "M11",
					"hex": "#9F7494",
					"finish": "solid"
				},
				{
					"code": "M12",
					"name": "M12",
					"hex": "#644749",
					"finish": "solid"
				},
				{
					"code": "M13",
					"name": "M13",
					"hex": "#D19066",
					"finish": "solid"
				},
				{
					"code": "M14",
					"name": "M14",
					"hex": "#C77361",
					"finish": "solid"
				},
				{
					"code": "M15",
					"name": "M15",
					"hex": "#757D7B",
					"finish": "solid"
				},
				{
					"code": "P1",
					"name": "P1",
					"hex": "#FCF8F9",
					"finish": "effect"
				},
				{
					"code": "P10",
					"name": "P10",
					"hex": "#D5C8E9",
					"finish": "effect"
				},
				{
					"code": "P11",
					"name": "P11",
					"hex": "#F3ECC8",
					"finish": "effect"
				},
				{
					"code": "P12",
					"name": "P12",
					"hex": "#E6EEF1",
					"finish": "effect"
				},
				{
					"code": "P13",
					"name": "P13",
					"hex": "#A9CBF1",
					"finish": "effect"
				},
				{
					"code": "P14",
					"name": "P14",
					"hex": "#3177B0",
					"finish": "effect"
				},
				{
					"code": "P15",
					"name": "P15",
					"hex": "#668575",
					"finish": "effect"
				},
				{
					"code": "P16",
					"name": "P16",
					"hex": "#FFBE46",
					"finish": "effect"
				},
				{
					"code": "P17",
					"name": "P17",
					"hex": "#FFA324",
					"finish": "effect"
				},
				{
					"code": "P18",
					"name": "P18",
					"hex": "#FEB89F",
					"finish": "effect"
				},
				{
					"code": "P19",
					"name": "P19",
					"hex": "#FFE0E8",
					"finish": "effect"
				},
				{
					"code": "P2",
					"name": "P2",
					"hex": "#BDA9AB",
					"finish": "effect"
				},
				{
					"code": "P20",
					"name": "P20",
					"hex": "#FEBECF",
					"finish": "effect"
				},
				{
					"code": "P21",
					"name": "P21",
					"hex": "#ECBEC0",
					"finish": "effect"
				},
				{
					"code": "P22",
					"name": "P22",
					"hex": "#E4A89E",
					"finish": "effect"
				},
				{
					"code": "P23",
					"name": "P23",
					"hex": "#A56269",
					"finish": "effect"
				},
				{
					"code": "P3",
					"name": "P3",
					"hex": "#AEDDA9",
					"finish": "effect"
				},
				{
					"code": "P4",
					"name": "P4",
					"hex": "#FDA49E",
					"finish": "effect"
				},
				{
					"code": "P5",
					"name": "P5",
					"hex": "#EC8D3D",
					"finish": "effect"
				},
				{
					"code": "P6",
					"name": "P6",
					"hex": "#60CFA8",
					"finish": "effect"
				},
				{
					"code": "P7",
					"name": "P7",
					"hex": "#EB9271",
					"finish": "effect"
				},
				{
					"code": "P8",
					"name": "P8",
					"hex": "#F0D958",
					"finish": "effect"
				},
				{
					"code": "P9",
					"name": "P9",
					"hex": "#D9D9D9",
					"finish": "effect"
				},
				{
					"code": "Q1",
					"name": "Q1",
					"hex": "#F2A5E8",
					"finish": "effect"
				},
				{
					"code": "Q2",
					"name": "Q2",
					"hex": "#73B29E",
					"finish": "effect"
				},
				{
					"code": "Q3",
					"name": "Q3",
					"hex": "#FFFF00",
					"finish": "effect"
				},
				{
					"code": "Q4",
					"name": "Q4",
					"hex": "#FFEBFA",
					"finish": "effect"
				},
				{
					"code": "Q5",
					"name": "Q5",
					"hex": "#4F5E5B",
					"finish": "effect"
				},
				{
					"code": "R1",
					"name": "R1",
					"hex": "#D50E21",
					"finish": "effect"
				},
				{
					"code": "R10",
					"name": "R10",
					"hex": "#FFDB4D",
					"finish": "effect"
				},
				{
					"code": "R11",
					"name": "R11",
					"hex": "#FFEBFA",
					"finish": "effect"
				},
				{
					"code": "R12",
					"name": "R12",
					"hex": "#D8D5CE",
					"finish": "effect"
				},
				{
					"code": "R13",
					"name": "R13",
					"hex": "#55514C",
					"finish": "effect"
				},
				{
					"code": "R14",
					"name": "R14",
					"hex": "#9EE4DF",
					"finish": "effect"
				},
				{
					"code": "R15",
					"name": "R15",
					"hex": "#77CEE9",
					"finish": "effect"
				},
				{
					"code": "R16",
					"name": "R16",
					"hex": "#3DCFCA",
					"finish": "effect"
				},
				{
					"code": "R17",
					"name": "R17",
					"hex": "#4A867A",
					"finish": "effect"
				},
				{
					"code": "R18",
					"name": "R18",
					"hex": "#7FCD9D",
					"finish": "effect"
				},
				{
					"code": "R19",
					"name": "R19",
					"hex": "#CDE55D",
					"finish": "effect"
				},
				{
					"code": "R2",
					"name": "R2",
					"hex": "#F92E83",
					"finish": "effect"
				},
				{
					"code": "R20",
					"name": "R20",
					"hex": "#E8C7B4",
					"finish": "effect"
				},
				{
					"code": "R21",
					"name": "R21",
					"hex": "#AD6F3C",
					"finish": "effect"
				},
				{
					"code": "R22",
					"name": "R22",
					"hex": "#6C372F",
					"finish": "effect"
				},
				{
					"code": "R23",
					"name": "R23",
					"hex": "#FEB872",
					"finish": "effect"
				},
				{
					"code": "R24",
					"name": "R24",
					"hex": "#F2C1C0",
					"finish": "effect"
				},
				{
					"code": "R25",
					"name": "R25",
					"hex": "#C9675D",
					"finish": "effect"
				},
				{
					"code": "R26",
					"name": "R26",
					"hex": "#D293BE",
					"finish": "effect"
				},
				{
					"code": "R27",
					"name": "R27",
					"hex": "#EA8CB1",
					"finish": "effect"
				},
				{
					"code": "R28",
					"name": "R28",
					"hex": "#9C87D6",
					"finish": "effect"
				},
				{
					"code": "R3",
					"name": "R3",
					"hex": "#FD8225",
					"finish": "effect"
				},
				{
					"code": "R4",
					"name": "R4",
					"hex": "#F8EC31",
					"finish": "effect"
				},
				{
					"code": "R5",
					"name": "R5",
					"hex": "#34C75B",
					"finish": "effect"
				},
				{
					"code": "R6",
					"name": "R6",
					"hex": "#25B891",
					"finish": "effect"
				},
				{
					"code": "R7",
					"name": "R7",
					"hex": "#17779D",
					"finish": "effect"
				},
				{
					"code": "R8",
					"name": "R8",
					"hex": "#1B60C3",
					"finish": "effect"
				},
				{
					"code": "R9",
					"name": "R9",
					"hex": "#9A56B4",
					"finish": "effect"
				},
				{
					"code": "T1",
					"name": "T1",
					"hex": "#E2DFD7",
					"finish": "effect"
				},
				{
					"code": "Y1",
					"name": "Y1",
					"hex": "#FD6FB4",
					"finish": "effect"
				},
				{
					"code": "Y2",
					"name": "Y2",
					"hex": "#FEB481",
					"finish": "effect"
				},
				{
					"code": "Y3",
					"name": "Y3",
					"hex": "#D7FAA0",
					"finish": "effect"
				},
				{
					"code": "Y4",
					"name": "Y4",
					"hex": "#8BDBFA",
					"finish": "effect"
				},
				{
					"code": "Y5",
					"name": "Y5",
					"hex": "#E987EA",
					"finish": "effect"
				},
				{
					"code": "ZG1",
					"name": "ZG1",
					"hex": "#DAABB3",
					"finish": "effect"
				},
				{
					"code": "ZG2",
					"name": "ZG2",
					"hex": "#D6AA87",
					"finish": "effect"
				},
				{
					"code": "ZG3",
					"name": "ZG3",
					"hex": "#C1BD8D",
					"finish": "effect"
				},
				{
					"code": "ZG4",
					"name": "ZG4",
					"hex": "#96869F",
					"finish": "effect"
				},
				{
					"code": "ZG5",
					"name": "ZG5",
					"hex": "#8490A6",
					"finish": "effect"
				},
				{
					"code": "ZG6",
					"name": "ZG6",
					"hex": "#94BFE2",
					"finish": "effect"
				},
				{
					"code": "ZG7",
					"name": "ZG7",
					"hex": "#E2A9D2",
					"finish": "effect"
				},
				{
					"code": "ZG8",
					"name": "ZG8",
					"hex": "#AB91C0",
					"finish": "effect"
				}
			]
		},
		{
			"id": "mard-221",
			"name": "MARD 经典 221 色",
			"short": "MARD 221",
			"group": "MARD",
			"brand": "MARD",
			"series": "Classic 221",
			"sizeMm": 5,
			"notes": "221 classic A-H and M-series screen RGB references.",
			"colors": [
				{
					"code": "A1",
					"name": "A1",
					"hex": "#F9F0CD",
					"finish": "solid"
				},
				{
					"code": "A2",
					"name": "A2",
					"hex": "#FBFBD4",
					"finish": "solid"
				},
				{
					"code": "A3",
					"name": "A3",
					"hex": "#FAFC9F",
					"finish": "solid"
				},
				{
					"code": "A4",
					"name": "A4",
					"hex": "#FFE953",
					"finish": "solid"
				},
				{
					"code": "A5",
					"name": "A5",
					"hex": "#F4D738",
					"finish": "solid"
				},
				{
					"code": "A6",
					"name": "A6",
					"hex": "#FDAD49",
					"finish": "solid"
				},
				{
					"code": "A7",
					"name": "A7",
					"hex": "#FF7C2F",
					"finish": "solid"
				},
				{
					"code": "A8",
					"name": "A8",
					"hex": "#EACA49",
					"finish": "solid"
				},
				{
					"code": "A9",
					"name": "A9",
					"hex": "#FF995A",
					"finish": "solid"
				},
				{
					"code": "A10",
					"name": "A10",
					"hex": "#FF9D55",
					"finish": "solid"
				},
				{
					"code": "A11",
					"name": "A11",
					"hex": "#FFDD99",
					"finish": "solid"
				},
				{
					"code": "A12",
					"name": "A12",
					"hex": "#FCB58F",
					"finish": "solid"
				},
				{
					"code": "A13",
					"name": "A13",
					"hex": "#FFBB59",
					"finish": "solid"
				},
				{
					"code": "A14",
					"name": "A14",
					"hex": "#FF6D40",
					"finish": "solid"
				},
				{
					"code": "A15",
					"name": "A15",
					"hex": "#FDFF44",
					"finish": "solid"
				},
				{
					"code": "A16",
					"name": "A16",
					"hex": "#FEF9AE",
					"finish": "solid"
				},
				{
					"code": "A17",
					"name": "A17",
					"hex": "#FFE36E",
					"finish": "solid"
				},
				{
					"code": "A18",
					"name": "A18",
					"hex": "#FECF98",
					"finish": "solid"
				},
				{
					"code": "A19",
					"name": "A19",
					"hex": "#FD7B72",
					"finish": "solid"
				},
				{
					"code": "A20",
					"name": "A20",
					"hex": "#EFCD67",
					"finish": "solid"
				},
				{
					"code": "A21",
					"name": "A21",
					"hex": "#FFE395",
					"finish": "solid"
				},
				{
					"code": "A22",
					"name": "A22",
					"hex": "#FFF3A4",
					"finish": "solid"
				},
				{
					"code": "A23",
					"name": "A23",
					"hex": "#F3D5BF",
					"finish": "solid"
				},
				{
					"code": "A24",
					"name": "A24",
					"hex": "#FBF8C9",
					"finish": "solid"
				},
				{
					"code": "A25",
					"name": "A25",
					"hex": "#FFD67D",
					"finish": "solid"
				},
				{
					"code": "A26",
					"name": "A26",
					"hex": "#FFBB27",
					"finish": "solid"
				},
				{
					"code": "B1",
					"name": "B1",
					"hex": "#E6EE32",
					"finish": "solid"
				},
				{
					"code": "B2",
					"name": "B2",
					"hex": "#5BE419",
					"finish": "solid"
				},
				{
					"code": "B3",
					"name": "B3",
					"hex": "#7CEE9D",
					"finish": "solid"
				},
				{
					"code": "B4",
					"name": "B4",
					"hex": "#1EF942",
					"finish": "solid"
				},
				{
					"code": "B5",
					"name": "B5",
					"hex": "#00BD35",
					"finish": "solid"
				},
				{
					"code": "B6",
					"name": "B6",
					"hex": "#5AE8BA",
					"finish": "solid"
				},
				{
					"code": "B7",
					"name": "B7",
					"hex": "#03AC88",
					"finish": "solid"
				},
				{
					"code": "B8",
					"name": "B8",
					"hex": "#029D26",
					"finish": "solid"
				},
				{
					"code": "B9",
					"name": "B9",
					"hex": "#26523A",
					"finish": "solid"
				},
				{
					"code": "B10",
					"name": "B10",
					"hex": "#95D3C2",
					"finish": "solid"
				},
				{
					"code": "B11",
					"name": "B11",
					"hex": "#5D722A",
					"finish": "solid"
				},
				{
					"code": "B12",
					"name": "B12",
					"hex": "#156F40",
					"finish": "solid"
				},
				{
					"code": "B13",
					"name": "B13",
					"hex": "#D9F794",
					"finish": "solid"
				},
				{
					"code": "B14",
					"name": "B14",
					"hex": "#ADE945",
					"finish": "solid"
				},
				{
					"code": "B15",
					"name": "B15",
					"hex": "#2E5132",
					"finish": "solid"
				},
				{
					"code": "B16",
					"name": "B16",
					"hex": "#C6ED9C",
					"finish": "solid"
				},
				{
					"code": "B17",
					"name": "B17",
					"hex": "#9BB13A",
					"finish": "solid"
				},
				{
					"code": "B18",
					"name": "B18",
					"hex": "#E6EE49",
					"finish": "solid"
				},
				{
					"code": "B19",
					"name": "B19",
					"hex": "#25B88C",
					"finish": "solid"
				},
				{
					"code": "B20",
					"name": "B20",
					"hex": "#C2F0CC",
					"finish": "solid"
				},
				{
					"code": "B21",
					"name": "B21",
					"hex": "#146A6B",
					"finish": "solid"
				},
				{
					"code": "B22",
					"name": "B22",
					"hex": "#0B3C43",
					"finish": "solid"
				},
				{
					"code": "B23",
					"name": "B23",
					"hex": "#303921",
					"finish": "solid"
				},
				{
					"code": "B24",
					"name": "B24",
					"hex": "#EEFCA5",
					"finish": "solid"
				},
				{
					"code": "B25",
					"name": "B25",
					"hex": "#4E846D",
					"finish": "solid"
				},
				{
					"code": "B26",
					"name": "B26",
					"hex": "#8C7A36",
					"finish": "solid"
				},
				{
					"code": "B27",
					"name": "B27",
					"hex": "#D1DCC1",
					"finish": "solid"
				},
				{
					"code": "B28",
					"name": "B28",
					"hex": "#9EE5B9",
					"finish": "solid"
				},
				{
					"code": "B29",
					"name": "B29",
					"hex": "#C5E254",
					"finish": "solid"
				},
				{
					"code": "B30",
					"name": "B30",
					"hex": "#ECFBD0",
					"finish": "solid"
				},
				{
					"code": "B31",
					"name": "B31",
					"hex": "#C4E6B5",
					"finish": "solid"
				},
				{
					"code": "B32",
					"name": "B32",
					"hex": "#9BAB5A",
					"finish": "solid"
				},
				{
					"code": "C1",
					"name": "C1",
					"hex": "#E8FFE7",
					"finish": "solid"
				},
				{
					"code": "C2",
					"name": "C2",
					"hex": "#BCF9F6",
					"finish": "solid"
				},
				{
					"code": "C3",
					"name": "C3",
					"hex": "#A0E2FB",
					"finish": "solid"
				},
				{
					"code": "C4",
					"name": "C4",
					"hex": "#42CCFF",
					"finish": "solid"
				},
				{
					"code": "C5",
					"name": "C5",
					"hex": "#01ACEB",
					"finish": "solid"
				},
				{
					"code": "C6",
					"name": "C6",
					"hex": "#50A9F0",
					"finish": "solid"
				},
				{
					"code": "C7",
					"name": "C7",
					"hex": "#0188D3",
					"finish": "solid"
				},
				{
					"code": "C8",
					"name": "C8",
					"hex": "#1054C0",
					"finish": "solid"
				},
				{
					"code": "C9",
					"name": "C9",
					"hex": "#314BCA",
					"finish": "solid"
				},
				{
					"code": "C10",
					"name": "C10",
					"hex": "#3EBCE2",
					"finish": "solid"
				},
				{
					"code": "C11",
					"name": "C11",
					"hex": "#03B9B9",
					"finish": "solid"
				},
				{
					"code": "C12",
					"name": "C12",
					"hex": "#1C334D",
					"finish": "solid"
				},
				{
					"code": "C13",
					"name": "C13",
					"hex": "#CDE8FF",
					"finish": "solid"
				},
				{
					"code": "C14",
					"name": "C14",
					"hex": "#D5FDFF",
					"finish": "solid"
				},
				{
					"code": "C15",
					"name": "C15",
					"hex": "#23C4C6",
					"finish": "solid"
				},
				{
					"code": "C16",
					"name": "C16",
					"hex": "#1757A8",
					"finish": "solid"
				},
				{
					"code": "C17",
					"name": "C17",
					"hex": "#50D3EC",
					"finish": "solid"
				},
				{
					"code": "C18",
					"name": "C18",
					"hex": "#1C3344",
					"finish": "solid"
				},
				{
					"code": "C19",
					"name": "C19",
					"hex": "#1787A2",
					"finish": "solid"
				},
				{
					"code": "C20",
					"name": "C20",
					"hex": "#0082BE",
					"finish": "solid"
				},
				{
					"code": "C21",
					"name": "C21",
					"hex": "#BEDDFF",
					"finish": "solid"
				},
				{
					"code": "C22",
					"name": "C22",
					"hex": "#67B4BE",
					"finish": "solid"
				},
				{
					"code": "C23",
					"name": "C23",
					"hex": "#C2DCEB",
					"finish": "solid"
				},
				{
					"code": "C24",
					"name": "C24",
					"hex": "#7DC4FF",
					"finish": "solid"
				},
				{
					"code": "C25",
					"name": "C25",
					"hex": "#A9E5E5",
					"finish": "solid"
				},
				{
					"code": "C26",
					"name": "C26",
					"hex": "#2F99B3",
					"finish": "solid"
				},
				{
					"code": "C27",
					"name": "C27",
					"hex": "#EBF5FC",
					"finish": "solid"
				},
				{
					"code": "C28",
					"name": "C28",
					"hex": "#BBCFED",
					"finish": "solid"
				},
				{
					"code": "C29",
					"name": "C29",
					"hex": "#4B5BA3",
					"finish": "solid"
				},
				{
					"code": "D1",
					"name": "D1",
					"hex": "#AEB4F2",
					"finish": "solid"
				},
				{
					"code": "D2",
					"name": "D2",
					"hex": "#858EDD",
					"finish": "solid"
				},
				{
					"code": "D3",
					"name": "D3",
					"hex": "#3054AF",
					"finish": "solid"
				},
				{
					"code": "D4",
					"name": "D4",
					"hex": "#182A84",
					"finish": "solid"
				},
				{
					"code": "D5",
					"name": "D5",
					"hex": "#B843C5",
					"finish": "solid"
				},
				{
					"code": "D6",
					"name": "D6",
					"hex": "#AC7BDE",
					"finish": "solid"
				},
				{
					"code": "D7",
					"name": "D7",
					"hex": "#6E399A",
					"finish": "solid"
				},
				{
					"code": "D8",
					"name": "D8",
					"hex": "#E2D3FF",
					"finish": "solid"
				},
				{
					"code": "D9",
					"name": "D9",
					"hex": "#D5B9F8",
					"finish": "solid"
				},
				{
					"code": "D10",
					"name": "D10",
					"hex": "#361B50",
					"finish": "solid"
				},
				{
					"code": "D11",
					"name": "D11",
					"hex": "#B9BAE1",
					"finish": "solid"
				},
				{
					"code": "D12",
					"name": "D12",
					"hex": "#DE9AD4",
					"finish": "solid"
				},
				{
					"code": "D13",
					"name": "D13",
					"hex": "#B90295",
					"finish": "solid"
				},
				{
					"code": "D14",
					"name": "D14",
					"hex": "#8B279B",
					"finish": "solid"
				},
				{
					"code": "D15",
					"name": "D15",
					"hex": "#2F1F90",
					"finish": "solid"
				},
				{
					"code": "D16",
					"name": "D16",
					"hex": "#E2E1EE",
					"finish": "solid"
				},
				{
					"code": "D17",
					"name": "D17",
					"hex": "#C4D4F6",
					"finish": "solid"
				},
				{
					"code": "D18",
					"name": "D18",
					"hex": "#A45EC7",
					"finish": "solid"
				},
				{
					"code": "D19",
					"name": "D19",
					"hex": "#D8C3D7",
					"finish": "solid"
				},
				{
					"code": "D20",
					"name": "D20",
					"hex": "#9C32B2",
					"finish": "solid"
				},
				{
					"code": "D21",
					"name": "D21",
					"hex": "#9A009B",
					"finish": "solid"
				},
				{
					"code": "D22",
					"name": "D22",
					"hex": "#333995",
					"finish": "solid"
				},
				{
					"code": "D23",
					"name": "D23",
					"hex": "#EADAFC",
					"finish": "solid"
				},
				{
					"code": "D24",
					"name": "D24",
					"hex": "#7786E5",
					"finish": "solid"
				},
				{
					"code": "D25",
					"name": "D25",
					"hex": "#484FC7",
					"finish": "solid"
				},
				{
					"code": "D26",
					"name": "D26",
					"hex": "#E9C3F6",
					"finish": "solid"
				},
				{
					"code": "E1",
					"name": "E1",
					"hex": "#FDD3CC",
					"finish": "solid"
				},
				{
					"code": "E2",
					"name": "E2",
					"hex": "#FECDDF",
					"finish": "solid"
				},
				{
					"code": "E3",
					"name": "E3",
					"hex": "#FF97C3",
					"finish": "solid"
				},
				{
					"code": "E4",
					"name": "E4",
					"hex": "#E8649E",
					"finish": "solid"
				},
				{
					"code": "E5",
					"name": "E5",
					"hex": "#F551A2",
					"finish": "solid"
				},
				{
					"code": "E6",
					"name": "E6",
					"hex": "#FF346B",
					"finish": "solid"
				},
				{
					"code": "E7",
					"name": "E7",
					"hex": "#C63578",
					"finish": "solid"
				},
				{
					"code": "E8",
					"name": "E8",
					"hex": "#FFDBE9",
					"finish": "solid"
				},
				{
					"code": "E9",
					"name": "E9",
					"hex": "#E970CC",
					"finish": "solid"
				},
				{
					"code": "E10",
					"name": "E10",
					"hex": "#D33893",
					"finish": "solid"
				},
				{
					"code": "E11",
					"name": "E11",
					"hex": "#FCDDD2",
					"finish": "solid"
				},
				{
					"code": "E12",
					"name": "E12",
					"hex": "#FFA1C5",
					"finish": "solid"
				},
				{
					"code": "E13",
					"name": "E13",
					"hex": "#B6006D",
					"finish": "solid"
				},
				{
					"code": "E14",
					"name": "E14",
					"hex": "#FFD1BA",
					"finish": "solid"
				},
				{
					"code": "E15",
					"name": "E15",
					"hex": "#F2CFD0",
					"finish": "solid"
				},
				{
					"code": "E16",
					"name": "E16",
					"hex": "#FFECDE",
					"finish": "solid"
				},
				{
					"code": "E17",
					"name": "E17",
					"hex": "#FFE2EA",
					"finish": "solid"
				},
				{
					"code": "E18",
					"name": "E18",
					"hex": "#FFC9D6",
					"finish": "solid"
				},
				{
					"code": "E19",
					"name": "E19",
					"hex": "#FFD2E7",
					"finish": "solid"
				},
				{
					"code": "E20",
					"name": "E20",
					"hex": "#D8C7D1",
					"finish": "solid"
				},
				{
					"code": "E21",
					"name": "E21",
					"hex": "#BD9DA1",
					"finish": "solid"
				},
				{
					"code": "E22",
					"name": "E22",
					"hex": "#CC78A7",
					"finish": "solid"
				},
				{
					"code": "E23",
					"name": "E23",
					"hex": "#937A8D",
					"finish": "solid"
				},
				{
					"code": "E24",
					"name": "E24",
					"hex": "#F6E4F9",
					"finish": "solid"
				},
				{
					"code": "F1",
					"name": "F1",
					"hex": "#FD957B",
					"finish": "solid"
				},
				{
					"code": "F2",
					"name": "F2",
					"hex": "#FC3D45",
					"finish": "solid"
				},
				{
					"code": "F3",
					"name": "F3",
					"hex": "#F74941",
					"finish": "solid"
				},
				{
					"code": "F4",
					"name": "F4",
					"hex": "#FC283C",
					"finish": "solid"
				},
				{
					"code": "F5",
					"name": "F5",
					"hex": "#D80127",
					"finish": "solid"
				},
				{
					"code": "F6",
					"name": "F6",
					"hex": "#B0443D",
					"finish": "solid"
				},
				{
					"code": "F7",
					"name": "F7",
					"hex": "#971937",
					"finish": "solid"
				},
				{
					"code": "F8",
					"name": "F8",
					"hex": "#BC0127",
					"finish": "solid"
				},
				{
					"code": "F9",
					"name": "F9",
					"hex": "#E2677A",
					"finish": "solid"
				},
				{
					"code": "F10",
					"name": "F10",
					"hex": "#A74D22",
					"finish": "solid"
				},
				{
					"code": "F11",
					"name": "F11",
					"hex": "#6F201F",
					"finish": "solid"
				},
				{
					"code": "F12",
					"name": "F12",
					"hex": "#FD4D6A",
					"finish": "solid"
				},
				{
					"code": "F13",
					"name": "F13",
					"hex": "#DD422F",
					"finish": "solid"
				},
				{
					"code": "F14",
					"name": "F14",
					"hex": "#FFA9AD",
					"finish": "solid"
				},
				{
					"code": "F15",
					"name": "F15",
					"hex": "#C80020",
					"finish": "solid"
				},
				{
					"code": "F16",
					"name": "F16",
					"hex": "#FFD9C8",
					"finish": "solid"
				},
				{
					"code": "F17",
					"name": "F17",
					"hex": "#F79B71",
					"finish": "solid"
				},
				{
					"code": "F18",
					"name": "F18",
					"hex": "#D37C46",
					"finish": "solid"
				},
				{
					"code": "F19",
					"name": "F19",
					"hex": "#C1444A",
					"finish": "solid"
				},
				{
					"code": "F20",
					"name": "F20",
					"hex": "#CD9391",
					"finish": "solid"
				},
				{
					"code": "F21",
					"name": "F21",
					"hex": "#F4B1B4",
					"finish": "solid"
				},
				{
					"code": "F22",
					"name": "F22",
					"hex": "#FFD0CB",
					"finish": "solid"
				},
				{
					"code": "F23",
					"name": "F23",
					"hex": "#F57E66",
					"finish": "solid"
				},
				{
					"code": "F24",
					"name": "F24",
					"hex": "#FCC1C4",
					"finish": "solid"
				},
				{
					"code": "F25",
					"name": "F25",
					"hex": "#E54B4F",
					"finish": "solid"
				},
				{
					"code": "G1",
					"name": "G1",
					"hex": "#FFE2CE",
					"finish": "solid"
				},
				{
					"code": "G2",
					"name": "G2",
					"hex": "#FFCAAA",
					"finish": "solid"
				},
				{
					"code": "G3",
					"name": "G3",
					"hex": "#F4C3A5",
					"finish": "solid"
				},
				{
					"code": "G4",
					"name": "G4",
					"hex": "#E1B383",
					"finish": "solid"
				},
				{
					"code": "G5",
					"name": "G5",
					"hex": "#ED9435",
					"finish": "solid"
				},
				{
					"code": "G6",
					"name": "G6",
					"hex": "#F59734",
					"finish": "solid"
				},
				{
					"code": "G7",
					"name": "G7",
					"hex": "#9D5B3E",
					"finish": "solid"
				},
				{
					"code": "G8",
					"name": "G8",
					"hex": "#592A21",
					"finish": "solid"
				},
				{
					"code": "G9",
					"name": "G9",
					"hex": "#E6B483",
					"finish": "solid"
				},
				{
					"code": "G10",
					"name": "G10",
					"hex": "#C88135",
					"finish": "solid"
				},
				{
					"code": "G11",
					"name": "G11",
					"hex": "#E0C593",
					"finish": "solid"
				},
				{
					"code": "G12",
					"name": "G12",
					"hex": "#EBBB83",
					"finish": "solid"
				},
				{
					"code": "G13",
					"name": "G13",
					"hex": "#B7714A",
					"finish": "solid"
				},
				{
					"code": "G14",
					"name": "G14",
					"hex": "#8D614C",
					"finish": "solid"
				},
				{
					"code": "G15",
					"name": "G15",
					"hex": "#FCF9E0",
					"finish": "solid"
				},
				{
					"code": "G16",
					"name": "G16",
					"hex": "#F2D9BA",
					"finish": "solid"
				},
				{
					"code": "G17",
					"name": "G17",
					"hex": "#56403C",
					"finish": "solid"
				},
				{
					"code": "G18",
					"name": "G18",
					"hex": "#FFE4CC",
					"finish": "solid"
				},
				{
					"code": "G19",
					"name": "G19",
					"hex": "#E1943A",
					"finish": "solid"
				},
				{
					"code": "G20",
					"name": "G20",
					"hex": "#A94023",
					"finish": "solid"
				},
				{
					"code": "G21",
					"name": "G21",
					"hex": "#CB8E77",
					"finish": "solid"
				},
				{
					"code": "H1",
					"name": "H1",
					"hex": "#E2E2E2",
					"finish": "solid"
				},
				{
					"code": "H2",
					"name": "H2",
					"hex": "#FFFFFF",
					"finish": "solid"
				},
				{
					"code": "H3",
					"name": "H3",
					"hex": "#B3B3B3",
					"finish": "solid"
				},
				{
					"code": "H4",
					"name": "H4",
					"hex": "#868686",
					"finish": "solid"
				},
				{
					"code": "H5",
					"name": "H5",
					"hex": "#474747",
					"finish": "solid"
				},
				{
					"code": "H6",
					"name": "H6",
					"hex": "#2C2C2C",
					"finish": "solid"
				},
				{
					"code": "H7",
					"name": "H7",
					"hex": "#000000",
					"finish": "solid"
				},
				{
					"code": "H8",
					"name": "H8",
					"hex": "#E7D6DB",
					"finish": "solid"
				},
				{
					"code": "H9",
					"name": "H9",
					"hex": "#E4E7E3",
					"finish": "solid"
				},
				{
					"code": "H10",
					"name": "H10",
					"hex": "#EEE9EA",
					"finish": "solid"
				},
				{
					"code": "H11",
					"name": "H11",
					"hex": "#CECDD5",
					"finish": "solid"
				},
				{
					"code": "H12",
					"name": "H12",
					"hex": "#FFF5ED",
					"finish": "solid"
				},
				{
					"code": "H13",
					"name": "H13",
					"hex": "#F3E1C9",
					"finish": "solid"
				},
				{
					"code": "H14",
					"name": "H14",
					"hex": "#CFD7D3",
					"finish": "solid"
				},
				{
					"code": "H15",
					"name": "H15",
					"hex": "#98A6A8",
					"finish": "solid"
				},
				{
					"code": "H16",
					"name": "H16",
					"hex": "#3B2F23",
					"finish": "solid"
				},
				{
					"code": "H17",
					"name": "H17",
					"hex": "#F1EDED",
					"finish": "solid"
				},
				{
					"code": "H18",
					"name": "H18",
					"hex": "#FFFDF0",
					"finish": "solid"
				},
				{
					"code": "H19",
					"name": "H19",
					"hex": "#F6EFE2",
					"finish": "solid"
				},
				{
					"code": "H20",
					"name": "H20",
					"hex": "#949FA3",
					"finish": "solid"
				},
				{
					"code": "H21",
					"name": "H21",
					"hex": "#F7F3E4",
					"finish": "solid"
				},
				{
					"code": "H22",
					"name": "H22",
					"hex": "#CACAD5",
					"finish": "solid"
				},
				{
					"code": "H23",
					"name": "H23",
					"hex": "#9A9D94",
					"finish": "solid"
				},
				{
					"code": "M1",
					"name": "M1",
					"hex": "#BCC6B8",
					"finish": "solid"
				},
				{
					"code": "M2",
					"name": "M2",
					"hex": "#8AA385",
					"finish": "solid"
				},
				{
					"code": "M3",
					"name": "M3",
					"hex": "#697D80",
					"finish": "solid"
				},
				{
					"code": "M4",
					"name": "M4",
					"hex": "#DACEBE",
					"finish": "solid"
				},
				{
					"code": "M5",
					"name": "M5",
					"hex": "#D0CCAA",
					"finish": "solid"
				},
				{
					"code": "M6",
					"name": "M6",
					"hex": "#B0A782",
					"finish": "solid"
				},
				{
					"code": "M7",
					"name": "M7",
					"hex": "#B4A497",
					"finish": "solid"
				},
				{
					"code": "M8",
					"name": "M8",
					"hex": "#B38281",
					"finish": "solid"
				},
				{
					"code": "M9",
					"name": "M9",
					"hex": "#A58767",
					"finish": "solid"
				},
				{
					"code": "M10",
					"name": "M10",
					"hex": "#C5B1BC",
					"finish": "solid"
				},
				{
					"code": "M11",
					"name": "M11",
					"hex": "#9F7494",
					"finish": "solid"
				},
				{
					"code": "M12",
					"name": "M12",
					"hex": "#644749",
					"finish": "solid"
				},
				{
					"code": "M13",
					"name": "M13",
					"hex": "#D19066",
					"finish": "solid"
				},
				{
					"code": "M14",
					"name": "M14",
					"hex": "#C77361",
					"finish": "solid"
				},
				{
					"code": "M15",
					"name": "M15",
					"hex": "#757D7B",
					"finish": "solid"
				}
			]
		},
		{
			"id": "artkal-m",
			"name": "Artkal M 迷你豆（2.6mm）",
			"short": "Artkal M",
			"group": "Artkal",
			"brand": "Artkal",
			"series": "M Mini",
			"sizeMm": 2.6,
			"notes": "220 manufacturer RGB entries plus transparent MH1 without a single RGB value.",
			"colors": [
				{
					"code": "MA1",
					"name": "Artkal MA1",
					"hex": "#FFF6D4",
					"finish": "solid"
				},
				{
					"code": "MA2",
					"name": "Artkal MA2",
					"hex": "#F6F9E5",
					"finish": "solid"
				},
				{
					"code": "MA3",
					"name": "Artkal MA3",
					"hex": "#FFFBAA",
					"finish": "solid"
				},
				{
					"code": "MA4",
					"name": "Artkal MA4",
					"hex": "#FFDF58",
					"finish": "solid"
				},
				{
					"code": "MA5",
					"name": "Artkal MA5",
					"hex": "#FECF4D",
					"finish": "solid"
				},
				{
					"code": "MA6",
					"name": "Artkal MA6",
					"hex": "#FFA80C",
					"finish": "solid"
				},
				{
					"code": "MA7",
					"name": "Artkal MA7",
					"hex": "#FF8837",
					"finish": "solid"
				},
				{
					"code": "MA8",
					"name": "Artkal MA8",
					"hex": "#EAC431",
					"finish": "solid"
				},
				{
					"code": "MA9",
					"name": "Artkal MA9",
					"hex": "#F1AA8F",
					"finish": "solid"
				},
				{
					"code": "MA10",
					"name": "Artkal MA10",
					"hex": "#FF8F42",
					"finish": "solid"
				},
				{
					"code": "MA11",
					"name": "Artkal MA11",
					"hex": "#FFE1A1",
					"finish": "solid"
				},
				{
					"code": "MA12",
					"name": "Artkal MA12",
					"hex": "#F4B39C",
					"finish": "solid"
				},
				{
					"code": "MA13",
					"name": "Artkal MA13",
					"hex": "#FFB100",
					"finish": "solid"
				},
				{
					"code": "MA14",
					"name": "Artkal MA14",
					"hex": "#FF6510",
					"finish": "solid"
				},
				{
					"code": "MA15",
					"name": "Artkal MA15",
					"hex": "#DAF05C",
					"finish": "solid"
				},
				{
					"code": "MA16",
					"name": "Artkal MA16",
					"hex": "#F9FBBE",
					"finish": "solid"
				},
				{
					"code": "MA17",
					"name": "Artkal MA17",
					"hex": "#FFD976",
					"finish": "solid"
				},
				{
					"code": "MA18",
					"name": "Artkal MA18",
					"hex": "#FFCA9A",
					"finish": "solid"
				},
				{
					"code": "MA19",
					"name": "Artkal MA19",
					"hex": "#EC7A92",
					"finish": "solid"
				},
				{
					"code": "MA20",
					"name": "Artkal MA20",
					"hex": "#E5BE55",
					"finish": "solid"
				},
				{
					"code": "MA21",
					"name": "Artkal MA21",
					"hex": "#FFE596",
					"finish": "solid"
				},
				{
					"code": "MA22",
					"name": "Artkal MA22",
					"hex": "#F7E898",
					"finish": "solid"
				},
				{
					"code": "MA23",
					"name": "Artkal MA23",
					"hex": "#F0CBB1",
					"finish": "solid"
				},
				{
					"code": "MA24",
					"name": "Artkal MA24",
					"hex": "#F5FCD1",
					"finish": "solid"
				},
				{
					"code": "MA25",
					"name": "Artkal MA25",
					"hex": "#F6D487",
					"finish": "solid"
				},
				{
					"code": "MA26",
					"name": "Artkal MA26",
					"hex": "#FFCB4B",
					"finish": "solid"
				},
				{
					"code": "MB1",
					"name": "Artkal MB1",
					"hex": "#D2E318",
					"finish": "solid"
				},
				{
					"code": "MB2",
					"name": "Artkal MB2",
					"hex": "#79CD41",
					"finish": "solid"
				},
				{
					"code": "MB3",
					"name": "Artkal MB3",
					"hex": "#82D7A1",
					"finish": "solid"
				},
				{
					"code": "MB4",
					"name": "Artkal MB4",
					"hex": "#65DF4F",
					"finish": "solid"
				},
				{
					"code": "MB5",
					"name": "Artkal MB5",
					"hex": "#5FC873",
					"finish": "solid"
				},
				{
					"code": "MB6",
					"name": "Artkal MB6",
					"hex": "#49D1AE",
					"finish": "solid"
				},
				{
					"code": "MB7",
					"name": "Artkal MB7",
					"hex": "#009696",
					"finish": "solid"
				},
				{
					"code": "MB8",
					"name": "Artkal MB8",
					"hex": "#08774F",
					"finish": "solid"
				},
				{
					"code": "MB9",
					"name": "Artkal MB9",
					"hex": "#183823",
					"finish": "solid"
				},
				{
					"code": "MB10",
					"name": "Artkal MB10",
					"hex": "#83CFC3",
					"finish": "solid"
				},
				{
					"code": "MB11",
					"name": "Artkal MB11",
					"hex": "#5A6A27",
					"finish": "solid"
				},
				{
					"code": "MB12",
					"name": "Artkal MB12",
					"hex": "#045F45",
					"finish": "solid"
				},
				{
					"code": "MB13",
					"name": "Artkal MB13",
					"hex": "#E2FFB3",
					"finish": "solid"
				},
				{
					"code": "MB14",
					"name": "Artkal MB14",
					"hex": "#9DD12E",
					"finish": "solid"
				},
				{
					"code": "MB15",
					"name": "Artkal MB15",
					"hex": "#254B3C",
					"finish": "solid"
				},
				{
					"code": "MB16",
					"name": "Artkal MB16",
					"hex": "#D0FCAD",
					"finish": "solid"
				},
				{
					"code": "MB17",
					"name": "Artkal MB17",
					"hex": "#8CA12A",
					"finish": "solid"
				},
				{
					"code": "MB18",
					"name": "Artkal MB18",
					"hex": "#D2D958",
					"finish": "solid"
				},
				{
					"code": "MB19",
					"name": "Artkal MB19",
					"hex": "#49BCA9",
					"finish": "solid"
				},
				{
					"code": "MB20",
					"name": "Artkal MB20",
					"hex": "#E8FDEC",
					"finish": "solid"
				},
				{
					"code": "MB21",
					"name": "Artkal MB21",
					"hex": "#188B81",
					"finish": "solid"
				},
				{
					"code": "MB22",
					"name": "Artkal MB22",
					"hex": "#0C5C5B",
					"finish": "solid"
				},
				{
					"code": "MB23",
					"name": "Artkal MB23",
					"hex": "#3D461B",
					"finish": "solid"
				},
				{
					"code": "MB24",
					"name": "Artkal MB24",
					"hex": "#EAFCB6",
					"finish": "solid"
				},
				{
					"code": "MB25",
					"name": "Artkal MB25",
					"hex": "#538771",
					"finish": "solid"
				},
				{
					"code": "MB26",
					"name": "Artkal MB26",
					"hex": "#8A7A40",
					"finish": "solid"
				},
				{
					"code": "MB27",
					"name": "Artkal MB27",
					"hex": "#D2DEB6",
					"finish": "solid"
				},
				{
					"code": "MB28",
					"name": "Artkal MB28",
					"hex": "#9FF4C2",
					"finish": "solid"
				},
				{
					"code": "MB29",
					"name": "Artkal MB29",
					"hex": "#BBD747",
					"finish": "solid"
				},
				{
					"code": "MB30",
					"name": "Artkal MB30",
					"hex": "#F5FFE6",
					"finish": "solid"
				},
				{
					"code": "MB31",
					"name": "Artkal MB31",
					"hex": "#BFE1C2",
					"finish": "solid"
				},
				{
					"code": "MB32",
					"name": "Artkal MB32",
					"hex": "#9FBA5C",
					"finish": "solid"
				},
				{
					"code": "MC1",
					"name": "Artkal MC1",
					"hex": "#D5E3DE",
					"finish": "solid"
				},
				{
					"code": "MC2",
					"name": "Artkal MC2",
					"hex": "#BBF1F4",
					"finish": "solid"
				},
				{
					"code": "MC3",
					"name": "Artkal MC3",
					"hex": "#73C0DF",
					"finish": "solid"
				},
				{
					"code": "MC4",
					"name": "Artkal MC4",
					"hex": "#33B3E1",
					"finish": "solid"
				},
				{
					"code": "MC5",
					"name": "Artkal MC5",
					"hex": "#00A3CA",
					"finish": "solid"
				},
				{
					"code": "MC6",
					"name": "Artkal MC6",
					"hex": "#58A0D9",
					"finish": "solid"
				},
				{
					"code": "MC7",
					"name": "Artkal MC7",
					"hex": "#0588CC",
					"finish": "solid"
				},
				{
					"code": "MC8",
					"name": "Artkal MC8",
					"hex": "#005F9E",
					"finish": "solid"
				},
				{
					"code": "MC9",
					"name": "Artkal MC9",
					"hex": "#086FB9",
					"finish": "solid"
				},
				{
					"code": "MC10",
					"name": "Artkal MC10",
					"hex": "#52B4E0",
					"finish": "solid"
				},
				{
					"code": "MC11",
					"name": "Artkal MC11",
					"hex": "#00A9B9",
					"finish": "solid"
				},
				{
					"code": "MC12",
					"name": "Artkal MC12",
					"hex": "#1C375A",
					"finish": "solid"
				},
				{
					"code": "MC13",
					"name": "Artkal MC13",
					"hex": "#CEE0F0",
					"finish": "solid"
				},
				{
					"code": "MC14",
					"name": "Artkal MC14",
					"hex": "#EBF5F4",
					"finish": "solid"
				},
				{
					"code": "MC15",
					"name": "Artkal MC15",
					"hex": "#00AAAD",
					"finish": "solid"
				},
				{
					"code": "MC16",
					"name": "Artkal MC16",
					"hex": "#004C7D",
					"finish": "solid"
				},
				{
					"code": "MC17",
					"name": "Artkal MC17",
					"hex": "#5BD4F6",
					"finish": "solid"
				},
				{
					"code": "MC18",
					"name": "Artkal MC18",
					"hex": "#36515C",
					"finish": "solid"
				},
				{
					"code": "MC19",
					"name": "Artkal MC19",
					"hex": "#0F909D",
					"finish": "solid"
				},
				{
					"code": "MC20",
					"name": "Artkal MC20",
					"hex": "#0084B7",
					"finish": "solid"
				},
				{
					"code": "MC21",
					"name": "Artkal MC21",
					"hex": "#DDECFA",
					"finish": "solid"
				},
				{
					"code": "MC22",
					"name": "Artkal MC22",
					"hex": "#84BAC2",
					"finish": "solid"
				},
				{
					"code": "MC23",
					"name": "Artkal MC23",
					"hex": "#CBDBDB",
					"finish": "solid"
				},
				{
					"code": "MC24",
					"name": "Artkal MC24",
					"hex": "#88BDE2",
					"finish": "solid"
				},
				{
					"code": "MC25",
					"name": "Artkal MC25",
					"hex": "#B3ECE0",
					"finish": "solid"
				},
				{
					"code": "MC26",
					"name": "Artkal MC26",
					"hex": "#3E9EBF",
					"finish": "solid"
				},
				{
					"code": "MC27",
					"name": "Artkal MC27",
					"hex": "#E9F0F3",
					"finish": "solid"
				},
				{
					"code": "MC28",
					"name": "Artkal MC28",
					"hex": "#C2CDE3",
					"finish": "solid"
				},
				{
					"code": "MC29",
					"name": "Artkal MC29",
					"hex": "#586B8F",
					"finish": "solid"
				},
				{
					"code": "MD1",
					"name": "Artkal MD1",
					"hex": "#7292E2",
					"finish": "solid"
				},
				{
					"code": "MD2",
					"name": "Artkal MD2",
					"hex": "#6E8CCC",
					"finish": "solid"
				},
				{
					"code": "MD3",
					"name": "Artkal MD3",
					"hex": "#13419A",
					"finish": "solid"
				},
				{
					"code": "MD4",
					"name": "Artkal MD4",
					"hex": "#1E3175",
					"finish": "solid"
				},
				{
					"code": "MD5",
					"name": "Artkal MD5",
					"hex": "#B850B2",
					"finish": "solid"
				},
				{
					"code": "MD6",
					"name": "Artkal MD6",
					"hex": "#AD92E9",
					"finish": "solid"
				},
				{
					"code": "MD7",
					"name": "Artkal MD7",
					"hex": "#5F2D91",
					"finish": "solid"
				},
				{
					"code": "MD8",
					"name": "Artkal MD8",
					"hex": "#D7CDF1",
					"finish": "solid"
				},
				{
					"code": "MD9",
					"name": "Artkal MD9",
					"hex": "#BDB2E6",
					"finish": "solid"
				},
				{
					"code": "MD10",
					"name": "Artkal MD10",
					"hex": "#251B58",
					"finish": "solid"
				},
				{
					"code": "MD11",
					"name": "Artkal MD11",
					"hex": "#A2BBE7",
					"finish": "solid"
				},
				{
					"code": "MD12",
					"name": "Artkal MD12",
					"hex": "#CF8BBE",
					"finish": "solid"
				},
				{
					"code": "MD13",
					"name": "Artkal MD13",
					"hex": "#B80096",
					"finish": "solid"
				},
				{
					"code": "MD14",
					"name": "Artkal MD14",
					"hex": "#A137A7",
					"finish": "solid"
				},
				{
					"code": "MD15",
					"name": "Artkal MD15",
					"hex": "#4A388A",
					"finish": "solid"
				},
				{
					"code": "MD16",
					"name": "Artkal MD16",
					"hex": "#DCE8F6",
					"finish": "solid"
				},
				{
					"code": "MD17",
					"name": "Artkal MD17",
					"hex": "#AECEF0",
					"finish": "solid"
				},
				{
					"code": "MD18",
					"name": "Artkal MD18",
					"hex": "#B38EDB",
					"finish": "solid"
				},
				{
					"code": "MD19",
					"name": "Artkal MD19",
					"hex": "#E8D2EA",
					"finish": "solid"
				},
				{
					"code": "MD20",
					"name": "Artkal MD20",
					"hex": "#B460C3",
					"finish": "solid"
				},
				{
					"code": "MD21",
					"name": "Artkal MD21",
					"hex": "#842A94",
					"finish": "solid"
				},
				{
					"code": "MD22",
					"name": "Artkal MD22",
					"hex": "#4B5E9E",
					"finish": "solid"
				},
				{
					"code": "MD23",
					"name": "Artkal MD23",
					"hex": "#D6D2E2",
					"finish": "solid"
				},
				{
					"code": "MD24",
					"name": "Artkal MD24",
					"hex": "#7776D1",
					"finish": "solid"
				},
				{
					"code": "MD25",
					"name": "Artkal MD25",
					"hex": "#3837A8",
					"finish": "solid"
				},
				{
					"code": "MD26",
					"name": "Artkal MD26",
					"hex": "#DDC8DD",
					"finish": "solid"
				},
				{
					"code": "ME1",
					"name": "Artkal ME1",
					"hex": "#FDD6C9",
					"finish": "solid"
				},
				{
					"code": "ME2",
					"name": "Artkal ME2",
					"hex": "#FFD8F4",
					"finish": "solid"
				},
				{
					"code": "ME3",
					"name": "Artkal ME3",
					"hex": "#FFA0C3",
					"finish": "solid"
				},
				{
					"code": "ME4",
					"name": "Artkal ME4",
					"hex": "#F67AAB",
					"finish": "solid"
				},
				{
					"code": "ME5",
					"name": "Artkal ME5",
					"hex": "#DA5B95",
					"finish": "solid"
				},
				{
					"code": "ME6",
					"name": "Artkal ME6",
					"hex": "#FF4B78",
					"finish": "solid"
				},
				{
					"code": "ME7",
					"name": "Artkal ME7",
					"hex": "#9E156B",
					"finish": "solid"
				},
				{
					"code": "ME8",
					"name": "Artkal ME8",
					"hex": "#FFE1E6",
					"finish": "solid"
				},
				{
					"code": "ME9",
					"name": "Artkal ME9",
					"hex": "#F378CA",
					"finish": "solid"
				},
				{
					"code": "ME10",
					"name": "Artkal ME10",
					"hex": "#BE316D",
					"finish": "solid"
				},
				{
					"code": "ME11",
					"name": "Artkal ME11",
					"hex": "#FFE8DA",
					"finish": "solid"
				},
				{
					"code": "ME12",
					"name": "Artkal ME12",
					"hex": "#FFA5C6",
					"finish": "solid"
				},
				{
					"code": "ME13",
					"name": "Artkal ME13",
					"hex": "#B53883",
					"finish": "solid"
				},
				{
					"code": "ME14",
					"name": "Artkal ME14",
					"hex": "#FFDDC7",
					"finish": "solid"
				},
				{
					"code": "ME15",
					"name": "Artkal ME15",
					"hex": "#E5C6D0",
					"finish": "solid"
				},
				{
					"code": "ME16",
					"name": "Artkal ME16",
					"hex": "#F9F2EB",
					"finish": "solid"
				},
				{
					"code": "ME17",
					"name": "Artkal ME17",
					"hex": "#E7DCE6",
					"finish": "solid"
				},
				{
					"code": "ME18",
					"name": "Artkal ME18",
					"hex": "#FFD3E6",
					"finish": "solid"
				},
				{
					"code": "ME19",
					"name": "Artkal ME19",
					"hex": "#FFD5EC",
					"finish": "solid"
				},
				{
					"code": "ME20",
					"name": "Artkal ME20",
					"hex": "#F3DCE8",
					"finish": "solid"
				},
				{
					"code": "ME21",
					"name": "Artkal ME21",
					"hex": "#BD9CA3",
					"finish": "solid"
				},
				{
					"code": "ME22",
					"name": "Artkal ME22",
					"hex": "#C578A5",
					"finish": "solid"
				},
				{
					"code": "ME23",
					"name": "Artkal ME23",
					"hex": "#A37A9B",
					"finish": "solid"
				},
				{
					"code": "ME24",
					"name": "Artkal ME24",
					"hex": "#F4E8FF",
					"finish": "solid"
				},
				{
					"code": "MF1",
					"name": "Artkal MF1",
					"hex": "#FF7F67",
					"finish": "solid"
				},
				{
					"code": "MF2",
					"name": "Artkal MF2",
					"hex": "#FF5D46",
					"finish": "solid"
				},
				{
					"code": "MF3",
					"name": "Artkal MF3",
					"hex": "#E3564A",
					"finish": "solid"
				},
				{
					"code": "MF4",
					"name": "Artkal MF4",
					"hex": "#C7270D",
					"finish": "solid"
				},
				{
					"code": "MF5",
					"name": "Artkal MF5",
					"hex": "#BE0A27",
					"finish": "solid"
				},
				{
					"code": "MF6",
					"name": "Artkal MF6",
					"hex": "#83411E",
					"finish": "solid"
				},
				{
					"code": "MF7",
					"name": "Artkal MF7",
					"hex": "#730037",
					"finish": "solid"
				},
				{
					"code": "MF8",
					"name": "Artkal MF8",
					"hex": "#AB0022",
					"finish": "solid"
				},
				{
					"code": "MF9",
					"name": "Artkal MF9",
					"hex": "#DE7995",
					"finish": "solid"
				},
				{
					"code": "MF10",
					"name": "Artkal MF10",
					"hex": "#AB613C",
					"finish": "solid"
				},
				{
					"code": "MF11",
					"name": "Artkal MF11",
					"hex": "#5C2929",
					"finish": "solid"
				},
				{
					"code": "MF12",
					"name": "Artkal MF12",
					"hex": "#F34461",
					"finish": "solid"
				},
				{
					"code": "MF13",
					"name": "Artkal MF13",
					"hex": "#C64239",
					"finish": "solid"
				},
				{
					"code": "MF14",
					"name": "Artkal MF14",
					"hex": "#FFA5BB",
					"finish": "solid"
				},
				{
					"code": "MF15",
					"name": "Artkal MF15",
					"hex": "#BC0018",
					"finish": "solid"
				},
				{
					"code": "MF16",
					"name": "Artkal MF16",
					"hex": "#FFD7CB",
					"finish": "solid"
				},
				{
					"code": "MF17",
					"name": "Artkal MF17",
					"hex": "#F19D8A",
					"finish": "solid"
				},
				{
					"code": "MF18",
					"name": "Artkal MF18",
					"hex": "#DC7B45",
					"finish": "solid"
				},
				{
					"code": "MF19",
					"name": "Artkal MF19",
					"hex": "#C74651",
					"finish": "solid"
				},
				{
					"code": "MF20",
					"name": "Artkal MF20",
					"hex": "#D8A89E",
					"finish": "solid"
				},
				{
					"code": "MF21",
					"name": "Artkal MF21",
					"hex": "#EB9DB9",
					"finish": "solid"
				},
				{
					"code": "MF22",
					"name": "Artkal MF22",
					"hex": "#FFD4D4",
					"finish": "solid"
				},
				{
					"code": "MF23",
					"name": "Artkal MF23",
					"hex": "#EA8474",
					"finish": "solid"
				},
				{
					"code": "MF24",
					"name": "Artkal MF24",
					"hex": "#F7C1C5",
					"finish": "solid"
				},
				{
					"code": "MF25",
					"name": "Artkal MF25",
					"hex": "#FC5768",
					"finish": "solid"
				},
				{
					"code": "MG1",
					"name": "Artkal MG1",
					"hex": "#FFE7C8",
					"finish": "solid"
				},
				{
					"code": "MG2",
					"name": "Artkal MG2",
					"hex": "#FFD6C3",
					"finish": "solid"
				},
				{
					"code": "MG3",
					"name": "Artkal MG3",
					"hex": "#EEB694",
					"finish": "solid"
				},
				{
					"code": "MG4",
					"name": "Artkal MG4",
					"hex": "#D9A58C",
					"finish": "solid"
				},
				{
					"code": "MG5",
					"name": "Artkal MG5",
					"hex": "#F49630",
					"finish": "solid"
				},
				{
					"code": "MG6",
					"name": "Artkal MG6",
					"hex": "#F19937",
					"finish": "solid"
				},
				{
					"code": "MG7",
					"name": "Artkal MG7",
					"hex": "#AC745B",
					"finish": "solid"
				},
				{
					"code": "MG8",
					"name": "Artkal MG8",
					"hex": "#694A42",
					"finish": "solid"
				},
				{
					"code": "MG9",
					"name": "Artkal MG9",
					"hex": "#F7CC9D",
					"finish": "solid"
				},
				{
					"code": "MG10",
					"name": "Artkal MG10",
					"hex": "#C7832F",
					"finish": "solid"
				},
				{
					"code": "MG11",
					"name": "Artkal MG11",
					"hex": "#D3C391",
					"finish": "solid"
				},
				{
					"code": "MG12",
					"name": "Artkal MG12",
					"hex": "#E6B986",
					"finish": "solid"
				},
				{
					"code": "MG13",
					"name": "Artkal MG13",
					"hex": "#C67B4F",
					"finish": "solid"
				},
				{
					"code": "MG14",
					"name": "Artkal MG14",
					"hex": "#8D6242",
					"finish": "solid"
				},
				{
					"code": "MG15",
					"name": "Artkal MG15",
					"hex": "#F6F7E2",
					"finish": "solid"
				},
				{
					"code": "MG16",
					"name": "Artkal MG16",
					"hex": "#F2E7D7",
					"finish": "solid"
				},
				{
					"code": "MG17",
					"name": "Artkal MG17",
					"hex": "#786562",
					"finish": "solid"
				},
				{
					"code": "MG18",
					"name": "Artkal MG18",
					"hex": "#FEF5EB",
					"finish": "solid"
				},
				{
					"code": "MG19",
					"name": "Artkal MG19",
					"hex": "#F0AB47",
					"finish": "solid"
				},
				{
					"code": "MG20",
					"name": "Artkal MG20",
					"hex": "#AE6949",
					"finish": "solid"
				},
				{
					"code": "MG21",
					"name": "Artkal MG21",
					"hex": "#BF8C6E",
					"finish": "solid"
				},
				{
					"code": "MH2",
					"name": "Artkal MH2",
					"hex": "#FFFFFF",
					"finish": "solid"
				},
				{
					"code": "MH3",
					"name": "Artkal MH3",
					"hex": "#9B9B9B",
					"finish": "solid"
				},
				{
					"code": "MH4",
					"name": "Artkal MH4",
					"hex": "#6D6D6D",
					"finish": "solid"
				},
				{
					"code": "MH5",
					"name": "Artkal MH5",
					"hex": "#4D4D4D",
					"finish": "solid"
				},
				{
					"code": "MH6",
					"name": "Artkal MH6",
					"hex": "#3A3A3A",
					"finish": "solid"
				},
				{
					"code": "MH7",
					"name": "Artkal MH7",
					"hex": "#000000",
					"finish": "solid"
				},
				{
					"code": "MH8",
					"name": "Artkal MH8",
					"hex": "#FFF0F1",
					"finish": "solid"
				},
				{
					"code": "MH9",
					"name": "Artkal MH9",
					"hex": "#E3E6DF",
					"finish": "solid"
				},
				{
					"code": "MH10",
					"name": "Artkal MH10",
					"hex": "#E2E0E7",
					"finish": "solid"
				},
				{
					"code": "MH11",
					"name": "Artkal MH11",
					"hex": "#BCB8B5",
					"finish": "solid"
				},
				{
					"code": "MH12",
					"name": "Artkal MH12",
					"hex": "#F7F3E1",
					"finish": "solid"
				},
				{
					"code": "MH13",
					"name": "Artkal MH13",
					"hex": "#EADDC8",
					"finish": "solid"
				},
				{
					"code": "MH14",
					"name": "Artkal MH14",
					"hex": "#B8C8C5",
					"finish": "solid"
				},
				{
					"code": "MH15",
					"name": "Artkal MH15",
					"hex": "#99ABAC",
					"finish": "solid"
				},
				{
					"code": "MH16",
					"name": "Artkal MH16",
					"hex": "#444236",
					"finish": "solid"
				},
				{
					"code": "MH17",
					"name": "Artkal MH17",
					"hex": "#FAFBF5",
					"finish": "solid"
				},
				{
					"code": "MH18",
					"name": "Artkal MH18",
					"hex": "#FEFEEE",
					"finish": "solid"
				},
				{
					"code": "MH19",
					"name": "Artkal MH19",
					"hex": "#FBF2E4",
					"finish": "solid"
				},
				{
					"code": "MH20",
					"name": "Artkal MH20",
					"hex": "#9EAEAD",
					"finish": "solid"
				},
				{
					"code": "MH21",
					"name": "Artkal MH21",
					"hex": "#FDFFF2",
					"finish": "solid"
				},
				{
					"code": "MH22",
					"name": "Artkal MH22",
					"hex": "#EDEDE7",
					"finish": "solid"
				},
				{
					"code": "MH23",
					"name": "Artkal MH23",
					"hex": "#B4B8A7",
					"finish": "solid"
				},
				{
					"code": "MM1",
					"name": "Artkal MM1",
					"hex": "#AEBBA8",
					"finish": "solid"
				},
				{
					"code": "MM2",
					"name": "Artkal MM2",
					"hex": "#729376",
					"finish": "solid"
				},
				{
					"code": "MM3",
					"name": "Artkal MM3",
					"hex": "#6A8890",
					"finish": "solid"
				},
				{
					"code": "MM4",
					"name": "Artkal MM4",
					"hex": "#BEB39D",
					"finish": "solid"
				},
				{
					"code": "MM5",
					"name": "Artkal MM5",
					"hex": "#B8B78C",
					"finish": "solid"
				},
				{
					"code": "MM6",
					"name": "Artkal MM6",
					"hex": "#B2AC93",
					"finish": "solid"
				},
				{
					"code": "MM7",
					"name": "Artkal MM7",
					"hex": "#BC9F94",
					"finish": "solid"
				},
				{
					"code": "MM8",
					"name": "Artkal MM8",
					"hex": "#968381",
					"finish": "solid"
				},
				{
					"code": "MM9",
					"name": "Artkal MM9",
					"hex": "#B39D88",
					"finish": "solid"
				},
				{
					"code": "MM10",
					"name": "Artkal MM10",
					"hex": "#B796A3",
					"finish": "solid"
				},
				{
					"code": "MM11",
					"name": "Artkal MM11",
					"hex": "#B096B9",
					"finish": "solid"
				},
				{
					"code": "MM12",
					"name": "Artkal MM12",
					"hex": "#685951",
					"finish": "solid"
				},
				{
					"code": "MM13",
					"name": "Artkal MM13",
					"hex": "#C79582",
					"finish": "solid"
				},
				{
					"code": "MM14",
					"name": "Artkal MM14",
					"hex": "#CA694F",
					"finish": "solid"
				},
				{
					"code": "MM15",
					"name": "Artkal MM15",
					"hex": "#929FA9",
					"finish": "solid"
				},
				{
					"code": "MH1",
					"name": "Transparent",
					"hex": null,
					"finish": "transparent"
				}
			]
		},
		{
			"id": "artkal-s",
			"name": "Artkal S 标准豆（5mm）",
			"short": "Artkal S",
			"group": "Artkal",
			"brand": "Artkal",
			"series": "S Midi",
			"sizeMm": 5,
			"notes": "199 community RGB references; special finishes are screen approximations.",
			"colors": [
				{
					"code": "S01",
					"name": "White",
					"hex": "#EAEEF3",
					"finish": "solid"
				},
				{
					"code": "S02",
					"name": "Burning Sand",
					"hex": "#EE927C",
					"finish": "solid"
				},
				{
					"code": "S03",
					"name": "Tangerine",
					"hex": "#FFA630",
					"finish": "solid"
				},
				{
					"code": "S04",
					"name": "Orange",
					"hex": "#EB6027",
					"finish": "solid"
				},
				{
					"code": "S05",
					"name": "Tall Poppy",
					"hex": "#CB3531",
					"finish": "solid"
				},
				{
					"code": "S06",
					"name": "Raspberry Pink",
					"hex": "#EF67B2",
					"finish": "solid"
				},
				{
					"code": "S07",
					"name": "Gray",
					"hex": "#959698",
					"finish": "solid"
				},
				{
					"code": "S08",
					"name": "Emerald",
					"hex": "#1FC467",
					"finish": "solid"
				},
				{
					"code": "S09",
					"name": "Dark Green",
					"hex": "#00685E",
					"finish": "solid"
				},
				{
					"code": "S10",
					"name": "Baby Blue",
					"hex": "#2EABD8",
					"finish": "solid"
				},
				{
					"code": "S11",
					"name": "Dark Blue",
					"hex": "#004FA4",
					"finish": "solid"
				},
				{
					"code": "S12",
					"name": "Pastel Lavender",
					"hex": "#9165B2",
					"finish": "solid"
				},
				{
					"code": "S13",
					"name": "Black",
					"hex": "#292A2B",
					"finish": "solid"
				},
				{
					"code": "S14",
					"name": "Sandstorm",
					"hex": "#E1C835",
					"finish": "solid"
				},
				{
					"code": "S15",
					"name": "Redwood",
					"hex": "#9A4541",
					"finish": "solid"
				},
				{
					"code": "S16",
					"name": "Brown",
					"hex": "#65463D",
					"finish": "solid"
				},
				{
					"code": "S17",
					"name": "Light Brown",
					"hex": "#895D49",
					"finish": "solid"
				},
				{
					"code": "S18",
					"name": "Sand",
					"hex": "#DCA384",
					"finish": "solid"
				},
				{
					"code": "S19",
					"name": "Bubble Gun",
					"hex": "#F2BFB8",
					"finish": "solid"
				},
				{
					"code": "S20",
					"name": "Green",
					"hex": "#009053",
					"finish": "solid"
				},
				{
					"code": "S21",
					"name": "Pastel Green",
					"hex": "#8BB23A",
					"finish": "solid"
				},
				{
					"code": "S22",
					"name": "Purple",
					"hex": "#48337E",
					"finish": "solid"
				},
				{
					"code": "S23",
					"name": "Royal Purple",
					"hex": "#644FA4",
					"finish": "solid"
				},
				{
					"code": "S24",
					"name": "True Blue",
					"hex": "#0078BF",
					"finish": "solid"
				},
				{
					"code": "S25",
					"name": "Hot Pink",
					"hex": "#DC519A",
					"finish": "solid"
				},
				{
					"code": "S26",
					"name": "Magenta",
					"hex": "#DA4383",
					"finish": "solid"
				},
				{
					"code": "S27",
					"name": "Yellow",
					"hex": "#EAC125",
					"finish": "solid"
				},
				{
					"code": "S28",
					"name": "Lily Pink",
					"hex": "#DDA1CC",
					"finish": "solid"
				},
				{
					"code": "S29",
					"name": "Pastel Yellow",
					"hex": "#E1D367",
					"finish": "solid"
				},
				{
					"code": "S30",
					"name": "Shadow Green",
					"hex": "#9EC9CD",
					"finish": "solid"
				},
				{
					"code": "S31",
					"name": "Sea Mist",
					"hex": "#B2D7CE",
					"finish": "solid"
				},
				{
					"code": "S32",
					"name": "Beeswax",
					"hex": "#EED39E",
					"finish": "solid"
				},
				{
					"code": "S33",
					"name": "Maverick",
					"hex": "#C0B7D7",
					"finish": "solid"
				},
				{
					"code": "S34",
					"name": "Red",
					"hex": "#B61927",
					"finish": "solid"
				},
				{
					"code": "S35",
					"name": "Mona Lisa",
					"hex": "#E1CCD2",
					"finish": "solid"
				},
				{
					"code": "S36",
					"name": "Old Pink",
					"hex": "#CE6D83",
					"finish": "solid"
				},
				{
					"code": "S37",
					"name": "Blue-Green",
					"hex": "#60BFCB",
					"finish": "solid"
				},
				{
					"code": "S38",
					"name": "Burgundy",
					"hex": "#A3134A",
					"finish": "solid"
				},
				{
					"code": "S39",
					"name": "Yellow Orange",
					"hex": "#E68739",
					"finish": "solid"
				},
				{
					"code": "S40",
					"name": "Carnation Pink",
					"hex": "#E182B0",
					"finish": "solid"
				},
				{
					"code": "S41",
					"name": "Copper",
					"hex": "#9D5B2E",
					"finish": "solid"
				},
				{
					"code": "S42",
					"name": "Silver",
					"hex": "#676B73",
					"finish": "effect"
				},
				{
					"code": "S43",
					"name": "Dark Gray",
					"hex": "#70757B",
					"finish": "solid"
				},
				{
					"code": "S44",
					"name": "Sky Blue",
					"hex": "#A7CDDE",
					"finish": "solid"
				},
				{
					"code": "S45",
					"name": "Medium Turquoise",
					"hex": "#00A5A1",
					"finish": "solid"
				},
				{
					"code": "S46",
					"name": "Bright Green",
					"hex": "#8EC324",
					"finish": "solid"
				},
				{
					"code": "S47",
					"name": "Marigold",
					"hex": "#B27938",
					"finish": "solid"
				},
				{
					"code": "S48",
					"name": "Corn",
					"hex": "#ECC03D",
					"finish": "solid"
				},
				{
					"code": "S49",
					"name": "Mulberry Wood",
					"hex": "#921E5D",
					"finish": "solid"
				},
				{
					"code": "S50",
					"name": "Mandys Pink",
					"hex": "#E2A488",
					"finish": "solid"
				},
				{
					"code": "S51",
					"name": "Spring Sun",
					"hex": "#DFDABD",
					"finish": "solid"
				},
				{
					"code": "S52",
					"name": "Picasso",
					"hex": "#EADE7F",
					"finish": "solid"
				},
				{
					"code": "S53",
					"name": "Turquoise",
					"hex": "#55A4D9",
					"finish": "solid"
				},
				{
					"code": "S54",
					"name": "Light Blue",
					"hex": "#0084CE",
					"finish": "solid"
				},
				{
					"code": "S55",
					"name": "Pistachio",
					"hex": "#97CF87",
					"finish": "solid"
				},
				{
					"code": "S56",
					"name": "Bright Carrot",
					"hex": "#F96F40",
					"finish": "solid"
				},
				{
					"code": "S57",
					"name": "Buccaneer",
					"hex": "#B35540",
					"finish": "solid"
				},
				{
					"code": "S58",
					"name": "Paprika",
					"hex": "#B11836",
					"finish": "solid"
				},
				{
					"code": "S59",
					"name": "Butterfly Bush",
					"hex": "#4F3989",
					"finish": "solid"
				},
				{
					"code": "S60",
					"name": "Lavender",
					"hex": "#8A7EC2",
					"finish": "solid"
				},
				{
					"code": "S61",
					"name": "Key Lomen Pie",
					"hex": "#CDC03F",
					"finish": "solid"
				},
				{
					"code": "S62",
					"name": "Green Tea",
					"hex": "#00765F",
					"finish": "solid"
				},
				{
					"code": "S63",
					"name": "Metallic Gold",
					"hex": "#696046",
					"finish": "effect"
				},
				{
					"code": "S64",
					"name": "Black Rock",
					"hex": "#36384D",
					"finish": "solid"
				},
				{
					"code": "S65",
					"name": "Canary",
					"hex": "#E2E65D",
					"finish": "solid"
				},
				{
					"code": "S66",
					"name": "Blaze Orange",
					"hex": "#E5533C",
					"finish": "solid"
				},
				{
					"code": "S67",
					"name": "Vanilla",
					"hex": "#E9C1A6",
					"finish": "solid"
				},
				{
					"code": "S68",
					"name": "Tan",
					"hex": "#CC9B74",
					"finish": "solid"
				},
				{
					"code": "S69",
					"name": "Mine Shaft",
					"hex": "#383E44",
					"finish": "solid"
				},
				{
					"code": "S70",
					"name": "Drark Algae",
					"hex": "#ADAD29",
					"finish": "solid"
				},
				{
					"code": "S71",
					"name": "Jade Green",
					"hex": "#007D2B",
					"finish": "solid"
				},
				{
					"code": "S72",
					"name": "Light Sea Blue",
					"hex": "#68C4D2",
					"finish": "solid"
				},
				{
					"code": "S73",
					"name": "Steel Blue",
					"hex": "#5AB0BF",
					"finish": "solid"
				},
				{
					"code": "S74",
					"name": "Azure",
					"hex": "#009EC2",
					"finish": "solid"
				},
				{
					"code": "S75",
					"name": "Dark Steel Blue",
					"hex": "#0084B2",
					"finish": "solid"
				},
				{
					"code": "S76",
					"name": "Sea Blue",
					"hex": "#0093A9",
					"finish": "solid"
				},
				{
					"code": "S77",
					"name": "Ghost While",
					"hex": "#D4D8D3",
					"finish": "solid"
				},
				{
					"code": "S78",
					"name": "Ash Grey",
					"hex": "#C2C4C2",
					"finish": "solid"
				},
				{
					"code": "S79",
					"name": "Light Gray",
					"hex": "#A7ACAD",
					"finish": "solid"
				},
				{
					"code": "S80",
					"name": "Dark Olive",
					"hex": "#8F8E3C",
					"finish": "solid"
				},
				{
					"code": "S81",
					"name": "Deer",
					"hex": "#BF9168",
					"finish": "solid"
				},
				{
					"code": "S82",
					"name": "Clay",
					"hex": "#AA744E",
					"finish": "solid"
				},
				{
					"code": "S83",
					"name": "Sienna",
					"hex": "#BB6833",
					"finish": "solid"
				},
				{
					"code": "S84",
					"name": "Deep Chestnut",
					"hex": "#BE5D65",
					"finish": "solid"
				},
				{
					"code": "S85",
					"name": "Red Wine",
					"hex": "#99323A",
					"finish": "solid"
				},
				{
					"code": "S86",
					"name": "Goldenrod",
					"hex": "#E8AE00",
					"finish": "solid"
				},
				{
					"code": "S87",
					"name": "Coral Red",
					"hex": "#EC625E",
					"finish": "solid"
				},
				{
					"code": "S88",
					"name": "Dark Pink",
					"hex": "#D62779",
					"finish": "solid"
				},
				{
					"code": "S89",
					"name": "Charcoal Gray",
					"hex": "#565A5E",
					"finish": "solid"
				},
				{
					"code": "S90",
					"name": "Pastel Orange",
					"hex": "#D9B35E",
					"finish": "solid"
				},
				{
					"code": "S91",
					"name": "Brunswick Green",
					"hex": "#153838",
					"finish": "solid"
				},
				{
					"code": "S92",
					"name": "Dandelion",
					"hex": "#CEA433",
					"finish": "solid"
				},
				{
					"code": "S93",
					"name": "Pale Skin",
					"hex": "#DCB794",
					"finish": "solid"
				},
				{
					"code": "S94",
					"name": "Warm Blush",
					"hex": "#DD9285",
					"finish": "solid"
				},
				{
					"code": "S95",
					"name": "Salmon",
					"hex": "#E07B69",
					"finish": "solid"
				},
				{
					"code": "S96",
					"name": "Apricot",
					"hex": "#EF7F61",
					"finish": "solid"
				},
				{
					"code": "S97",
					"name": "Papaya",
					"hex": "#DC772B",
					"finish": "solid"
				},
				{
					"code": "S98",
					"name": "Himalaya Blue",
					"hex": "#6AAEDB",
					"finish": "solid"
				},
				{
					"code": "S99",
					"name": "Waterfall",
					"hex": "#61BBD3",
					"finish": "solid"
				},
				{
					"code": "S100",
					"name": "Lagoon",
					"hex": "#279BBE",
					"finish": "solid"
				},
				{
					"code": "S101",
					"name": "Electric Blue",
					"hex": "#00A7E3",
					"finish": "solid"
				},
				{
					"code": "S102",
					"name": "Pool Blue",
					"hex": "#0077CA",
					"finish": "solid"
				},
				{
					"code": "S103",
					"name": "Caribbian Blue",
					"hex": "#005AA9",
					"finish": "solid"
				},
				{
					"code": "S104",
					"name": "Deep Water",
					"hex": "#007F9E",
					"finish": "solid"
				},
				{
					"code": "S105",
					"name": "Petrol Blue",
					"hex": "#007D91",
					"finish": "solid"
				},
				{
					"code": "S106",
					"name": "Wegdewood Blue",
					"hex": "#00649A",
					"finish": "solid"
				},
				{
					"code": "S107",
					"name": "Pond Blue",
					"hex": "#006C9F",
					"finish": "solid"
				},
				{
					"code": "S108",
					"name": "Seashell Beige",
					"hex": "#CFC179",
					"finish": "solid"
				},
				{
					"code": "S109",
					"name": "Beige",
					"hex": "#C4AE64",
					"finish": "solid"
				},
				{
					"code": "S110",
					"name": "Beach Beige",
					"hex": "#AB9745",
					"finish": "solid"
				},
				{
					"code": "S111",
					"name": "Caffe Latté",
					"hex": "#978138",
					"finish": "solid"
				},
				{
					"code": "S112",
					"name": "Oaktree Brown",
					"hex": "#907C41",
					"finish": "solid"
				},
				{
					"code": "S113",
					"name": "Khaki",
					"hex": "#B6AE84",
					"finish": "solid"
				},
				{
					"code": "S114",
					"name": "Light Greengray",
					"hex": "#A59F65",
					"finish": "solid"
				},
				{
					"code": "S115",
					"name": "Mossy Green",
					"hex": "#938D54",
					"finish": "solid"
				},
				{
					"code": "S116",
					"name": "Earth Green",
					"hex": "#8D8B51",
					"finish": "solid"
				},
				{
					"code": "S117",
					"name": "Sage Green",
					"hex": "#7F7E49",
					"finish": "solid"
				},
				{
					"code": "S118",
					"name": "Pinetree Green",
					"hex": "#5B6E35",
					"finish": "solid"
				},
				{
					"code": "S119",
					"name": "Frosty Blue",
					"hex": "#8AD5C9",
					"finish": "solid"
				},
				{
					"code": "S120",
					"name": "Polar Mint",
					"hex": "#7CD2A5",
					"finish": "solid"
				},
				{
					"code": "S121",
					"name": "Celadon Green",
					"hex": "#72AC9A",
					"finish": "solid"
				},
				{
					"code": "S122",
					"name": "Eucalyptus",
					"hex": "#00B26F",
					"finish": "solid"
				},
				{
					"code": "S123",
					"name": "Clover Field",
					"hex": "#3EB724",
					"finish": "solid"
				},
				{
					"code": "S124",
					"name": "Pooltable Felt",
					"hex": "#0D7535",
					"finish": "solid"
				},
				{
					"code": "S125",
					"name": "Snake Green",
					"hex": "#007D6E",
					"finish": "solid"
				},
				{
					"code": "S126",
					"name": "Dark Eucalyptus",
					"hex": "#006E69",
					"finish": "solid"
				},
				{
					"code": "S127",
					"name": "Marsmallow Rose",
					"hex": "#DFC3E1",
					"finish": "solid"
				},
				{
					"code": "S128",
					"name": "Light Grape",
					"hex": "#D38ED4",
					"finish": "solid"
				},
				{
					"code": "S129",
					"name": "Rosebud Pink",
					"hex": "#D5A6BA",
					"finish": "solid"
				},
				{
					"code": "S130",
					"name": "Fuschia",
					"hex": "#D6668E",
					"finish": "solid"
				},
				{
					"code": "S131",
					"name": "Candy Violet",
					"hex": "#B8AAD9",
					"finish": "solid"
				},
				{
					"code": "S132",
					"name": "Flamingo",
					"hex": "#DF486D",
					"finish": "solid"
				},
				{
					"code": "S133",
					"name": "Pink Plum",
					"hex": "#BC3CA6",
					"finish": "solid"
				},
				{
					"code": "S134",
					"name": "Amethyst",
					"hex": "#803897",
					"finish": "solid"
				},
				{
					"code": "S135",
					"name": "Moonlight Blue",
					"hex": "#A7BAE1",
					"finish": "solid"
				},
				{
					"code": "S136",
					"name": "Summer Rain",
					"hex": "#AFB8DF",
					"finish": "solid"
				},
				{
					"code": "S137",
					"name": "Azur Blue",
					"hex": "#6B9AD4",
					"finish": "solid"
				},
				{
					"code": "S138",
					"name": "Cornflower Blue",
					"hex": "#5A89CE",
					"finish": "solid"
				},
				{
					"code": "S139",
					"name": "Forget Me Not",
					"hex": "#658AD0",
					"finish": "solid"
				},
				{
					"code": "S140",
					"name": "Indigo",
					"hex": "#566CBD",
					"finish": "solid"
				},
				{
					"code": "S141",
					"name": "Horizon Blue",
					"hex": "#4D74C6",
					"finish": "solid"
				},
				{
					"code": "S142",
					"name": "Cobolt",
					"hex": "#416DBE",
					"finish": "solid"
				},
				{
					"code": "S143",
					"name": "Royal Blue",
					"hex": "#30429E",
					"finish": "solid"
				},
				{
					"code": "S144",
					"name": "Marine",
					"hex": "#024288",
					"finish": "solid"
				},
				{
					"code": "S145",
					"name": "Pale Yellow Moss",
					"hex": "#D6CA6A",
					"finish": "solid"
				},
				{
					"code": "S146",
					"name": "Bloodrose Red",
					"hex": "#9D1A38",
					"finish": "solid"
				},
				{
					"code": "S147",
					"name": "Spearmint",
					"hex": "#80B7A1",
					"finish": "solid"
				},
				{
					"code": "S148",
					"name": "Mocha",
					"hex": "#7A594F",
					"finish": "solid"
				},
				{
					"code": "S149",
					"name": "Creme",
					"hex": "#EFDBA1",
					"finish": "solid"
				},
				{
					"code": "S150",
					"name": "Iris Violet",
					"hex": "#8884D0",
					"finish": "solid"
				},
				{
					"code": "S151",
					"name": "Forrest Green",
					"hex": "#345621",
					"finish": "solid"
				},
				{
					"code": "S152",
					"name": "Lilac",
					"hex": "#AEADDC",
					"finish": "solid"
				},
				{
					"code": "S153",
					"name": "Pale Lilac",
					"hex": "#BCC3E1",
					"finish": "solid"
				},
				{
					"code": "S154",
					"name": "Sahara Sand",
					"hex": "#E3C09A",
					"finish": "solid"
				},
				{
					"code": "S155",
					"name": "Sunkissed Teint",
					"hex": "#C58B60",
					"finish": "solid"
				},
				{
					"code": "S156",
					"name": "Steel Grey",
					"hex": "#5A5F65",
					"finish": "solid"
				},
				{
					"code": "S157",
					"name": "Iron Grey",
					"hex": "#4C5156",
					"finish": "solid"
				},
				{
					"code": "S158",
					"name": "Pepper",
					"hex": "#3A3E42",
					"finish": "solid"
				},
				{
					"code": "S159",
					"name": "Oslo Gray",
					"hex": "#82878B",
					"finish": "solid"
				},
				{
					"code": "SE1",
					"name": "Moon",
					"hex": "#F1F4FA",
					"finish": "solid"
				},
				{
					"code": "SE2",
					"name": "Raincloud",
					"hex": "#A2B2D3",
					"finish": "solid"
				},
				{
					"code": "SE3",
					"name": "Winter",
					"hex": "#83A6DC",
					"finish": "solid"
				},
				{
					"code": "SE4",
					"name": "Tide",
					"hex": "#70D8ED",
					"finish": "solid"
				},
				{
					"code": "SE5",
					"name": "Aquamarine",
					"hex": "#69E3D5",
					"finish": "solid"
				},
				{
					"code": "SE6",
					"name": "Neptune",
					"hex": "#2A63C8",
					"finish": "solid"
				},
				{
					"code": "SE7",
					"name": "Rose Quartz",
					"hex": "#D5AEC9",
					"finish": "solid"
				},
				{
					"code": "SE8",
					"name": "Mauve",
					"hex": "#AF739A",
					"finish": "solid"
				},
				{
					"code": "SE9",
					"name": "Dark Mauve",
					"hex": "#704B6D",
					"finish": "solid"
				},
				{
					"code": "SE10",
					"name": "Wild Berry",
					"hex": "#D977CD",
					"finish": "solid"
				},
				{
					"code": "SE11",
					"name": "Sugar Plum",
					"hex": "#B643AC",
					"finish": "solid"
				},
				{
					"code": "SE12",
					"name": "Desert",
					"hex": "#DEB181",
					"finish": "solid"
				},
				{
					"code": "SE13",
					"name": "Peanut",
					"hex": "#BC9D77",
					"finish": "solid"
				},
				{
					"code": "SE14",
					"name": "Toffee",
					"hex": "#AC7F5D",
					"finish": "solid"
				},
				{
					"code": "SE15",
					"name": "Bark",
					"hex": "#A37E66",
					"finish": "solid"
				},
				{
					"code": "SG1",
					"name": "Glow Yellow",
					"hex": "#C6C0B4",
					"finish": "solid"
				},
				{
					"code": "SG2",
					"name": "Glow Pink",
					"hex": "#DFABBC",
					"finish": "solid"
				},
				{
					"code": "SG3",
					"name": "Glow Blue",
					"hex": "#6FADC1",
					"finish": "solid"
				},
				{
					"code": "SL1",
					"name": "Glitter Blue",
					"hex": "#3687B2",
					"finish": "effect"
				},
				{
					"code": "SL2",
					"name": "Glitter Green",
					"hex": "#117C52",
					"finish": "effect"
				},
				{
					"code": "SL3",
					"name": "Glitter Red",
					"hex": "#C22933",
					"finish": "effect"
				},
				{
					"code": "SL4",
					"name": "Glitter Yellow",
					"hex": "#CDBD00",
					"finish": "effect"
				},
				{
					"code": "SN1",
					"name": "Neon Orange",
					"hex": "#FF7405",
					"finish": "effect"
				},
				{
					"code": "SN2",
					"name": "Neon Green",
					"hex": "#01C63E",
					"finish": "effect"
				},
				{
					"code": "SN3",
					"name": "Neon Yellow",
					"hex": "#F2F33C",
					"finish": "effect"
				},
				{
					"code": "SN4",
					"name": "Neon Rose",
					"hex": "#FF477A",
					"finish": "effect"
				},
				{
					"code": "SP1",
					"name": "Pearlescent Green",
					"hex": "#93CA87",
					"finish": "solid"
				},
				{
					"code": "SP2",
					"name": "Pearlescent Tangerine",
					"hex": "#FE7F54",
					"finish": "solid"
				},
				{
					"code": "SP3",
					"name": "Pearlescent Orange",
					"hex": "#F0A149",
					"finish": "solid"
				},
				{
					"code": "SP4",
					"name": "Pearlescent Pink",
					"hex": "#DC9EA9",
					"finish": "solid"
				},
				{
					"code": "SP5",
					"name": "Pearlescent Red",
					"hex": "#D63C53",
					"finish": "solid"
				},
				{
					"code": "SP6",
					"name": "Pearlescent Blue",
					"hex": "#2C4E97",
					"finish": "solid"
				},
				{
					"code": "SP7",
					"name": "Pearlescent Purple",
					"hex": "#64427E",
					"finish": "solid"
				},
				{
					"code": "SP8",
					"name": "Pearlescent White",
					"hex": "#E0DBCA",
					"finish": "solid"
				},
				{
					"code": "ST1",
					"name": "Transparent",
					"hex": "#C7BCB8",
					"finish": "effect"
				},
				{
					"code": "ST2",
					"name": "Transparent Pink",
					"hex": "#F95498",
					"finish": "effect"
				},
				{
					"code": "ST3",
					"name": "Transparent Tangering",
					"hex": "#FF7C45",
					"finish": "effect"
				},
				{
					"code": "ST4",
					"name": "Transparent Yellow",
					"hex": "#DADF3D",
					"finish": "effect"
				},
				{
					"code": "ST5",
					"name": "Transparent Green",
					"hex": "#0FAE58",
					"finish": "effect"
				},
				{
					"code": "ST6",
					"name": "Transparent Purple",
					"hex": "#8477B3",
					"finish": "effect"
				}
			]
		},
		{
			"id": "hama",
			"name": "Hama 标准豆（5mm）",
			"short": "Hama",
			"group": "Hama",
			"brand": "Hama",
			"series": "Midi full reference",
			"sizeMm": 5,
			"notes": "Full 92-color community reference. Effect finishes cannot be represented accurately by one RGB value.",
			"colors": [
				{
					"code": "H01",
					"name": "White",
					"hex": "#E5ECF1",
					"finish": "solid"
				},
				{
					"code": "H02",
					"name": "Cream",
					"hex": "#E4E4C5",
					"finish": "solid"
				},
				{
					"code": "H03",
					"name": "Yellow",
					"hex": "#E9C704",
					"finish": "solid"
				},
				{
					"code": "H04",
					"name": "Orange",
					"hex": "#D14803",
					"finish": "solid"
				},
				{
					"code": "H05",
					"name": "Red",
					"hex": "#B4060E",
					"finish": "solid"
				},
				{
					"code": "H06",
					"name": "Pink",
					"hex": "#EA8AA5",
					"finish": "solid"
				},
				{
					"code": "H07",
					"name": "Purple",
					"hex": "#712297",
					"finish": "solid"
				},
				{
					"code": "H08",
					"name": "Blue",
					"hex": "#0239A3",
					"finish": "solid"
				},
				{
					"code": "H09",
					"name": "Light Blue",
					"hex": "#025BC3",
					"finish": "solid"
				},
				{
					"code": "H10",
					"name": "Green",
					"hex": "#027643",
					"finish": "solid"
				},
				{
					"code": "H11",
					"name": "Light Green",
					"hex": "#19CDA7",
					"finish": "solid"
				},
				{
					"code": "H12",
					"name": "Brown",
					"hex": "#3E271A",
					"finish": "solid"
				},
				{
					"code": "H13",
					"name": "Transparent Red",
					"hex": "#C02435",
					"finish": "effect"
				},
				{
					"code": "H14",
					"name": "Transparent Yellow",
					"hex": "#E4AA32",
					"finish": "effect"
				},
				{
					"code": "H15",
					"name": "Transparent Blue",
					"hex": "#487ED5",
					"finish": "effect"
				},
				{
					"code": "H16",
					"name": "Transparent Green",
					"hex": "#37B876",
					"finish": "effect"
				},
				{
					"code": "H17",
					"name": "Grey",
					"hex": "#838F98",
					"finish": "solid"
				},
				{
					"code": "H18",
					"name": "Black",
					"hex": "#141315",
					"finish": "solid"
				},
				{
					"code": "H19",
					"name": "Clear",
					"hex": "#D8D2CE",
					"finish": "effect"
				},
				{
					"code": "H20",
					"name": "Reddish Brown",
					"hex": "#8D2A0F",
					"finish": "solid"
				},
				{
					"code": "H21",
					"name": "Light Brown",
					"hex": "#BE6C21",
					"finish": "solid"
				},
				{
					"code": "H22",
					"name": "Dark Red",
					"hex": "#91020A",
					"finish": "solid"
				},
				{
					"code": "H24",
					"name": "Translucent Purple",
					"hex": "#683E9A",
					"finish": "effect"
				},
				{
					"code": "H25",
					"name": "Translucent Brown",
					"hex": "#87593D",
					"finish": "effect"
				},
				{
					"code": "H26",
					"name": "Matt Rose",
					"hex": "#E8A498",
					"finish": "solid"
				},
				{
					"code": "H27",
					"name": "Beige",
					"hex": "#DCB18E",
					"finish": "solid"
				},
				{
					"code": "H28",
					"name": "Dark Green",
					"hex": "#1E2C1C",
					"finish": "solid"
				},
				{
					"code": "H29",
					"name": "Claret",
					"hex": "#BF0142",
					"finish": "solid"
				},
				{
					"code": "H30",
					"name": "Burgundy",
					"hex": "#4E0C1B",
					"finish": "solid"
				},
				{
					"code": "H31",
					"name": "Turquoise",
					"hex": "#489AB9",
					"finish": "solid"
				},
				{
					"code": "H32",
					"name": "Neon Fuchsia",
					"hex": "#FF208D",
					"finish": "effect"
				},
				{
					"code": "H33",
					"name": "Cerise",
					"hex": "#FF3956",
					"finish": "solid"
				},
				{
					"code": "H34",
					"name": "Neon Yellow",
					"hex": "#E5EF13",
					"finish": "effect"
				},
				{
					"code": "H35",
					"name": "Neon Red",
					"hex": "#FF2833",
					"finish": "effect"
				},
				{
					"code": "H36",
					"name": "Neon Blue",
					"hex": "#2353B0",
					"finish": "effect"
				},
				{
					"code": "H37",
					"name": "Neon Green",
					"hex": "#06B73C",
					"finish": "effect"
				},
				{
					"code": "H38",
					"name": "Neon Orange",
					"hex": "#FD8600",
					"finish": "effect"
				},
				{
					"code": "H39",
					"name": "Fluorescent Yellow",
					"hex": "#F1F21C",
					"finish": "effect"
				},
				{
					"code": "H40",
					"name": "Fluorescent Orange",
					"hex": "#FE630B",
					"finish": "effect"
				},
				{
					"code": "H41",
					"name": "Fluorescent Blue",
					"hex": "#2659B2",
					"finish": "effect"
				},
				{
					"code": "H42",
					"name": "Fluorescent Green",
					"hex": "#0CBD51",
					"finish": "effect"
				},
				{
					"code": "H43",
					"name": "Pastel Yellow",
					"hex": "#E7E45A",
					"finish": "solid"
				},
				{
					"code": "H44",
					"name": "Pastel Red",
					"hex": "#F96160",
					"finish": "solid"
				},
				{
					"code": "H45",
					"name": "Pastel Purple",
					"hex": "#8E69CD",
					"finish": "solid"
				},
				{
					"code": "H46",
					"name": "Pastel Blue",
					"hex": "#51AEE4",
					"finish": "solid"
				},
				{
					"code": "H47",
					"name": "Pastel Green",
					"hex": "#80DF96",
					"finish": "solid"
				},
				{
					"code": "H48",
					"name": "Pastel Pink",
					"hex": "#D67AD1",
					"finish": "solid"
				},
				{
					"code": "H49",
					"name": "Azure",
					"hex": "#0FACD1",
					"finish": "solid"
				},
				{
					"code": "H55",
					"name": "Green Glow in the Dark",
					"hex": "#FAF8ED",
					"finish": "effect"
				},
				{
					"code": "H56",
					"name": "Red Glow in the Dark",
					"hex": "#EDBF9F",
					"finish": "effect"
				},
				{
					"code": "H57",
					"name": "Blue Glow in the Dark",
					"hex": "#C4D0E3",
					"finish": "effect"
				},
				{
					"code": "H60",
					"name": "Teddybear Brown",
					"hex": "#F0981E",
					"finish": "solid"
				},
				{
					"code": "H61",
					"name": "Gold",
					"hex": "#D99350",
					"finish": "effect"
				},
				{
					"code": "H62",
					"name": "Silver",
					"hex": "#48474A",
					"finish": "effect"
				},
				{
					"code": "H63",
					"name": "Bronze",
					"hex": "#42312F",
					"finish": "effect"
				},
				{
					"code": "H64",
					"name": "Pearl",
					"hex": "#EFEBE4",
					"finish": "effect"
				},
				{
					"code": "H70",
					"name": "Light Grey",
					"hex": "#A5B3C0",
					"finish": "solid"
				},
				{
					"code": "H71",
					"name": "Dark Grey",
					"hex": "#445059",
					"finish": "solid"
				},
				{
					"code": "H72",
					"name": "Translucent Pink",
					"hex": "#F097B0",
					"finish": "effect"
				},
				{
					"code": "H73",
					"name": "Translucent Aqua",
					"hex": "#59AEF5",
					"finish": "effect"
				},
				{
					"code": "H74",
					"name": "Translucent Lilac",
					"hex": "#5B55BD",
					"finish": "effect"
				},
				{
					"code": "H75",
					"name": "Tan",
					"hex": "#B78C6D",
					"finish": "solid"
				},
				{
					"code": "H76",
					"name": "Nougat",
					"hex": "#8A5937",
					"finish": "solid"
				},
				{
					"code": "H77",
					"name": "Cloudy White",
					"hex": "#CED1C8",
					"finish": "effect"
				},
				{
					"code": "H78",
					"name": "Light Peach",
					"hex": "#F7C1AA",
					"finish": "solid"
				},
				{
					"code": "H79",
					"name": "Apricot",
					"hex": "#F87633",
					"finish": "solid"
				},
				{
					"code": "H82",
					"name": "Plum",
					"hex": "#91175A",
					"finish": "solid"
				},
				{
					"code": "H83",
					"name": "Petrol Blue",
					"hex": "#037A9F",
					"finish": "solid"
				},
				{
					"code": "H84",
					"name": "Olive Green",
					"hex": "#687836",
					"finish": "solid"
				},
				{
					"code": "H95",
					"name": "Pastel Rose",
					"hex": "#DD9BA3",
					"finish": "solid"
				},
				{
					"code": "H96",
					"name": "Pastel Lilac",
					"hex": "#B491AD",
					"finish": "solid"
				},
				{
					"code": "H97",
					"name": "Pastel Ice Blue",
					"hex": "#8AAFC2",
					"finish": "solid"
				},
				{
					"code": "H98",
					"name": "Pastel Mint",
					"hex": "#94CCA4",
					"finish": "solid"
				},
				{
					"code": "H101",
					"name": "Eucalyptus",
					"hex": "#A9C39B",
					"finish": "solid"
				},
				{
					"code": "H102",
					"name": "Forest Green",
					"hex": "#356B2D",
					"finish": "solid"
				},
				{
					"code": "H103",
					"name": "Light Yellow",
					"hex": "#FFE660",
					"finish": "solid"
				},
				{
					"code": "H104",
					"name": "Lime",
					"hex": "#BCD122",
					"finish": "solid"
				},
				{
					"code": "H105",
					"name": "Light Apricot",
					"hex": "#FFAC78",
					"finish": "solid"
				},
				{
					"code": "H106",
					"name": "Light Lavender",
					"hex": "#CCC5ED",
					"finish": "solid"
				},
				{
					"code": "H107",
					"name": "Lavender",
					"hex": "#6A87C1",
					"finish": "solid"
				},
				{
					"code": "H108",
					"name": "Aubergine",
					"hex": "#2A2536",
					"finish": "solid"
				},
				{
					"code": "H109",
					"name": "Cloudy Grey",
					"hex": "#8A847F",
					"finish": "effect"
				},
				{
					"code": "H110",
					"name": "Matcha",
					"hex": "#838956",
					"finish": "solid"
				},
				{
					"code": "H111",
					"name": "Dark Blush",
					"hex": "#835854",
					"finish": "solid"
				},
				{
					"code": "H112",
					"name": "Blush",
					"hex": "#AD8A82",
					"finish": "solid"
				},
				{
					"code": "H113",
					"name": "Aqua",
					"hex": "#5F887B",
					"finish": "solid"
				},
				{
					"code": "H114",
					"name": "Cherry Red",
					"hex": "#9A2C31",
					"finish": "solid"
				},
				{
					"code": "H115",
					"name": "Bright Green",
					"hex": "#6E975F",
					"finish": "solid"
				},
				{
					"code": "H116",
					"name": "Midnight Blue",
					"hex": "#222838",
					"finish": "solid"
				},
				{
					"code": "H117",
					"name": "Taupe Grey",
					"hex": "#777169",
					"finish": "solid"
				},
				{
					"code": "H118",
					"name": "Maroon Red",
					"hex": "#612932",
					"finish": "solid"
				},
				{
					"code": "H119",
					"name": "Sky Blue",
					"hex": "#4167B4",
					"finish": "solid"
				}
			]
		},
		{
			"id": "perler",
			"name": "Perler 标准豆（5mm）",
			"short": "Perler",
			"group": "Perler",
			"brand": "Perler",
			"series": "Midi current catalog",
			"sizeMm": 5,
			"notes": "118 current single-color codes. RGB values are approximate screen references; legacy and effect products are excluded.",
			"colors": [
				{
					"code": "80-15179",
					"name": "Evergreen",
					"hex": "#305545",
					"finish": "solid"
				},
				{
					"code": "80-15181",
					"name": "Light Grey",
					"hex": "#B3BAB8",
					"finish": "solid"
				},
				{
					"code": "80-15182",
					"name": "Lavender",
					"hex": "#AF9FCE",
					"finish": "solid"
				},
				{
					"code": "80-15199",
					"name": "Shamrock",
					"hex": "#008F53",
					"finish": "solid"
				},
				{
					"code": "80-15200",
					"name": "Cobalt",
					"hex": "#0065B1",
					"finish": "solid"
				},
				{
					"code": "80-15201",
					"name": "Midnight",
					"hex": "#2F3C55",
					"finish": "solid"
				},
				{
					"code": "80-15202",
					"name": "Robin's Egg",
					"hex": "#A9CDD5",
					"finish": "solid"
				},
				{
					"code": "80-15203",
					"name": "Flamingo",
					"hex": "#F2AFB7",
					"finish": "solid"
				},
				{
					"code": "80-15204",
					"name": "Salmon",
					"hex": "#E1747A",
					"finish": "solid"
				},
				{
					"code": "80-15205",
					"name": "Fawn",
					"hex": "#C9A385",
					"finish": "solid"
				},
				{
					"code": "80-15206",
					"name": "Pewter",
					"hex": "#94A19D",
					"finish": "solid"
				},
				{
					"code": "80-15207",
					"name": "Charcoal",
					"hex": "#4F595A",
					"finish": "solid"
				},
				{
					"code": "80-15208",
					"name": "Toasted Marshmallow",
					"hex": "#DEDACE",
					"finish": "solid"
				},
				{
					"code": "80-15210",
					"name": "Orchid",
					"hex": "#B1628E",
					"finish": "solid"
				},
				{
					"code": "80-15211",
					"name": "Tomato",
					"hex": "#D14337",
					"finish": "solid"
				},
				{
					"code": "80-15213",
					"name": "Apricot",
					"hex": "#F5A168",
					"finish": "solid"
				},
				{
					"code": "80-15214",
					"name": "Sherbet",
					"hex": "#D8E47C",
					"finish": "solid"
				},
				{
					"code": "80-15215",
					"name": "Mist",
					"hex": "#93B0BD",
					"finish": "solid"
				},
				{
					"code": "80-15216",
					"name": "Sky",
					"hex": "#4AC0D8",
					"finish": "solid"
				},
				{
					"code": "80-15217",
					"name": "Lagoon",
					"hex": "#00A4AC",
					"finish": "solid"
				},
				{
					"code": "80-15218",
					"name": "Teal",
					"hex": "#047F8A",
					"finish": "solid"
				},
				{
					"code": "80-15219",
					"name": "Fern",
					"hex": "#7F971A",
					"finish": "solid"
				},
				{
					"code": "80-15220",
					"name": "Olive",
					"hex": "#696E31",
					"finish": "solid"
				},
				{
					"code": "80-15961",
					"name": "Cherry",
					"hex": "#9D2B3A",
					"finish": "solid"
				},
				{
					"code": "80-19001",
					"name": "White",
					"hex": "#EAEFEE",
					"finish": "solid"
				},
				{
					"code": "80-19002",
					"name": "Creme",
					"hex": "#E1E2BB",
					"finish": "solid"
				},
				{
					"code": "80-19003",
					"name": "Yellow",
					"hex": "#E7CE3E",
					"finish": "solid"
				},
				{
					"code": "80-19004",
					"name": "Orange",
					"hex": "#EB7B31",
					"finish": "solid"
				},
				{
					"code": "80-19005",
					"name": "Red",
					"hex": "#B0353C",
					"finish": "solid"
				},
				{
					"code": "80-19006",
					"name": "Bubblegum",
					"hex": "#D8729A",
					"finish": "solid"
				},
				{
					"code": "80-19007",
					"name": "Purple",
					"hex": "#684B86",
					"finish": "solid"
				},
				{
					"code": "80-19008",
					"name": "Dark Blue",
					"hex": "#0E5092",
					"finish": "solid"
				},
				{
					"code": "80-19009",
					"name": "Light Blue",
					"hex": "#278CC9",
					"finish": "solid"
				},
				{
					"code": "80-19010",
					"name": "Dark Green",
					"hex": "#007B4E",
					"finish": "solid"
				},
				{
					"code": "80-19011",
					"name": "Light Green",
					"hex": "#18C7B1",
					"finish": "solid"
				},
				{
					"code": "80-19012",
					"name": "Brown",
					"hex": "#674C44",
					"finish": "solid"
				},
				{
					"code": "80-19017",
					"name": "Grey",
					"hex": "#909497",
					"finish": "solid"
				},
				{
					"code": "80-19018",
					"name": "Black",
					"hex": "#323234",
					"finish": "solid"
				},
				{
					"code": "80-19020",
					"name": "Rust",
					"hex": "#995043",
					"finish": "solid"
				},
				{
					"code": "80-19021",
					"name": "Light Brown",
					"hex": "#936848",
					"finish": "solid"
				},
				{
					"code": "80-19033",
					"name": "Peach",
					"hex": "#E9BFB9",
					"finish": "solid"
				},
				{
					"code": "80-19035",
					"name": "Tan",
					"hex": "#C5AC90",
					"finish": "solid"
				},
				{
					"code": "80-19038",
					"name": "Magenta",
					"hex": "#E04284",
					"finish": "solid"
				},
				{
					"code": "80-19052",
					"name": "Pastel Blue",
					"hex": "#4A9CCF",
					"finish": "solid"
				},
				{
					"code": "80-19053",
					"name": "Pastel Green",
					"hex": "#6DCC94",
					"finish": "solid"
				},
				{
					"code": "80-19054",
					"name": "Pastel Lavender",
					"hex": "#937FBF",
					"finish": "solid"
				},
				{
					"code": "80-19056",
					"name": "Pastel Yellow",
					"hex": "#E9E290",
					"finish": "solid"
				},
				{
					"code": "80-19057",
					"name": "Cheddar",
					"hex": "#FBB146",
					"finish": "solid"
				},
				{
					"code": "80-19058",
					"name": "Toothpaste",
					"hex": "#96D1D4",
					"finish": "solid"
				},
				{
					"code": "80-19059",
					"name": "Hot Coral",
					"hex": "#DD595B",
					"finish": "solid"
				},
				{
					"code": "80-19060",
					"name": "Plum",
					"hex": "#A75D9D",
					"finish": "solid"
				},
				{
					"code": "80-19061",
					"name": "Kiwi Lime",
					"hex": "#69B845",
					"finish": "solid"
				},
				{
					"code": "80-19062",
					"name": "Turquoise",
					"hex": "#0098C5",
					"finish": "solid"
				},
				{
					"code": "80-19063",
					"name": "Blush",
					"hex": "#F99297",
					"finish": "solid"
				},
				{
					"code": "80-19079",
					"name": "Light Pink",
					"hex": "#E1BCCE",
					"finish": "solid"
				},
				{
					"code": "80-19080",
					"name": "Green",
					"hex": "#4DAB64",
					"finish": "solid"
				},
				{
					"code": "80-19083",
					"name": "Pink",
					"hex": "#D45496",
					"finish": "solid"
				},
				{
					"code": "80-19088",
					"name": "Raspberry",
					"hex": "#983864",
					"finish": "solid"
				},
				{
					"code": "80-19090",
					"name": "Butterscotch",
					"hex": "#DA9964",
					"finish": "solid"
				},
				{
					"code": "80-19091",
					"name": "Parrot Green",
					"hex": "#009188",
					"finish": "solid"
				},
				{
					"code": "80-19092",
					"name": "Dark Grey",
					"hex": "#585C61",
					"finish": "solid"
				},
				{
					"code": "80-19093",
					"name": "Blueberry Creme",
					"hex": "#85A8E3",
					"finish": "solid"
				},
				{
					"code": "80-19096",
					"name": "Cranapple",
					"hex": "#843947",
					"finish": "solid"
				},
				{
					"code": "80-19097",
					"name": "Prickly Pear",
					"hex": "#BBC938",
					"finish": "solid"
				},
				{
					"code": "80-19098",
					"name": "Sand",
					"hex": "#E5BE9E",
					"finish": "solid"
				},
				{
					"code": "80-15240",
					"name": "Mint",
					"hex": "#B3EED5",
					"finish": "solid"
				},
				{
					"code": "80-15241",
					"name": "Sour Apple",
					"hex": "#A3DE6F",
					"finish": "solid"
				},
				{
					"code": "80-15242",
					"name": "Cotton Candy",
					"hex": "#F479B0",
					"finish": "solid"
				},
				{
					"code": "80-15243",
					"name": "Grape",
					"hex": "#503B9C",
					"finish": "solid"
				},
				{
					"code": "80-15244",
					"name": "Rose",
					"hex": "#D25D72",
					"finish": "solid"
				},
				{
					"code": "80-15245",
					"name": "Iris",
					"hex": "#4E56A3",
					"finish": "solid"
				},
				{
					"code": "80-15246",
					"name": "Tangerine",
					"hex": "#FD5918",
					"finish": "solid"
				},
				{
					"code": "80-15247",
					"name": "Forest",
					"hex": "#005D57",
					"finish": "solid"
				},
				{
					"code": "80-15248",
					"name": "Eggplant",
					"hex": "#6F3255",
					"finish": "solid"
				},
				{
					"code": "80-15249",
					"name": "Honey",
					"hex": "#DA8C2C",
					"finish": "solid"
				},
				{
					"code": "80-15250",
					"name": "Gingerbread",
					"hex": "#7E5446",
					"finish": "solid"
				},
				{
					"code": "80-15251",
					"name": "Thistle",
					"hex": "#8C8CA7",
					"finish": "solid"
				},
				{
					"code": "80-15252",
					"name": "Slate Blue",
					"hex": "#5E6D7B",
					"finish": "solid"
				},
				{
					"code": "80-15253",
					"name": "Denim",
					"hex": "#4C6388",
					"finish": "solid"
				},
				{
					"code": "80-15254",
					"name": "Sage",
					"hex": "#9AA98E",
					"finish": "solid"
				},
				{
					"code": "80-15255",
					"name": "Orange Cream",
					"hex": "#EFB79B",
					"finish": "solid"
				},
				{
					"code": "80-15256",
					"name": "Fruit Punch",
					"hex": "#CA3B65",
					"finish": "solid"
				},
				{
					"code": "80-15257",
					"name": "Fuchsia",
					"hex": "#CB59B9",
					"finish": "solid"
				},
				{
					"code": "80-15258",
					"name": "Mulberry",
					"hex": "#714875",
					"finish": "solid"
				},
				{
					"code": "80-15260",
					"name": "Stone",
					"hex": "#988C8C",
					"finish": "solid"
				},
				{
					"code": "80-15261",
					"name": "Dark Spruce",
					"hex": "#14313B",
					"finish": "solid"
				},
				{
					"code": "80-15262",
					"name": "Cocoa",
					"hex": "#392928",
					"finish": "solid"
				},
				{
					"code": "80-15265",
					"name": "Twilight Plum",
					"hex": "#C685B1",
					"finish": "solid"
				},
				{
					"code": "80-15266",
					"name": "Caribbean Sea",
					"hex": "#6CC8AD",
					"finish": "solid"
				},
				{
					"code": "80-15267",
					"name": "Frosted Lilac",
					"hex": "#CDB7C3",
					"finish": "solid"
				},
				{
					"code": "80-15273",
					"name": "Brick",
					"hex": "#FC9574",
					"finish": "solid"
				},
				{
					"code": "80-15274",
					"name": "Rich Butter",
					"hex": "#F6CA69",
					"finish": "solid"
				},
				{
					"code": "80-15275",
					"name": "Peacock",
					"hex": "#0090AC",
					"finish": "solid"
				},
				{
					"code": "80-15276",
					"name": "Carnation Pink",
					"hex": "#F8C7C9",
					"finish": "solid"
				},
				{
					"code": "80-15272",
					"name": "Coral",
					"hex": "#FF9A8B",
					"finish": "solid"
				},
				{
					"code": "PER17646",
					"name": "Toffee",
					"hex": "#9F6435",
					"finish": "solid"
				},
				{
					"code": "PER17647",
					"name": "Amber",
					"hex": "#D06134",
					"finish": "solid"
				},
				{
					"code": "PER17648",
					"name": "Jade",
					"hex": "#0ACF8D",
					"finish": "solid"
				},
				{
					"code": "PER17649",
					"name": "Shark",
					"hex": "#7E9685",
					"finish": "solid"
				},
				{
					"code": "PER17650",
					"name": "Capri Blue",
					"hex": "#3AD3E3",
					"finish": "solid"
				},
				{
					"code": "PER17651",
					"name": "Seafoam",
					"hex": "#B1CDCA",
					"finish": "solid"
				},
				{
					"code": "PER17652",
					"name": "Violet Frost",
					"hex": "#CFD0DE",
					"finish": "solid"
				},
				{
					"code": "PER17653",
					"name": "Indigo",
					"hex": "#4B516F",
					"finish": "solid"
				},
				{
					"code": "PER17654",
					"name": "Oyster",
					"hex": "#E1D19D",
					"finish": "solid"
				},
				{
					"code": "PER17655",
					"name": "Khaki",
					"hex": "#B9A569",
					"finish": "solid"
				},
				{
					"code": "PER17656",
					"name": "Seaweed",
					"hex": "#A88345",
					"finish": "solid"
				},
				{
					"code": "PER17657",
					"name": "Steel",
					"hex": "#52575A",
					"finish": "solid"
				},
				{
					"code": "PER17658",
					"name": "Champagne",
					"hex": "#E5C192",
					"finish": "solid"
				},
				{
					"code": "PER17659",
					"name": "Wheat",
					"hex": "#EAC18C",
					"finish": "solid"
				},
				{
					"code": "PER17660",
					"name": "Colonial Blue",
					"hex": "#71B8CE",
					"finish": "solid"
				},
				{
					"code": "PER17661",
					"name": "Faded Rose",
					"hex": "#B86D8C",
					"finish": "solid"
				},
				{
					"code": "PER17662",
					"name": "Teaberry",
					"hex": "#D289AC",
					"finish": "solid"
				},
				{
					"code": "PER17663",
					"name": "Persimmon",
					"hex": "#E18B7A",
					"finish": "solid"
				},
				{
					"code": "PER17664",
					"name": "Violet",
					"hex": "#A455C6",
					"finish": "solid"
				},
				{
					"code": "PER17665",
					"name": "Deep Purple",
					"hex": "#5B3D69",
					"finish": "solid"
				},
				{
					"code": "PER17666",
					"name": "Beige",
					"hex": "#BE815C",
					"finish": "solid"
				},
				{
					"code": "PER17667",
					"name": "Iron",
					"hex": "#413B34",
					"finish": "solid"
				},
				{
					"code": "PER17668",
					"name": "Lipstick",
					"hex": "#F94041",
					"finish": "solid"
				}
			]
		},
		{
			"id": "nabbi",
			"name": "Nabbi 环保豆（5mm）",
			"short": "Nabbi",
			"group": "Nabbi",
			"brand": "Nabbi",
			"series": "BioBeads",
			"sizeMm": 5,
			"notes": "30 community RGB references.",
			"colors": [
				{
					"code": "N01",
					"name": "Black",
					"hex": "#3A3D41",
					"finish": "solid"
				},
				{
					"code": "N02",
					"name": "Dark Brown",
					"hex": "#50443B",
					"finish": "solid"
				},
				{
					"code": "N03",
					"name": "Brown Medium",
					"hex": "#5A3E36",
					"finish": "solid"
				},
				{
					"code": "N04",
					"name": "Maroon",
					"hex": "#813547",
					"finish": "solid"
				},
				{
					"code": "N05",
					"name": "Caramel",
					"hex": "#A76224",
					"finish": "solid"
				},
				{
					"code": "N06",
					"name": "Tan",
					"hex": "#AD967E",
					"finish": "solid"
				},
				{
					"code": "N07",
					"name": "Sand",
					"hex": "#EEB182",
					"finish": "solid"
				},
				{
					"code": "N08",
					"name": "Ash",
					"hex": "#8D8B7F",
					"finish": "solid"
				},
				{
					"code": "N09",
					"name": "Hunter Green",
					"hex": "#2F4A39",
					"finish": "solid"
				},
				{
					"code": "N10",
					"name": "Light Grey",
					"hex": "#D3CBCB",
					"finish": "solid"
				},
				{
					"code": "N11",
					"name": "Purple",
					"hex": "#644591",
					"finish": "solid"
				},
				{
					"code": "N12",
					"name": "Ivory",
					"hex": "#E2D0BF",
					"finish": "solid"
				},
				{
					"code": "N13",
					"name": "Orange",
					"hex": "#F3601B",
					"finish": "solid"
				},
				{
					"code": "N14",
					"name": "Yellow",
					"hex": "#F9CA00",
					"finish": "solid"
				},
				{
					"code": "N15",
					"name": "White",
					"hex": "#F4F4F3",
					"finish": "solid"
				},
				{
					"code": "N16",
					"name": "Green",
					"hex": "#297A3B",
					"finish": "solid"
				},
				{
					"code": "N17",
					"name": "Bright Blue",
					"hex": "#3B75CB",
					"finish": "solid"
				},
				{
					"code": "N18",
					"name": "Light Rose",
					"hex": "#E1B4AB",
					"finish": "solid"
				},
				{
					"code": "N19",
					"name": "Red",
					"hex": "#DF2638",
					"finish": "solid"
				},
				{
					"code": "N20",
					"name": "Light Brown",
					"hex": "#B58B69",
					"finish": "solid"
				},
				{
					"code": "N21",
					"name": "Light Yellow",
					"hex": "#F5EC8D",
					"finish": "solid"
				},
				{
					"code": "N22",
					"name": "Lime",
					"hex": "#48AF4F",
					"finish": "solid"
				},
				{
					"code": "N23",
					"name": "Medium Blue",
					"hex": "#71A3E6",
					"finish": "solid"
				},
				{
					"code": "N24",
					"name": "Lavender",
					"hex": "#B6A0DB",
					"finish": "solid"
				},
				{
					"code": "N25",
					"name": "Pink",
					"hex": "#EE6A97",
					"finish": "solid"
				},
				{
					"code": "N26",
					"name": "Peach",
					"hex": "#FCA879",
					"finish": "solid"
				},
				{
					"code": "N27",
					"name": "Chocolate",
					"hex": "#875F52",
					"finish": "solid"
				},
				{
					"code": "N28",
					"name": "Sky",
					"hex": "#A7C6F1",
					"finish": "solid"
				},
				{
					"code": "N29",
					"name": "Gold",
					"hex": "#EE9527",
					"finish": "solid"
				},
				{
					"code": "N30",
					"name": "Kiwi",
					"hex": "#C7BF5E",
					"finish": "solid"
				}
			]
		}
	]
};
// src/engine/palette.ts
var palette_exports = /* @__PURE__ */ __exportAll({
	DEFAULT_PALETTE_ID: () => DEFAULT_PALETTE_ID,
	createMatcher: () => createMatcher,
	getPalette: () => getPalette,
	listPalettes: () => listPalettes,
	makeColor: () => makeColor,
	paletteLabel: () => paletteLabel
});
function seriesOf(code) {
	return code.replace(/[0-9]+$/, "").replace(/-$/, "") || code;
}
function makeColor(index, raw, custom = false) {
	var _raw$finish;
	const hex = raw.hex ? normalizeHex(raw.hex) : null;
	if (!hex) return null;
	const rgb = hexToRgb$1(hex);
	return {
		index,
		code: raw.code,
		name: raw.name || raw.code,
		hex,
		rgb,
		lab: rgbToLab(rgb.r, rgb.g, rgb.b),
		finish: (_raw$finish = raw.finish) !== null && _raw$finish !== void 0 ? _raw$finish : "solid",
		series: seriesOf(raw.code),
		custom
	};
}
function buildPalette(rp) {
	const colors = [];
	for (const c of rp.colors) {
		const pc = makeColor(colors.length, c);
		if (pc) colors.push(pc);
	}
	const byCode = /* @__PURE__ */ new Map();
	for (const c of colors) byCode.set(c.code.toUpperCase(), c);
	return {
		id: rp.id,
		name: rp.name,
		short: rp.short,
		group: rp.group,
		brand: rp.brand,
		series: rp.series,
		sizeMm: rp.sizeMm,
		notes: rp.notes,
		colors,
		byCode
	};
}
var PALETTES = palettes_default.palettes.map(buildPalette);
var PALETTE_MAP = new Map(PALETTES.map((p) => [p.id, p]));
function listPalettes() {
	return PALETTES;
}
/** 下拉/文案里用的完整显示名：中文品牌说明 + 色数，如「Artkal M 迷你豆（2.6mm）· 220 色」 */
function paletteLabel(p) {
	return `${p.name} · ${p.colors.length} 色`;
}
function getPalette(id) {
	var _PALETTE_MAP$get;
	return (_PALETTE_MAP$get = PALETTE_MAP.get(id)) !== null && _PALETTE_MAP$get !== void 0 ? _PALETTE_MAP$get : PALETTES[0];
}
var DEFAULT_PALETTE_ID = "mard";
var TOP_K = 8;
function createMatcher(colors) {
	const n = colors.length;
	const L = new Float32Array(n);
	const A = new Float32Array(n);
	const B = new Float32Array(n);
	const R = new Float32Array(n);
	const G = new Float32Array(n);
	const Bl = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const c = colors[i];
		L[i] = c.lab.L;
		A[i] = c.lab.a;
		B[i] = c.lab.b;
		R[i] = c.rgb.r;
		G[i] = c.rgb.g;
		Bl[i] = c.rgb.b;
	}
	const topIdx = new Int32Array(TOP_K);
	const topDist = new Float32Array(TOP_K);
	function nearest(l, a, b) {
		if (n === 0) return -1;
		let count = 0;
		let worst = 1e400;
		let worstPos = 0;
		for (let i = 0; i < n; i++) {
			const dL = l - L[i];
			const da = a - A[i];
			const db = b - B[i];
			const d = dL * dL + da * da + db * db;
			if (count < TOP_K) {
				topIdx[count] = i;
				topDist[count] = d;
				count++;
				if (count === TOP_K) {
					worst = -1;
					for (let k = 0; k < TOP_K; k++) if (topDist[k] > worst) {
						worst = topDist[k];
						worstPos = k;
					}
				}
			} else if (d < worst) {
				topIdx[worstPos] = i;
				topDist[worstPos] = d;
				worst = -1;
				for (let k = 0; k < TOP_K; k++) if (topDist[k] > worst) {
					worst = topDist[k];
					worstPos = k;
				}
			}
		}
		let best = topIdx[0];
		let bestDe = 1e400;
		for (let k = 0; k < count; k++) {
			const i = topIdx[k];
			const de = deltaE2000v(l, a, b, L[i], A[i], B[i]);
			if (de < bestDe) {
				bestDe = de;
				best = i;
			}
		}
		return best;
	}
	function nearestRgb(r, g, b) {
		const lab = rgbToLab(r, g, b);
		return nearest(lab.L, lab.a, lab.b);
	}
	return {
		colors,
		n,
		L,
		A,
		B,
		R,
		G,
		Bl,
		nearest,
		nearestRgb
	};
}
// src/engine/convert.ts
var convert_exports = /* @__PURE__ */ __exportAll({
	DEFAULT_OPTIONS: () => DEFAULT_OPTIONS,
	adjustColor: () => adjustColor,
	buildSourceImage: () => buildSourceImage,
	computeCrop: () => computeCrop,
	convertImage: () => convertImage,
	detectBackground: () => detectBackground,
	mergeColors: () => mergeColors,
	removeTinyClusters: () => removeTinyClusters,
	smoothCells: () => smoothCells
});
var DEFAULT_OPTIONS = {
	cols: 50,
	rows: 50,
	fit: "cover",
	sampleMode: "clear",
	cartoonDominance: .55,
	saturation: 100,
	contrast: 100,
	brightness: 0,
	removeBackground: false,
	bgTolerance: 10,
	bgColors: [],
	mergeThreshold: 0,
	maxColors: 0,
	dither: "none",
	ditherStrength: .8,
	smooth: "off",
	minCluster: 0
};
function buildSourceImage(rgba, width, height) {
	const n = width * height;
	const raw = new Float32Array(n * 3);
	const data = new Float32Array(n * 3);
	const lut = /* @__PURE__ */ new Float32Array(256);
	for (let i = 0; i < 256; i++) lut[i] = srgbToLinear(i);
	let alpha = null;
	let transparentPixels = 0;
	const BG_R = 252;
	const BG_G = 250;
	const BG_B = 245;
	for (let i = 0; i < n; i++) {
		const a8 = rgba[i * 4 + 3];
		const lr = lut[rgba[i * 4]];
		const lg = lut[rgba[i * 4 + 1]];
		const lb = lut[rgba[i * 4 + 2]];
		raw[i * 3] = lr;
		raw[i * 3 + 1] = lg;
		raw[i * 3 + 2] = lb;
		if (a8 === 255) {
			data[i * 3] = lr;
			data[i * 3 + 1] = lg;
			data[i * 3 + 2] = lb;
		} else {
			if (!alpha) alpha = new Uint8Array(n).fill(255);
			alpha[i] = a8;
			transparentPixels++;
			const a = a8 / 255;
			const ir = rgba[i * 4] * a + BG_R * (1 - a);
			const ig = rgba[i * 4 + 1] * a + BG_G * (1 - a);
			const ib = rgba[i * 4 + 2] * a + BG_B * (1 - a);
			data[i * 3] = srgbToLinear(ir);
			data[i * 3 + 1] = srgbToLinear(ig);
			data[i * 3 + 2] = srgbToLinear(ib);
		}
	}
	const alphaArr = alpha;
	return {
		width,
		height,
		data,
		raw,
		alpha: alphaArr,
		transparentPixels,
		alphaAt(x, y) {
			if (!alphaArr) return 1;
			if (x < 0 || y < 0 || x >= width || y >= height) return 1;
			return alphaArr[y * width + x] / 255;
		},
		alphaCoverage(xs, ys, cols, rows) {
			const out = new Float32Array(cols * rows);
			for (let j = 0; j < rows; j++) {
				const y0 = clamp$1(ys[j], 0, height);
				const y1 = clamp$1(ys[j + 1], 0, height);
				if (y1 - y0 <= 1e-9) continue;
				for (let i = 0; i < cols; i++) {
					const x0 = clamp$1(xs[i], 0, width);
					const x1 = clamp$1(xs[i + 1], 0, width);
					if (x1 - x0 <= 1e-9) continue;
					let s = 0;
					let tot = 0;
					for (let yy = Math.floor(y0); yy < y1; yy++) {
						const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
						if (wy <= 0) continue;
						for (let xx = Math.floor(x0); xx < x1; xx++) {
							const wx = Math.min(x1, xx + 1) - Math.max(x0, xx);
							if (wx <= 0) continue;
							const w = wx * wy;
							s += (alphaArr ? alphaArr[yy * width + xx] / 255 : 1) * w;
							tot += w;
						}
					}
					out[j * cols + i] = tot > 0 ? s / tot : 0;
				}
			}
			return out;
		}
	};
}
/** 取景矩形（源图像素坐标）：把源图按 fit 方式映射到 cols×rows 网格 */
function computeCrop(sw, sh, cols, rows, fit) {
	const cellAspect = cols / rows;
	const imgAspect = sw / sh;
	if (fit === "stretch") return {
		x0: 0,
		y0: 0,
		x1: sw,
		y1: sh
	};
	if (fit === "cover") {
		if (imgAspect > cellAspect) {
			const w = sh * cellAspect;
			const x0 = (sw - w) / 2;
			return {
				x0,
				y0: 0,
				x1: x0 + w,
				y1: sh
			};
		}
		const h = sw / cellAspect;
		const y0 = (sh - h) / 2;
		return {
			x0: 0,
			y0,
			x1: sw,
			y1: y0 + h
		};
	}
	if (imgAspect > cellAspect) {
		const h = sw / cellAspect;
		const y0 = (sh - h) / 2;
		return {
			x0: 0,
			y0,
			x1: sw,
			y1: y0 + h
		};
	}
	const w = sh * cellAspect;
	const x0 = (sw - w) / 2;
	return {
		x0,
		y0: 0,
		x1: x0 + w,
		y1: sh
	};
}
/** 每格的源图矩形边界（浮点） */
function cellEdges(sw, sh, cols, rows, fit) {
	const xs = new Float64Array(cols + 1);
	const ys = new Float64Array(rows + 1);
	const crop = computeCrop(sw, sh, cols, rows, fit);
	for (let i = 0; i <= cols; i++) xs[i] = crop.x0 + (crop.x1 - crop.x0) * i / cols;
	for (let j = 0; j <= rows; j++) ys[j] = crop.y0 + (crop.y1 - crop.y0) * j / rows;
	return {
		xs,
		ys
	};
}
/** contain 模式下落在图外的格子（留白） */
function outsideMask(xs, ys, cols, rows, W, H) {
	const mask = new Uint8Array(cols * rows);
	let any = false;
	for (let y = 0; y < rows; y++) {
		const cy = (ys[y] + ys[y + 1]) / 2;
		for (let x = 0; x < cols; x++) {
			const cx = (xs[x] + xs[x + 1]) / 2;
			if (cx < 0 || cy < 0 || cx > W || cy > H) {
				mask[y * cols + x] = 1;
				any = true;
			}
		}
	}
	return any ? mask : null;
}
/** 按每格精确边界做面积平均（线性光）：缩小照片时最忠实、无混叠 */
function resampleArea(img, xs, ys) {
	const cols = xs.length - 1;
	const rows = ys.length - 1;
	const out = new Float32Array(cols * rows * 3);
	const W = img.width;
	const H = img.height;
	const d = img.data;
	for (let j = 0; j < rows; j++) {
		const y0 = clamp$1(ys[j], 0, H);
		const y1 = clamp$1(ys[j + 1], 0, H);
		if (y1 - y0 <= 1e-9) continue;
		for (let i = 0; i < cols; i++) {
			const x0 = clamp$1(xs[i], 0, W);
			const x1 = clamp$1(xs[i + 1], 0, W);
			if (x1 - x0 <= 1e-9) continue;
			const o = (j * cols + i) * 3;
			let sr = 0;
			let sg = 0;
			let sb = 0;
			let total = 0;
			for (let iy = Math.floor(y0); iy < y1; iy++) {
				const wy = Math.min(y1, iy + 1) - Math.max(y0, iy);
				if (wy <= 0) continue;
				const row = iy * W;
				for (let ix = Math.floor(x0); ix < x1; ix++) {
					const wx = Math.min(x1, ix + 1) - Math.max(x0, ix);
					if (wx <= 0) continue;
					const w = wx * wy;
					const p = (row + ix) * 3;
					sr += d[p] * w;
					sg += d[p + 1] * w;
					sb += d[p + 2] * w;
					total += w;
				}
			}
			if (total > 0) {
				out[o] = sr / total;
				out[o + 1] = sg / total;
				out[o + 2] = sb / total;
			}
		}
	}
	return out;
}
function dominantCell(img, rx0, ry0, rx1, ry1, maxSamples, binBits, dominance) {
	const W = img.width;
	const H = img.height;
	const d = img.data;
	const bw = rx1 - rx0;
	const bh = ry1 - ry0;
	const area = Math.max(1, bw * bh);
	const step = Math.max(1, Math.sqrt(area / maxSamples));
	const shift = 8 - binBits;
	const buckets = /* @__PURE__ */ new Map();
	let total = 0;
	const keyOf = (r, g, b) => {
		const R = Math.round(r * 255);
		const G = Math.round(g * 255);
		const B = Math.round(b * 255);
		return R >> shift << 2 * binBits | G >> shift << binBits | B >> shift;
	};
	const add = (key, r, g, b) => {
		let bk = buckets.get(key);
		if (!bk) {
			bk = {
				count: 0,
				sr: 0,
				sg: 0,
				sb: 0
			};
			buckets.set(key, bk);
		}
		bk.count += 1;
		bk.sr += r;
		bk.sg += g;
		bk.sb += b;
		total += 1;
	};
	if (step <= 1.01) {
		const ix0 = clamp$1(Math.floor(rx0), 0, W - 1);
		const ix1 = clamp$1(Math.ceil(rx1) - 1, 0, W - 1);
		const iy0 = clamp$1(Math.floor(ry0), 0, H - 1);
		const iy1 = clamp$1(Math.ceil(ry1) - 1, 0, H - 1);
		for (let y = iy0; y <= iy1; y++) for (let x = ix0; x <= ix1; x++) {
			const wx = Math.min(x + 1, rx1) - Math.max(x, rx0);
			const wy = Math.min(y + 1, ry1) - Math.max(y, ry0);
			if (wx <= 0 || wy <= 0) continue;
			const p = (y * W + x) * 3;
			add(keyOf(d[p], d[p + 1], d[p + 2]), d[p], d[p + 1], d[p + 2]);
		}
	} else {
		const nx = Math.max(1, Math.floor(bw / step));
		const ny = Math.max(1, Math.floor(bh / step));
		for (let j = 0; j < ny; j++) {
			const y = clamp$1(Math.floor(ry0 + (j + .5) * (bh / ny)), 0, H - 1);
			for (let i = 0; i < nx; i++) {
				const x = clamp$1(Math.floor(rx0 + (i + .5) * (bw / nx)), 0, W - 1);
				const p = (y * W + x) * 3;
				add(keyOf(d[p], d[p + 1], d[p + 2]), d[p], d[p + 1], d[p + 2]);
			}
		}
	}
	if (total === 0 || buckets.size === 0) return {
		r: 1,
		g: 1,
		b: 1
	};
	let top = null;
	for (const bk of buckets.values()) if (!top || bk.count > top.count) top = bk;
	const best = top;
	if (best.count / total >= dominance || buckets.size === 1) return {
		r: best.sr / best.count,
		g: best.sg / best.count,
		b: best.sb / best.count
	};
	const tr = best.sr / best.count;
	const tg = best.sg / best.count;
	const tb = best.sb / best.count;
	const tLab = rgbToLab(linearToSrgb(tr), linearToSrgb(tg), linearToSrgb(tb));
	const tol = 14;
	let sr = 0;
	let sg = 0;
	let sb = 0;
	let cnt = 0;
	for (const bk of buckets.values()) {
		const br = bk.sr / bk.count;
		const bg = bk.sg / bk.count;
		const bb = bk.sb / bk.count;
		const lab = rgbToLab(linearToSrgb(br), linearToSrgb(bg), linearToSrgb(bb));
		if (deltaE2000v(tLab.L, tLab.a, tLab.b, lab.L, lab.a, lab.b) <= tol) {
			sr += bk.sr;
			sg += bk.sg;
			sb += bk.sb;
			cnt += bk.count;
		}
	}
	return cnt > 0 ? {
		r: sr / cnt,
		g: sg / cnt,
		b: sb / cnt
	} : {
		r: tr,
		g: tg,
		b: tb
	};
}
function adjustColor(r, g, b, saturation, contrast, brightness) {
	let rr = r;
	let gg = g;
	let bb = b;
	if (saturation !== 100) {
		const hsl = rgbToHsl(rr, gg, bb);
		const s = Math.min(1, hsl.s * saturation / 100);
		const l = hsl.l;
		const c = (1 - Math.abs(2 * l - 1)) * s;
		const hp = hsl.h / 60;
		const x = c * (1 - Math.abs(hp % 2 - 1));
		let r1 = 0;
		let g1 = 0;
		let b1 = 0;
		if (hp < 1) [r1, g1, b1] = [
			c,
			x,
			0
		];
		else if (hp < 2) [r1, g1, b1] = [
			x,
			c,
			0
		];
		else if (hp < 3) [r1, g1, b1] = [
			0,
			c,
			x
		];
		else if (hp < 4) [r1, g1, b1] = [
			0,
			x,
			c
		];
		else if (hp < 5) [r1, g1, b1] = [
			x,
			0,
			c
		];
		else [r1, g1, b1] = [
			c,
			0,
			x
		];
		const m = l - c / 2;
		rr = (r1 + m) * 255;
		gg = (g1 + m) * 255;
		bb = (b1 + m) * 255;
	}
	if (contrast !== 100) {
		const k = contrast / 100;
		rr = (rr - 128) * k + 128;
		gg = (gg - 128) * k + 128;
		bb = (bb - 128) * k + 128;
	}
	if (brightness !== 0) {
		const off = brightness / 100 * 255 * .6;
		rr += off;
		gg += off;
		bb += off;
	}
	return {
		r: clamp$1(rr, 0, 255),
		g: clamp$1(gg, 0, 255),
		b: clamp$1(bb, 0, 255)
	};
}
function detectBackground(cellRgb, cols, rows, tolerance, extraColors) {
	const n = cols * rows;
	const mask = new Uint8Array(n);
	const labs = new Array(n);
	for (let i = 0; i < n; i++) {
		const c = cellRgb[i];
		labs[i] = c ? rgbToLab(c.r, c.g, c.b) : null;
	}
	const edgeIdx = [];
	for (let x = 0; x < cols; x++) {
		edgeIdx.push(x);
		if (rows > 1) edgeIdx.push((rows - 1) * cols + x);
	}
	for (let y = 1; y < rows - 1; y++) {
		edgeIdx.push(y * cols);
		if (cols > 1) edgeIdx.push(y * cols + cols - 1);
	}
	const bins = /* @__PURE__ */ new Map();
	for (const idx of edgeIdx) {
		const c = cellRgb[idx];
		const lab = labs[idx];
		if (!c || !lab) continue;
		const key = c.r >> 4 << 8 | c.g >> 4 << 4 | c.b >> 4;
		let e = bins.get(key);
		if (!e) {
			e = {
				count: 0,
				L: 0,
				a: 0,
				b: 0,
				r: 0,
				g: 0,
				bl: 0
			};
			bins.set(key, e);
		}
		e.count++;
		e.L += lab.L;
		e.a += lab.a;
		e.b += lab.b;
		e.r += c.r;
		e.g += c.g;
		e.bl += c.b;
	}
	let top = null;
	for (const e of bins.values()) if (!top || e.count > top.count) top = e;
	if (!top) return {
		mask,
		bgHex: null
	};
	const bg = {
		L: top.L / top.count,
		a: top.a / top.count,
		b: top.b / top.count,
		hex: rgbToHex$1(top.r / top.count, top.g / top.count, top.bl / top.count)
	};
	const EXTRA_TOL = 4;
	const extras = extraColors.filter((h) => /^#[0-9a-fA-F]{6}$/.test(h)).map((h) => rgbToLab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)));
	const tol = Math.max(.5, tolerance);
	const isBgLike = (i) => {
		const lab = labs[i];
		if (!lab) return true;
		if (deltaE2000v(bg.L, bg.a, bg.b, lab.L, lab.a, lab.b) <= tol) return true;
		for (const ex of extras) if (deltaE2000v(ex.L, ex.a, ex.b, lab.L, lab.a, lab.b) <= EXTRA_TOL) return true;
		return false;
	};
	const queue = [];
	const seed = (i) => {
		if (!mask[i] && isBgLike(i)) {
			mask[i] = 1;
			queue.push(i);
		}
	};
	for (let x = 0; x < cols; x++) {
		seed(x);
		if (rows > 1) seed((rows - 1) * cols + x);
	}
	for (let y = 1; y < rows - 1; y++) {
		seed(y * cols);
		if (cols > 1) seed(y * cols + cols - 1);
	}
	for (let i = 0; i < n; i++) {
		const lab = labs[i];
		if (!lab || mask[i]) continue;
		for (const ex of extras) if (deltaE2000v(ex.L, ex.a, ex.b, lab.L, lab.a, lab.b) <= EXTRA_TOL) {
			mask[i] = 1;
			queue.push(i);
			break;
		}
	}
	let head = 0;
	while (head < queue.length) {
		const i = queue[head++];
		const x = i % cols;
		const y = i / cols | 0;
		if (x > 0) seed(i - 1);
		if (x < cols - 1) seed(i + 1);
		if (y > 0) seed(i - cols);
		if (y < rows - 1) seed(i + cols);
	}
	return {
		mask,
		bgHex: bg.hex
	};
}
function mergeColors(colors, usedIdx, threshold, maxColors) {
	const map = /* @__PURE__ */ new Map();
	const alive = new Set(usedIdx);
	for (const i of usedIdx) map.set(i, i);
	if (alive.size <= 1) return { map };
	const dE = (i, j) => {
		const A = colors[i].lab;
		const B = colors[j].lab;
		return deltaE2000v(A.L, A.a, A.b, B.L, B.a, B.b);
	};
	while (alive.size > 1) {
		const list = [...alive];
		let bestD = 1e400;
		let bestA = -1;
		let bestB = -1;
		for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
			const d = dE(list[x], list[y]);
			if (d < bestD) {
				bestD = d;
				bestA = list[x];
				bestB = list[y];
			}
		}
		if (bestA < 0) break;
		if (!(maxColors > 0 && alive.size > maxColors) && bestD > threshold) break;
		const keep = Math.min(bestA, bestB);
		const drop = Math.max(bestA, bestB);
		alive.delete(drop);
		for (const [k, v] of map) if (v === drop) map.set(k, keep);
	}
	return { map };
}
function removeTinyClusters(cells, cols, rows, minCluster) {
	if (minCluster <= 1) return cells;
	const out = cells.slice();
	const n = cols * rows;
	const seen = new Uint8Array(n);
	const stack = [];
	const comp = [];
	for (let pass = 0; pass < 2; pass++) {
		seen.fill(0);
		for (let s = 0; s < n; s++) {
			if (seen[s]) continue;
			const color = out[s];
			if (color < 0) {
				seen[s] = 1;
				continue;
			}
			comp.length = 0;
			stack.length = 0;
			stack.push(s);
			seen[s] = 1;
			while (stack.length) {
				const i = stack.pop();
				comp.push(i);
				const x = i % cols;
				const y = i / cols | 0;
				if (x > 0 && !seen[i - 1] && out[i - 1] === color) {
					seen[i - 1] = 1;
					stack.push(i - 1);
				}
				if (x < cols - 1 && !seen[i + 1] && out[i + 1] === color) {
					seen[i + 1] = 1;
					stack.push(i + 1);
				}
				if (y > 0 && !seen[i - cols] && out[i - cols] === color) {
					seen[i - cols] = 1;
					stack.push(i - cols);
				}
				if (y < rows - 1 && !seen[i + cols] && out[i + cols] === color) {
					seen[i + cols] = 1;
					stack.push(i + cols);
				}
			}
			if (comp.length >= minCluster) continue;
			const votes = /* @__PURE__ */ new Map();
			for (const i of comp) {
				const x = i % cols;
				const y = i / cols | 0;
				const nb = [
					x > 0 ? i - 1 : -1,
					x < cols - 1 ? i + 1 : -1,
					y > 0 ? i - cols : -1,
					y < rows - 1 ? i + cols : -1
				];
				for (const j of nb) {
					var _votes$get;
					if (j < 0) continue;
					const c = out[j];
					if (c < 0 || c === color) continue;
					votes.set(c, ((_votes$get = votes.get(c)) !== null && _votes$get !== void 0 ? _votes$get : 0) + 1);
				}
			}
			let bestC = -1;
			let bestV = 0;
			for (const [c, v] of votes) if (v > bestV) {
				bestV = v;
				bestC = c;
			}
			if (bestC >= 0) for (const i of comp) out[i] = bestC;
		}
	}
	return out;
}
function smoothCells(cells, cols, rows, mode) {
	if (mode === "off") return cells;
	let cur = cells.slice();
	const passes = mode === "light" ? 1 : 2;
	const radius = mode === "light" ? 1 : 2;
	for (let p = 0; p < passes; p++) {
		const next = cur.slice();
		for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
			var _counts$get2;
			const i = y * cols + x;
			const c = cur[i];
			if (c < 0) continue;
			const counts = /* @__PURE__ */ new Map();
			let total = 0;
			for (let dy = -radius; dy <= radius; dy++) {
				const yy = y + dy;
				if (yy < 0 || yy >= rows) continue;
				for (let dx = -radius; dx <= radius; dx++) {
					var _counts$get;
					const xx = x + dx;
					if (xx < 0 || xx >= cols) continue;
					if (dx === 0 && dy === 0) continue;
					const cc = cur[yy * cols + xx];
					if (cc < 0) continue;
					counts.set(cc, ((_counts$get = counts.get(cc)) !== null && _counts$get !== void 0 ? _counts$get : 0) + 1);
					total++;
				}
			}
			if (total === 0) continue;
			const own = (_counts$get2 = counts.get(c)) !== null && _counts$get2 !== void 0 ? _counts$get2 : 0;
			let domC = -1;
			let domV = 0;
			for (const [cc, v] of counts) if (cc !== c && v > domV) {
				domV = v;
				domC = cc;
			}
			if (domC < 0) continue;
			if (own === 0) {
				next[i] = domC;
				continue;
			}
			const need = radius === 1 ? .62 : .5;
			if (domV / total >= need && domV > own * 2) next[i] = domC;
		}
		cur = next;
	}
	return cur;
}
function ditherCells(workRgb, cols, rows, opts, matcher, out) {
	const n = cols * rows;
	const buf = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) {
		const c = workRgb[i];
		if (c) {
			buf[i * 3] = c.r;
			buf[i * 3 + 1] = c.g;
			buf[i * 3 + 2] = c.b;
		}
	}
	const strength = clamp$1(opts.ditherStrength, 0, 1);
	const kernel = opts.dither === "atkinson" ? [
		[
			1,
			0,
			1 / 8
		],
		[
			2,
			0,
			1 / 8
		],
		[
			-1,
			1,
			1 / 8
		],
		[
			0,
			1,
			1 / 8
		],
		[
			1,
			1,
			1 / 8
		],
		[
			0,
			2,
			1 / 8
		]
	] : [
		[
			1,
			0,
			7 / 16
		],
		[
			-1,
			1,
			3 / 16
		],
		[
			0,
			1,
			5 / 16
		],
		[
			1,
			1,
			1 / 16
		]
	];
	const sL = new Float32Array(n);
	const sA = new Float32Array(n);
	const sB = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		if (!workRgb[i]) continue;
		const o = i * 3;
		const lab = rgbToLab(clamp$1(buf[o], 0, 255), clamp$1(buf[o + 1], 0, 255), clamp$1(buf[o + 2], 0, 255));
		sL[i] = lab.L;
		sA[i] = lab.a;
		sB[i] = lab.b;
	}
	for (let y = 0; y < rows; y++) {
		const ltr = y % 2 === 0;
		const ys = ltr ? 0 : cols - 1;
		const ye = ltr ? cols - 1 : 0;
		const ystep = ltr ? 1 : -1;
		for (let x = ys; x !== ye + ystep; x += ystep) {
			const i = y * cols + x;
			if (!workRgb[i]) {
				out[i] = -1;
				continue;
			}
			const L = sL[i];
			const A = sA[i];
			const B = sB[i];
			const idx = matcher.nearest(L, A, B);
			out[i] = idx;
			const pick = matcher.colors[idx];
			if (!pick) continue;
			const eL = (L - pick.lab.L) * strength;
			const eA = (A - pick.lab.a) * strength;
			const eB = (B - pick.lab.b) * strength;
			for (const [dx, dy, w] of kernel) {
				const nx = x + dx * ystep;
				const ny = y + dy;
				if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
				const j = ny * cols + nx;
				if (!workRgb[j]) continue;
				sL[j] += eL * w;
				sA[j] += eA * w;
				sB[j] += eB * w;
			}
		}
	}
}
function convertImage(img, paletteColors, opts) {
	const cols = Math.max(1, Math.round(opts.cols));
	const rows = Math.max(1, Math.round(opts.rows));
	const n = cols * rows;
	const matcher = createMatcher(paletteColors);
	const { xs, ys } = cellEdges(img.width, img.height, cols, rows, opts.fit);
	const outside = opts.fit === "contain" ? outsideMask(xs, ys, cols, rows, img.width, img.height) : null;
	const cornerTransparent = img.transparentPixels > 0 && opts.bgColors.length === 0 && (img.alphaAt(Math.floor((xs[0] + xs[cols]) / 2), Math.floor((ys[0] + ys[rows]) / 2)) < .5 || img.alphaAt(Math.floor(xs[0] + 1), Math.floor(ys[0] + 1)) < .5);
	let cellLin;
	let cellEmpty = outside ? outside.slice() : null;
	if (opts.sampleMode === "cartoon") {
		cellLin = new Float32Array(n * 3);
		const spanArea = (xs[cols] - xs[0]) * (ys[rows] - ys[0]) / n;
		const maxSamples = Math.round(clamp$1(64 * Math.max(1, 1 / Math.max(spanArea, 1e-6)), 64, 1024));
		for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
			const i = y * cols + x;
			if (cellEmpty && cellEmpty[i]) continue;
			const cx0 = Math.max(xs[x], 0);
			const cy0 = Math.max(ys[y], 0);
			const cx1 = Math.min(xs[x + 1], img.width);
			const cy1 = Math.min(ys[y + 1], img.height);
			if (cx1 - cx0 <= 1e-9 || cy1 - cy0 <= 1e-9) continue;
			const rgb = dominantCell(img, cx0, cy0, cx1, cy1, maxSamples, 4, opts.cartoonDominance);
			const o = i * 3;
			cellLin[o] = rgb.r;
			cellLin[o + 1] = rgb.g;
			cellLin[o + 2] = rgb.b;
		}
	} else if (cornerTransparent && img.alphaCoverage) {
		cellLin = new Float32Array(n * 3);
		if (!cellEmpty) cellEmpty = new Uint8Array(n);
		const cov = img.alphaCoverage(xs, ys, cols, rows);
		const W = img.width;
		const H = img.height;
		for (let y = 0; y < rows; y++) {
			const y0 = clamp$1(ys[y], 0, H);
			const y1 = clamp$1(ys[y + 1], 0, H);
			if (y1 - y0 <= 1e-9) continue;
			for (let x = 0; x < cols; x++) {
				const x0 = clamp$1(xs[x], 0, W);
				const x1 = clamp$1(xs[x + 1], 0, W);
				if (x1 - x0 <= 1e-9) continue;
				const i = y * cols + x;
				if (cov[i] <= 1e-9) {
					cellEmpty[i] = 1;
					continue;
				}
				let sr = 0, sg = 0, sb = 0, sw = 0;
				for (let iy = Math.floor(y0); iy < y1; iy++) {
					const wy = Math.min(y1, iy + 1) - Math.max(y0, iy);
					if (wy <= 0) continue;
					for (let ix = Math.floor(x0); ix < x1; ix++) {
						const wx = Math.min(x1, ix + 1) - Math.max(x0, ix);
						if (wx <= 0) continue;
						const a = img.alphaAt(ix, iy);
						if (a <= .02) continue;
						const w = wx * wy * a;
						const p = (iy * W + ix) * 3;
						sr += img.raw[p] * w;
						sg += img.raw[p + 1] * w;
						sb += img.raw[p + 2] * w;
						sw += w;
					}
				}
				if (sw > 0) {
					cellLin[i * 3] = sr / sw;
					cellLin[i * 3 + 1] = sg / sw;
					cellLin[i * 3 + 2] = sb / sw;
				} else cellEmpty[i] = 1;
			}
		}
	} else cellLin = resampleArea(img, xs, ys);
	const work = new Array(n);
	const adjust = opts.saturation !== 100 || opts.contrast !== 100 || opts.brightness !== 0;
	for (let i = 0; i < n; i++) {
		if (cellEmpty && cellEmpty[i]) {
			work[i] = null;
			continue;
		}
		const o = i * 3;
		const r = linearToSrgb(cellLin[o]);
		const g = linearToSrgb(cellLin[o + 1]);
		const b = linearToSrgb(cellLin[o + 2]);
		work[i] = adjust ? adjustColor(r, g, b, opts.saturation, opts.contrast, opts.brightness) : {
			r,
			g,
			b
		};
	}
	if (opts.removeBackground && !cornerTransparent) {
		const { mask } = detectBackground(work, cols, rows, opts.bgTolerance, opts.bgColors);
		for (let i = 0; i < n; i++) if (mask[i]) work[i] = null;
	}
	const mappedAll = new Int32Array(n);
	const usedAll = /* @__PURE__ */ new Set();
	for (let i = 0; i < n; i++) {
		const c = work[i];
		if (!c) {
			mappedAll[i] = -1;
			continue;
		}
		const idx = matcher.nearestRgb(c.r, c.g, c.b);
		mappedAll[i] = idx;
		usedAll.add(idx);
	}
	const map = /* @__PURE__ */ new Map();
	for (const i of usedAll) map.set(i, i);
	if (opts.mergeThreshold > 0 || opts.maxColors > 0) {
		const { map: mergedMap } = mergeColors(paletteColors, [...usedAll], opts.mergeThreshold, opts.maxColors);
		for (const [k, v] of mergedMap) map.set(k, v);
	}
	let cells;
	if (opts.dither !== "none" && opts.ditherStrength > 0) {
		const allowed = [];
		const repToAllowed = /* @__PURE__ */ new Map();
		for (const [orig, rep] of map) if (orig === rep) {
			repToAllowed.set(rep, allowed.length);
			allowed.push(paletteColors[rep]);
		}
		const dmatcher = createMatcher(allowed);
		const dOut = new Int32Array(n);
		ditherCells(work, cols, rows, opts, dmatcher, dOut);
		cells = new Int32Array(n);
		for (let i = 0; i < n; i++) {
			const k = dOut[i];
			cells[i] = k < 0 ? -1 : allowed[k].index;
		}
	} else {
		cells = new Int32Array(n);
		for (let i = 0; i < n; i++) {
			var _map$get;
			const c = mappedAll[i];
			cells[i] = c < 0 ? -1 : (_map$get = map.get(c)) !== null && _map$get !== void 0 ? _map$get : c;
		}
	}
	if (opts.minCluster > 1) cells = removeTinyClusters(cells, cols, rows, opts.minCluster);
	if (opts.smooth !== "off") cells = smoothCells(cells, cols, rows, opts.smooth);
	const usedSet = /* @__PURE__ */ new Set();
	let total = 0;
	for (let i = 0; i < n; i++) {
		const c = cells[i];
		if (c < 0) {
			cells[i] = -1;
			continue;
		}
		usedSet.add(c);
		total++;
	}
	return {
		cols,
		rows,
		cells,
		used: [...usedSet].sort((a, b) => a - b),
		total
	};
}
// src/engine/pattern.ts
var pattern_exports = /* @__PURE__ */ __exportAll({
	EMPTY: () => -1,
	MAX_DIM: () => 150,
	MIN_DIM: () => 4,
	PATTERN_FORMAT: () => PATTERN_FORMAT,
	computeStats: () => computeStats,
	createDoc: () => createDoc,
	cropCells: () => cropCells,
	deserializeDoc: () => deserializeDoc,
	mirrorCells: () => mirrorCells,
	paletteOfDoc: () => paletteOfDoc,
	reindexCustomColors: () => reindexCustomColors,
	replaceColor: () => replaceColor,
	resizeCells: () => resizeCells,
	rotateCells90: () => rotateCells90,
	serializeDoc: () => serializeDoc,
	trimToContent: () => trimToContent
});
/** 文档对应的完整色板（内置色 + 自定义色，下标连续） */
function paletteOfDoc(doc) {
	if (doc.customColors.length === 0) return getPalette(doc.paletteId);
	const base = getPalette(doc.paletteId);
	const colors = base.colors.slice();
	for (const c of doc.customColors) colors.push({
		index: c.index,
		code: c.code,
		name: c.name,
		hex: c.hex,
		rgb: {
			r: parseInt(c.hex.slice(1, 3), 16),
			g: parseInt(c.hex.slice(3, 5), 16),
			b: parseInt(c.hex.slice(5, 7), 16)
		},
		lab: hexToLab(c.hex),
		finish: "solid",
		series: "自定义",
		custom: true
	});
	return {
		...base,
		colors
	};
}
function createDoc(cols, rows, paletteId, name = "未命名作品", cells) {
	const c = Math.max(4, Math.min(150, Math.round(cols)));
	const r = Math.max(4, Math.min(150, Math.round(rows)));
	return {
		name,
		paletteId,
		cols: c,
		rows: r,
		cells: cells && cells.length === c * r ? cells : new Int32Array(c * r).fill(-1),
		customColors: []
	};
}
function computeStats(doc, palette) {
	const counts = /* @__PURE__ */ new Map();
	for (let i = 0; i < doc.cells.length; i++) {
		var _counts$get;
		const c = doc.cells[i];
		if (c >= 0) counts.set(c, ((_counts$get = counts.get(c)) !== null && _counts$get !== void 0 ? _counts$get : 0) + 1);
	}
	const usage = [];
	let total = 0;
	for (const [idx, count] of counts) {
		const color = palette.colors[idx];
		if (!color) continue;
		usage.push({
			color,
			count
		});
		total += count;
	}
	usage.sort((a, b) => b.count - a.count || a.color.index - b.color.index);
	return {
		usage,
		totalBeads: total,
		kinds: usage.length,
		empty: doc.cells.length - total
	};
}
/** 裁剪到内容的包围盒（带 1 格留白可选） */
function trimToContent(doc, padding = 0) {
	let minX = doc.cols;
	let minY = doc.rows;
	let maxX = -1;
	let maxY = -1;
	for (let y = 0; y < doc.rows; y++) for (let x = 0; x < doc.cols; x++) if (doc.cells[y * doc.cols + x] >= 0) {
		if (x < minX) minX = x;
		if (x > maxX) maxX = x;
		if (y < minY) minY = y;
		if (y > maxY) maxY = y;
	}
	if (maxX < 0) return null;
	minX = Math.max(0, minX - padding);
	minY = Math.max(0, minY - padding);
	maxX = Math.min(doc.cols - 1, maxX + padding);
	maxY = Math.min(doc.rows - 1, maxY + padding);
	return {
		x: minX,
		y: minY,
		cols: maxX - minX + 1,
		rows: maxY - minY + 1
	};
}
function cropCells(cells, cols, x, y, w, h) {
	const out = new Int32Array(w * h);
	for (let j = 0; j < h; j++) {
		const src = (y + j) * cols + x;
		out.set(cells.subarray(src, src + w), j * w);
	}
	return out;
}
/** 调整画布尺寸：内容按锚点停在原位置（或居中），越界部分裁掉，新增区域留空 */
function resizeCells(cells, cols, rows, newCols, newRows, anchor) {
	const out = new Int32Array(newCols * newRows).fill(-1);
	let dx = 0;
	let dy = 0;
	if (anchor === "center") {
		dx = Math.floor((newCols - cols) / 2);
		dy = Math.floor((newRows - rows) / 2);
	} else if (anchor === "br") {
		dx = newCols - cols;
		dy = newRows - rows;
	}
	for (let y = 0; y < rows; y++) {
		const ny = y + dy;
		if (ny < 0 || ny >= newRows) continue;
		for (let x = 0; x < cols; x++) {
			const nx = x + dx;
			if (nx < 0 || nx >= newCols) continue;
			out[ny * newCols + nx] = cells[y * cols + x];
		}
	}
	return out;
}
function mirrorCells(cells, cols, rows, horizontal) {
	const out = new Int32Array(cells.length);
	if (horizontal) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) out[y * cols + (cols - 1 - x)] = cells[y * cols + x];
	else for (let y = 0; y < rows; y++) out.set(cells.subarray(y * cols, y * cols + cols), (rows - 1 - y) * cols);
	return out;
}
function rotateCells90(cells, cols, rows, clockwise) {
	const nc = rows;
	const nr = cols;
	const out = new Int32Array(nc * nr);
	for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
		const nx = clockwise ? rows - 1 - y : y;
		const ny = clockwise ? x : cols - 1 - x;
		out[ny * nc + nx] = cells[y * cols + x];
	}
	return {
		cells: out,
		cols: nc,
		rows: nr
	};
}
/** 删除或调整自定义色后调用：把自定义色下标重排为 baseCount, baseCount+1, …，并同步搬移 cells 里的引用（被删的下标用 fallback 替代） */
function reindexCustomColors(doc, nextCustom, removed) {
	const baseCount = getPalette(doc.paletteId).colors.length;
	const remap = /* @__PURE__ */ new Map();
	nextCustom.forEach((c, i) => remap.set(c.index, baseCount + i));
	const cells = doc.cells.slice();
	for (let i = 0; i < cells.length; i++) {
		const c = cells[i];
		if (c < baseCount) continue;
		if (removed === null || removed === void 0 ? void 0 : removed.has(c)) cells[i] = removed.get(c);
		else if (remap.has(c)) cells[i] = remap.get(c);
	}
	return {
		...doc,
		cells,
		customColors: nextCustom.map((c, i) => ({
			...c,
			index: baseCount + i
		}))
	};
}
function replaceColor(doc, from, to) {
	const out = doc.cells.slice();
	for (let i = 0; i < out.length; i++) if (out[i] === from) out[i] = to;
	return out;
}
var PATTERN_FORMAT = "douge-pindou@1";
function serializeDoc(doc, palette) {
	const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	const used = /* @__PURE__ */ new Set();
	for (let i = 0; i < doc.cells.length; i++) if (doc.cells[i] >= 0) used.add(doc.cells[i]);
	const list = [...used].sort((a, b) => a - b);
	const codeMap = {};
	const charOf = /* @__PURE__ */ new Map();
	list.forEach((idx, k) => {
		const ch = ALPHABET[k % 64];
		charOf.set(idx, ch);
		codeMap[ch] = palette.colors[idx].code;
	});
	let map = "";
	for (let i = 0; i < doc.cells.length; i++) {
		const c = doc.cells[i];
		map += c < 0 ? "." : charOf.get(c);
	}
	return {
		format: PATTERN_FORMAT,
		name: doc.name,
		paletteId: doc.paletteId,
		cols: doc.cols,
		rows: doc.rows,
		map,
		codeMap,
		customColors: doc.customColors.length ? doc.customColors.map(({ code, name, hex }) => ({
			code,
			name,
			hex
		})) : void 0
	};
}
function deserializeDoc(json) {
	var _j$paletteId, _j$name, _j$customColors, _j$codeMap;
	const j = json;
	if (!j || j.format !== "douge-pindou@1") return {
		doc: createDoc(16, 16, "mard"),
		error: "不是有效的玉琦图纸文件"
	};
	if (!Number.isInteger(j.cols) || !Number.isInteger(j.rows) || typeof j.map !== "string") return {
		doc: createDoc(16, 16, "mard"),
		error: "图纸数据不完整"
	};
	const cols = j.cols;
	const rows = j.rows;
	if (cols < 1 || rows < 1 || cols > 150 || rows > 150) return {
		doc: createDoc(16, 16, "mard"),
		error: "图纸尺寸超出范围"
	};
	if (j.map.length !== cols * rows) return {
		doc: createDoc(16, 16, "mard"),
		error: "图纸像素数量与尺寸不符"
	};
	const base = getPalette((_j$paletteId = j.paletteId) !== null && _j$paletteId !== void 0 ? _j$paletteId : "mard");
	const paletteId = base.id;
	const tmpDoc = {
		name: (_j$name = j.name) !== null && _j$name !== void 0 ? _j$name : "未命名作品",
		paletteId,
		cols,
		rows,
		cells: new Int32Array(cols * rows).fill(-1),
		customColors: []
	};
	const baseCount = base.colors.length;
	((_j$customColors = j.customColors) !== null && _j$customColors !== void 0 ? _j$customColors : []).forEach((c, k) => {
		if (/^#[0-9a-fA-F]{6}$/.test(c.hex)) tmpDoc.customColors.push({
			index: baseCount + k,
			code: c.code,
			name: c.name,
			hex: c.hex.toUpperCase()
		});
	});
	const full = paletteOfDoc(tmpDoc);
	const byCode = /* @__PURE__ */ new Map();
	for (const c of full.colors) byCode.set(c.code.toUpperCase(), c.index);
	for (const c of full.colors) if (c.custom) byCode.set(c.code.toUpperCase(), c.index);
	const charToIdx = /* @__PURE__ */ new Map();
	for (const [ch, code] of Object.entries((_j$codeMap = j.codeMap) !== null && _j$codeMap !== void 0 ? _j$codeMap : {})) {
		const idx = byCode.get(String(code).toUpperCase());
		if (idx === void 0) return {
			doc: createDoc(16, 16, paletteId),
			error: `色号 ${code} 不在 ${base.name} 色板中`
		};
		charToIdx.set(ch, idx);
	}
	const cells = new Int32Array(cols * rows).fill(-1);
	for (let i = 0; i < cells.length; i++) {
		const ch = j.map[i];
		if (ch === "." || ch === " ") continue;
		const idx = charToIdx.get(ch);
		if (idx === void 0) return {
			doc: createDoc(16, 16, paletteId),
			error: "图纸数据引用了未定义的字符"
		};
		cells[i] = idx;
	}
	tmpDoc.cells = cells;
	return { doc: tmpDoc };
}
// src/engine/export.ts
var export_exports$1 = /* @__PURE__ */ __exportAll({
	DEFAULT_SHEET_OPTIONS: () => DEFAULT_SHEET_OPTIONS,
	buildCsv: () => buildCsv,
	canvasToBlob: () => canvasToBlob,
	downloadBlob: () => downloadBlob$1,
	drawBeadGrid: () => drawBeadGrid,
	exportFileName: () => exportFileName,
	renderPatternImage: () => renderPatternImage,
	sortColorsByHue: () => sortColorsByHue
});
var DEFAULT_SHEET_OPTIONS = {
	title: "",
	author: "",
	showNumbers: true,
	showGrid: true,
	gridEvery: 5,
	showCoordinates: true,
	includeLegend: true,
	transparentBg: false,
	scale: 1
};
var FONT_STACK = "\"PingFang SC\",\"Microsoft YaHei\",\"Noto Sans SC\",\"Helvetica Neue\",Arial,sans-serif";
var FONT_NUM = "\"DIN Alternate\",\"Bahnschrift\",\"Fredoka\",\"Arial Rounded MT Bold\",\"Arial\",sans-serif";
/** 在画布上绘制“拼豆圆环”样式的单格 */
function drawBead(ctx, x, y, size, color, opts) {
	const r = size * .47;
	const cx = x + size / 2;
	const cy = y + size / 2;
	if (opts.border) {
		ctx.strokeStyle = "rgba(30,22,16,0.16)";
		ctx.lineWidth = Math.max(.5, size * .035);
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
		ctx.stroke();
	}
	if (opts.hole) {
		const holeR = r * .34;
		const rgb = hexToRgb$1(color);
		ctx.fillStyle = (rgb.r * .299 + rgb.g * .587 + rgb.b * .114) / 255 > .45 ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.22)";
		ctx.beginPath();
		ctx.arc(cx, cy, holeR, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.fillStyle = color;
	if (!opts.hole) {
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
		ctx.fill();
	} else {
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
		ctx.arc(cx, cy, r * .34, 0, Math.PI * 2, true);
		ctx.fill("evenodd");
	}
}
function drawBeadGrid(ctx, cells, cols, rows, palette, cell, originX, originY, style, exportScale = 1) {
	const W = cols * cell;
	const H = rows * cell;
	if (style.background) {
		ctx.fillStyle = style.background;
		ctx.fillRect(originX, originY, W, H);
	}
	ctx.save();
	for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
		const c = cells[y * cols + x];
		const px = originX + x * cell;
		const py = originY + y * cell;
		if (c < 0) {
			if ((x + y & 1) === 0) {
				ctx.fillStyle = "rgba(30,22,16,0.035)";
				ctx.fillRect(px, py, cell, cell);
			}
			continue;
		}
		const col = palette.colors[c];
		if (!col) continue;
		if (style.kind === "pixel") {
			ctx.fillStyle = col.hex;
			ctx.fillRect(px, py, cell + .5, cell + .5);
		} else drawBead(ctx, px, py, cell, col.hex, {
			border: true,
			hole: true
		});
		if (style.showCode && cell >= 16) {
			const text = col.code;
			const fs = Math.min(cell * .42, cell * .92 / Math.max(2, text.length * .62));
			ctx.font = `600 ${fs * exportScale}px ${FONT_NUM}`;
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillStyle = contrastInk(col.hex);
			ctx.fillText(text, px + cell / 2, py + cell / 2 + fs * exportScale * .04);
		}
	}
	if (style.showGrid) {
		const every = Math.max(1, style.gridEvery);
		for (let x = 0; x <= cols; x++) {
			const major = x % every === 0;
			ctx.strokeStyle = major ? "rgba(36,24,18,0.34)" : "rgba(36,24,18,0.10)";
			ctx.lineWidth = (major ? 1.25 : .6) * exportScale;
			ctx.beginPath();
			ctx.moveTo(originX + x * cell + .5 * exportScale, originY);
			ctx.lineTo(originX + x * cell + .5 * exportScale, originY + H);
			ctx.stroke();
		}
		for (let y = 0; y <= rows; y++) {
			const major = y % every === 0;
			ctx.strokeStyle = major ? "rgba(36,24,18,0.34)" : "rgba(36,24,18,0.10)";
			ctx.lineWidth = (major ? 1.25 : .6) * exportScale;
			ctx.beginPath();
			ctx.moveTo(originX, originY + y * cell + .5 * exportScale);
			ctx.lineTo(originX + W, originY + y * cell + .5 * exportScale);
			ctx.stroke();
		}
	}
	ctx.restore();
}
function drawCoords(ctx, cols, rows, cell, ox, oy, pad, scale, every) {
	ctx.save();
	ctx.fillStyle = "#6B6072";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = `600 ${Math.min(pad * .52, Math.max(8, cell * .36)) * scale}px ${FONT_NUM}`;
	for (let x = 0; x < cols; x++) {
		const n = x + 1;
		if (n !== 1 && n % every !== 0 && n !== cols && n % every !== 1) continue;
		ctx.fillText(String(n), ox + (x + .5) * cell, oy - pad * .42);
	}
	for (let y = 0; y < rows; y++) {
		const n = y + 1;
		if (n !== 1 && n % every !== 0 && n !== rows && n % every !== 1) continue;
		ctx.fillText(String(n), ox - pad * .45, oy + (y + .5) * cell);
	}
	ctx.restore();
}
/**
* 导出“分享图”：暖白纸面 + 标题 + 拼豆网格 + 底部色号图例
*/
function renderPatternImage(doc, palette, opts, maxDim = 4200) {
	const { cols, rows } = doc;
	const stats = computeStats(doc, palette);
	let cell = 36;
	if (Math.max(cols, rows) > 80) cell = 28;
	if (Math.max(cols, rows) > 140) cell = 22;
	if (Math.max(cols, rows) > 220) cell = 16;
	const pad = 56;
	const coordPad = opts.showCoordinates ? Math.max(22, Math.min(34, cell * .9)) : 0;
	const footerH = opts.includeLegend ? 84 : 44;
	const legendCols = 6;
	const legendW = cols * cell + coordPad * 2;
	const legendRows = opts.includeLegend ? Math.ceil(stats.usage.length / legendCols) : 0;
	const legendH = opts.includeLegend ? 46 + legendRows * 58 + 10 : 0;
	let W = Math.max(cols * cell + coordPad * 2 + 112, 760);
	let H = 168 + rows * cell + coordPad * 2 + legendH + footerH + pad;
	const scale = Math.min(1, maxDim / Math.max(W, H), Math.sqrt(22e6 / (W * H)));
	W = Math.round(W * scale);
	H = Math.round(H * scale);
	const canvas = document.createElement("canvas");
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	ctx.scale(scale, scale);
	const uW = W / scale;
	const uH = H / scale;
	if (!opts.transparentBg) {
		ctx.fillStyle = "#FAF6EF";
		ctx.fillRect(0, 0, uW, uH);
		ctx.fillStyle = "#E0632F";
		ctx.fillRect(0, 0, uW, 8);
	}
	const contentW = cols * cell + coordPad * 2;
	const left = Math.max(pad, Math.round((uW - contentW) / 2));
	const gridX = left + coordPad;
	const gridY = 168 + coordPad;
	ctx.save();
	ctx.fillStyle = "#241812";
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "left";
	ctx.font = `800 40px ${FONT_STACK}`;
	const title = opts.title || doc.name || "我的拼豆作品";
	ctx.fillText(title, left + 4, 104);
	ctx.font = `500 20px ${FONT_STACK}`;
	ctx.fillStyle = "#7A6A5C";
	const meta = `${cols} × ${rows} 格 · ${stats.totalBeads} 颗 · ${stats.kinds} 色 · ${palette.name}`;
	ctx.fillText(meta, left + 4, 140);
	if (opts.author) {
		ctx.textAlign = "right";
		ctx.font = `600 20px ${FONT_STACK}`;
		ctx.fillStyle = "#B85A32";
		ctx.fillText(opts.author, uW - left - 4, 140);
	}
	ctx.restore();
	drawBeadGrid(ctx, doc.cells, cols, rows, palette, cell, gridX, gridY, {
		kind: "bead",
		showCode: opts.showNumbers,
		showGrid: opts.showGrid,
		gridEvery: opts.gridEvery,
		showCoords: opts.showCoordinates,
		background: ""
	}, 1);
	ctx.save();
	ctx.strokeStyle = "#241812";
	ctx.lineWidth = 2.5;
	ctx.strokeRect(gridX, gridY, cols * cell, rows * cell);
	ctx.restore();
	if (opts.showCoordinates) drawCoords(ctx, cols, rows, cell, gridX, gridY, coordPad, 1, Math.max(1, opts.gridEvery));
	if (opts.includeLegend) {
		const ly = gridY + rows * cell + coordPad + 30;
		ctx.save();
		ctx.fillStyle = "#241812";
		ctx.font = `800 24px ${FONT_STACK}`;
		ctx.fillText("色号清单", left + 4, ly);
		ctx.fillStyle = "#9A8A7C";
		ctx.font = `500 17px ${FONT_STACK}`;
		ctx.fillText(`共 ${stats.kinds} 色 · ${stats.totalBeads} 颗`, left + 120, ly);
		const itemW = (legendW - 8) / legendCols;
		stats.usage.forEach((u, i) => {
			const cx = left + i % legendCols * itemW + 4;
			const cy = ly + 26 + Math.floor(i / legendCols) * 58;
			ctx.fillStyle = u.color.hex;
			ctx.beginPath();
			ctx.arc(cx + 16, cy + 16, 15, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = "rgba(30,22,16,0.2)";
			ctx.lineWidth = 1.2;
			ctx.stroke();
			ctx.fillStyle = contrastInk(u.color.hex);
			ctx.font = `700 11px ${FONT_NUM}`;
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			const label = u.color.code.length > 5 ? u.color.code.slice(0, 5) : u.color.code;
			ctx.fillText(label, cx + 16, cy + 16.5);
			ctx.textAlign = "left";
			ctx.fillStyle = "#241812";
			ctx.font = `700 18px ${FONT_NUM}`;
			ctx.fillText(u.color.code, cx + 40, cy + 10);
			ctx.fillStyle = "#7A6A5C";
			ctx.font = `500 15px ${FONT_STACK}`;
			ctx.fillText(`${u.count} 颗`, cx + 40, cy + 29);
		});
		ctx.restore();
	}
	ctx.save();
	ctx.fillStyle = "#B0A498";
	ctx.font = `500 15px ${FONT_STACK}`;
	ctx.textAlign = "right";
	ctx.textBaseline = "alphabetic";
	ctx.fillText("玉琦 · 拼豆图纸工作台", uW - left, uH - pad * .55);
	ctx.restore();
	return {
		canvas,
		width: W,
		height: H
	};
}
/** 生成下载文件名：玉琦-作品名-宽x高 */
function exportFileName(doc, ext) {
	return `玉琦-${(doc.name || "拼豆作品").replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 24) || "拼豆作品"}-${doc.cols}x${doc.rows}.${ext}`;
}
function downloadBlob$1(blob, filename) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 4e3);
}
function canvasToBlob(canvas, type = "image/png", quality = .95) {
	try {
		var _canvas$getContext;
		(_canvas$getContext = canvas.getContext("2d")) === null || _canvas$getContext === void 0 || _canvas$getContext.getImageData(0, 0, 1, 1);
	} catch {}
	return new Promise((resolve, reject) => {
		canvas.toBlob((b) => b ? resolve(b) : reject(/* @__PURE__ */ new Error("图片编码失败，画布可能过大")), type, quality);
	});
}
/** CSV 色号清单（带 BOM，Excel 直接打开） */
function buildCsv(doc, palette) {
	const stats = computeStats(doc, palette);
	const rows = [[
		"色号",
		"名称",
		"HEX",
		"颗数"
	]];
	for (const u of stats.usage) rows.push([
		u.color.code,
		u.color.name,
		u.color.hex,
		String(u.count)
	]);
	rows.push([
		"合计",
		"",
		"",
		String(stats.totalBeads)
	]);
	const esc = (s) => /[",\n]/.test(s) ? `"${s.replace(/"/g, "\"\"")}"` : s;
	return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}
/** 按色相排序用的辅助：给调色盘列出颜色 */
function sortColorsByHue(colors) {
	const key = (c) => {
		const { h, s, l } = rgbToHsl(c.rgb.r, c.rgb.g, c.rgb.b);
		if (s < .08 || l < .06 || l > .96) return l * .2;
		return .2 + h / 360 * .8;
	};
	return colors.slice().sort((a, b) => key(a) - key(b) || a.index - b.index);
}
// src/crochet/engine/stitch.ts
var stitch_exports = /* @__PURE__ */ __exportAll({
	STITCHES: () => STITCHES,
	STITCH_ALIASES: () => STITCH_ALIASES,
	STITCH_KEYS: () => STITCH_KEYS,
	defOf: () => defOf
});
var STITCHES = {
	X: {
		key: "X",
		symbol: "X",
		zh: "短针",
		en: "single crochet",
		us: "sc",
		color: "#5B9A68",
		consumes: 1,
		produces: 1,
		loops: 1,
		kind: "basic",
		mantra: "入针、绕线拉出、绕线收掉两个线圈"
	},
	V: {
		key: "V",
		symbol: "V",
		zh: "短针加针",
		en: "single crochet increase",
		us: "inc",
		color: "#2F9C95",
		consumes: 1,
		produces: 2,
		loops: 2,
		kind: "inc",
		mantra: "同一个针孔里钩 2 个短针"
	},
	A: {
		key: "A",
		symbol: "A",
		zh: "短针减针",
		en: "single crochet decrease",
		us: "dec",
		color: "#E07A3C",
		consumes: 2,
		produces: 1,
		loops: 1,
		kind: "dec",
		mantra: "两针并一针：各拉出一个线圈，再一起收掉"
	},
	W: {
		key: "W",
		symbol: "W",
		zh: "一孔三短针",
		en: "3 sc in one stitch",
		us: "3sc",
		color: "#3E8FB0",
		consumes: 1,
		produces: 3,
		loops: 3,
		kind: "inc",
		mantra: "同一个针孔里钩 3 个短针"
	},
	M: {
		key: "M",
		symbol: "M",
		zh: "三针并一针",
		en: "3 sc decrease",
		us: "sc3tog",
		color: "#C9594E",
		consumes: 3,
		produces: 1,
		loops: 1,
		kind: "dec",
		mantra: "三针各拉出一个线圈，再一起收掉"
	},
	T: {
		key: "T",
		symbol: "T",
		zh: "中长针",
		en: "half double crochet",
		us: "hdc",
		color: "#8A74C9",
		consumes: 1,
		produces: 1,
		loops: 2,
		kind: "basic",
		mantra: "先绕线入针，拉出后一次收掉 3 个线圈"
	},
	F: {
		key: "F",
		symbol: "F",
		zh: "长针",
		en: "double crochet",
		us: "dc",
		color: "#4A78C2",
		consumes: 1,
		produces: 1,
		loops: 3,
		kind: "basic",
		mantra: "绕线入针，分两次收掉线圈"
	},
	E: {
		key: "E",
		symbol: "E",
		zh: "长长针",
		en: "treble crochet",
		us: "tr",
		color: "#35609E",
		consumes: 1,
		produces: 1,
		loops: 4,
		kind: "basic",
		mantra: "绕两次线入针，分三次收掉线圈"
	},
	SS: {
		key: "SS",
		symbol: "SS",
		zh: "引拔针",
		en: "slip stitch",
		us: "sl st",
		color: "#A08C7A",
		consumes: 1,
		produces: 1,
		loops: 1,
		kind: "basic",
		mantra: "入针绕线拉出，直接穿过钩针上的线圈"
	},
	CH: {
		key: "CH",
		symbol: "CH",
		zh: "锁针",
		en: "chain",
		us: "ch",
		color: "#C9A227",
		consumes: 0,
		produces: 1,
		loops: 1,
		kind: "chain",
		mantra: "绕线拉出，形成一个小辫子"
	},
	PUFF: {
		key: "PUFF",
		symbol: "泡芙",
		zh: "泡芙针",
		en: "puff stitch",
		us: "puff",
		color: "#D0679A",
		consumes: 1,
		produces: 1,
		loops: 4,
		kind: "texture",
		mantra: "同一针孔反复绕线拉出几次，最后一次收掉全部线圈"
	},
	POP: {
		key: "POP",
		symbol: "爆米花",
		zh: "爆米花针",
		en: "popcorn stitch",
		us: "pc",
		color: "#D0679A",
		consumes: 1,
		produces: 1,
		loops: 5,
		kind: "texture",
		mantra: "同一针孔钩几针长针，再在顶上一针引拔收拢成球"
	},
	BOB: {
		key: "BOB",
		symbol: "枣形",
		zh: "枣形针",
		en: "bobble stitch",
		us: "bobble",
		color: "#D0679A",
		consumes: 1,
		produces: 1,
		loops: 4,
		kind: "texture",
		mantra: "同一针孔钩几针未完成长针，最后一次收掉全部线圈"
	}
};
var STITCH_KEYS = Object.keys(STITCHES);
/** 文本里可识别的符号别名（大小写不敏感）。 */
var STITCH_ALIASES = {
	x: "X",
	sc: "X",
	v: "V",
	inc: "V",
	a: "A",
	dec: "A",
	w: "W",
	m: "M",
	t: "T",
	hdc: "T",
	f: "F",
	dc: "F",
	e: "E",
	tr: "E",
	ss: "SS",
	sl: "SS",
	ch: "CH",
	puff: "PUFF",
	pop: "POP",
	pc: "POP",
	bobble: "BOB",
	bob: "BOB"
};
function defOf(key) {
	return STITCHES[key];
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/typeof.js
function _typeof(o) {
	"@babel/helpers - typeof";
	return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
		return typeof o;
	} : function(o) {
		return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
	}, _typeof(o);
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/toPrimitive.js
function toPrimitive(t, e) {
	if ("object" != _typeof(t) || !t) return t;
	var r;
	if ("undefined" != typeof Symbol && void 0 !== (r = t[Symbol.toPrimitive])) {
		var i = r.call(t, e || "default");
		if ("object" != _typeof(i)) return i;
		throw new TypeError("@@toPrimitive must return a primitive value.");
	}
	return ("string" === e ? String : Number)(t);
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/toPropertyKey.js
function toPropertyKey(t) {
	var i = toPrimitive(t, "string");
	return "symbol" == _typeof(i) ? i : i + "";
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/defineProperty.js
function _defineProperty(e, r, t) {
	return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
		value: t,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[r] = t, e;
}
// src/crochet/engine/parser.ts
/**
* 文本图解解析器。
* 支持：R1: 6X (6) / R2: 6V (12) / R3: (X, V)*6 (18) / (X, V) × 6 / 3(X,V) / X*6 / 一针多色 X[粉]
* 逐行解析，错误给出行列；锚点（入针到上一圈哪几针）在这里一次性算好，供逐针面板、3D、跟练共用。
*/
var parser_exports = /* @__PURE__ */ __exportAll({
	normalizeColorMap: () => normalizeColorMap,
	parsePattern: () => parsePattern,
	resolveColor: () => resolveColor
});
function closeFor(open) {
	if (open === "(" || open === "（") return ")";
	if (open === "[" || open === "【") return "]";
	return "]";
}
function isClose(ch, close) {
	return ch === close || close === ")" && ch === "）" || close === "]" && ch === "】";
}
function isOpen(ch) {
	return ch === "(" || ch === "（" || ch === "[" || ch === "【";
}
function isSep(ch) {
	return ch === "," || ch === "，" || ch === "、" || ch === ";" || ch === "；" || ch === "·";
}
var LineParser = class {
	constructor(src, lineNo) {
		_defineProperty(this, "i", 0);
		_defineProperty(this, "src", void 0);
		_defineProperty(this, "lineNo", void 0);
		_defineProperty(this, "errors", []);
		_defineProperty(this, "tokens", []);
		this.src = src;
		this.lineNo = lineNo;
	}
	err(col, message) {
		this.errors.push({
			line: this.lineNo,
			col,
			message,
			severity: "error"
		});
	}
	peek(off = 0) {
		var _this$src;
		return (_this$src = this.src[this.i + off]) !== null && _this$src !== void 0 ? _this$src : "";
	}
	skipSpace() {
		while (this.i < this.src.length && /\s/.test(this.src[this.i])) this.i++;
	}
	/** 解析整行（已去掉圈号前缀）。返回声明的总数（若有）。 */
	parseLine() {
		let claimed = null;
		const len = this.src.length;
		while (this.i < len) {
			var _ref;
			this.skipSpace();
			if (this.i >= len) break;
			const c = this.peek();
			if (isSep(c)) {
				this.i++;
				continue;
			}
			const decl = /^[(（\[【]\s*(\d+)\s*(?:针)?\s*[)）\]】]/.exec(this.src.slice(this.i));
			if (decl) {
				claimed = Number(decl[1]);
				this.i += decl[0].length;
				continue;
			}
			if (isOpen(c)) {
				const grp = this.readGroup(false);
				for (const t of grp.tokens) this.tokens.push(t);
				continue;
			}
			const start = this.i;
			const count = this.readCount();
			this.skipSpace();
			if (isOpen(this.peek())) {
				const grp = this.readGroup(false);
				this.expandGroup(grp.tokens, count !== null && count !== void 0 ? count : 1);
				continue;
			}
			const key = this.readStitch();
			if (!key) {
				this.err(start, `看不懂这里的「${this.src.slice(start, start + 6).trim()}」`);
				this.i = Math.max(this.i, start + 1);
				while (this.i < len && !isSep(this.peek()) && !isOpen(this.peek()) && !/[\s)）\]】]/.test(this.peek())) this.i++;
				continue;
			}
			const colorName = this.readColorTag();
			const rep = this.readRepeat();
			const times = (_ref = rep !== null && rep !== void 0 ? rep : count) !== null && _ref !== void 0 ? _ref : 1;
			for (let k = 0; k < times; k++) this.tokens.push({
				key,
				colorName,
				col: start,
				repeat: rep !== null ? {
					index: k + 1,
					total: rep
				} : null
			});
		}
		this.skipSpace();
		if (this.i < len) this.err(this.i, `多余的字符「${this.src.slice(this.i, this.i + 8)}」`);
		return claimed;
	}
	/** 读取一个 ( ... )[*n] 分组。 */
	readGroup(expectCount) {
		const start = this.i;
		const open = this.peek();
		this.i++;
		const inner = this.parseInner(closeFor(open));
		if (!isClose(this.peek(), closeFor(open))) {
			this.err(start, "括号没有配对");
			return {
				tokens: [],
				start
			};
		}
		this.i++;
		const rep = this.readRepeat();
		let total = rep !== null && rep !== void 0 ? rep : 1;
		if (expectCount) {
			const cnt = this.readCount();
			if (cnt !== null) total = cnt;
		}
		if (inner.some((t) => t.repeat !== null) || total <= 1) return {
			tokens: inner.map((t) => ({ ...t })),
			start
		};
		return {
			tokens: this.expandList(inner, total),
			start
		};
	}
	expandList(list, total) {
		if (total <= 1) return list;
		const out = [];
		for (let r = 1; r <= total; r++) for (const t of list) out.push({
			...t,
			repeat: {
				index: r,
				total
			}
		});
		return out;
	}
	expandGroup(tokens, total) {
		var _tokens$find$repeat$t, _tokens$find;
		if (total <= 1) {
			for (const t of tokens) this.tokens.push(t);
			return;
		}
		const innerTotal = (_tokens$find$repeat$t = (_tokens$find = tokens.find((t) => t.repeat !== null)) === null || _tokens$find === void 0 || (_tokens$find = _tokens$find.repeat) === null || _tokens$find === void 0 ? void 0 : _tokens$find.total) !== null && _tokens$find$repeat$t !== void 0 ? _tokens$find$repeat$t : 1;
		const grand = total * innerTotal;
		for (let k = 0; k < total; k++) for (const t of tokens) {
			const r = t.repeat ? k * innerTotal + t.repeat.index : k + 1;
			this.tokens.push({
				...t,
				repeat: {
					index: r,
					total: grand
				}
			});
		}
	}
	/** 解析括号内部序列（支持嵌套括号）。 */
	parseInner(close) {
		const out = [];
		const len = this.src.length;
		while (this.i < len) {
			var _ref2;
			this.skipSpace();
			if (this.i >= len) break;
			const c = this.peek();
			if (isClose(c, close)) break;
			if (isSep(c)) {
				this.i++;
				continue;
			}
			if (isOpen(c)) {
				var _this$readRepeat;
				const start = this.i;
				const open = c;
				this.i++;
				const inner = this.parseInner(closeFor(open));
				if (!isClose(this.peek(), closeFor(open))) {
					this.err(start, "括号没有配对");
					break;
				}
				this.i++;
				const rep = (_this$readRepeat = this.readRepeat()) !== null && _this$readRepeat !== void 0 ? _this$readRepeat : 1;
				const hasInnerRepeat = inner.some((t) => t.repeat !== null);
				out.push(...hasInnerRepeat ? inner : this.expandList(inner, rep));
				continue;
			}
			const start = this.i;
			const count = this.readCount();
			this.skipSpace();
			const key = this.readStitch();
			if (!key) {
				this.err(start, `看不懂括号里的「${this.src.slice(start, start + 6).trim()}」`);
				this.i = Math.max(this.i, start + 1);
				while (this.i < len && !isSep(this.peek()) && !isOpen(this.peek()) && !/[\s)）\]】]/.test(this.peek())) this.i++;
				continue;
			}
			const colorName = this.readColorTag();
			const rep = this.readRepeat();
			const times = (_ref2 = rep !== null && rep !== void 0 ? rep : count) !== null && _ref2 !== void 0 ? _ref2 : 1;
			for (let k = 0; k < times; k++) out.push({
				key,
				colorName,
				col: start,
				repeat: rep !== null ? {
					index: k + 1,
					total: rep
				} : null
			});
		}
		return out;
	}
	readCount() {
		this.skipSpace();
		let j = this.i;
		while (j < this.src.length && /\d/.test(this.src[j])) j++;
		if (j === this.i) return null;
		const n = Number(this.src.slice(this.i, j));
		this.i = j;
		return n;
	}
	readStitch() {
		const m = /^[A-Za-z]+/.exec(this.src.slice(this.i));
		if (!m) return null;
		const word = m[0];
		const full = STITCH_ALIASES[word.toLowerCase()];
		if (full) {
			this.i += word.length;
			return full;
		}
		const first = STITCH_ALIASES[word[0].toLowerCase()];
		if (first) {
			this.i += 1;
			return first;
		}
		return null;
	}
	readColorTag() {
		this.skipSpace();
		const c = this.peek();
		if (c === "[" || c === "{" || c === "【") {
			const close = c === "[" ? "]" : c === "{" ? "}" : "】";
			const end = this.src.indexOf(close, this.i + 1);
			if (end < 0) return "";
			const inner = this.src.slice(this.i + 1, end).trim();
			if (/^#[0-9a-fA-F]{3,8}$/.test(inner) || inner && inner.length <= 12 && !/^\d+$/.test(inner)) {
				this.i = end + 1;
				return inner;
			}
		}
		return "";
	}
	readRepeat() {
		this.skipSpace();
		const rest = this.src.slice(this.i);
		let m = /^[*＊×xX]\s*(\d+)/.exec(rest);
		if (m) {
			this.i += m[0].length;
			return Math.max(1, Number(m[1]));
		}
		m = /^重复\s*(\d+)\s*次/.exec(rest);
		if (m) {
			this.i += m[0].length;
			return Math.max(1, Number(m[1]));
		}
		return null;
	}
};
/** 去掉行首圈号前缀，返回 { n | null, body, offset }。 */
function stripRoundPrefix(line) {
	const m = /^\s*(?:R|r|第)?\s*(\d+)\s*(?:圈|行)?\s*[:：\-—]?\s*/.exec(line);
	if (m && (/(?:R|r|第)/.test(m[0]) || /[:：]/.test(m[0]))) return {
		n: Number(m[1]),
		body: line.slice(m[0].length),
		offset: m[0].length
	};
	return {
		n: null,
		body: line,
		offset: 0
	};
}
/**
* 解析单部件文本。
* `flatRoundNums`: 哪些圈按往返片钩（默认不片钩）。
*/
function parsePattern(text, opts = {}, flatRoundNums) {
	var _opts$colorMap, _opts$defaultColor;
	const colorMap = normalizeColorMap((_opts$colorMap = opts.colorMap) !== null && _opts$colorMap !== void 0 ? _opts$colorMap : {});
	const defaultColor = (_opts$defaultColor = opts.defaultColor) !== null && _opts$defaultColor !== void 0 ? _opts$defaultColor : "#E3C27A";
	const lines = text.split(/\r?\n/);
	const diagnostics = [];
	const rounds = [];
	let totalStitches = 0;
	let flatMode = false;
	lines.forEach((line, li) => {
		var _flatRoundNums$has;
		const lineNo = li + 1;
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("#")) {
			if (/^#\s*翻面|^#\s*flat/i.test(trimmed)) flatMode = true;
			return;
		}
		let { n, body, offset } = stripRoundPrefix(trimmed);
		if (n === null) {
			n = rounds.length ? Math.max(...rounds.map((r) => r.n)) + 1 : 1;
			offset = 0;
			body = trimmed;
		}
		const prevSame = rounds.find((r) => r.n === n);
		if (prevSame) {
			diagnostics.push({
				line: lineNo,
				col: 1,
				message: `第 ${n} 圈重复出现（上一次在第 ${prevSame.line} 行）`,
				severity: "error"
			});
			return;
		}
		const lp = new LineParser(body, lineNo);
		const claimed = lp.parseLine();
		for (const e of lp.errors) diagnostics.push({
			...e,
			col: e.col + offset
		});
		const prev = rounds.length ? rounds[rounds.length - 1] : null;
		if (prev && n !== prev.n + 1) diagnostics.push({
			line: lineNo,
			col: 1,
			message: n > prev.n + 1 ? `圈号从 ${prev.n} 跳到了 ${n}，中间缺了第 ${prev.n + 1} 圈` : `圈号 ${n} 比上一圈 ${prev.n} 还小，顺序乱了`,
			severity: "warn"
		});
		const flat = flatMode || ((_flatRoundNums$has = flatRoundNums === null || flatRoundNums === void 0 ? void 0 : flatRoundNums.has(n)) !== null && _flatRoundNums$has !== void 0 ? _flatRoundNums$has : false);
		const stitches = [];
		let cursor = 0;
		const prevCount = prev ? prev.stitches.length : 0;
		let outOfRange = false;
		let warnedColor = /* @__PURE__ */ new Set();
		for (const t of lp.tokens) {
			const def = STITCHES[t.key];
			const colorHex = resolveColor(t.colorName, colorMap, defaultColor);
			if (t.colorName && !colorMap[t.colorName.trim().toLowerCase()] && !/^#/.test(t.colorName) && !warnedColor.has(t.colorName)) {
				warnedColor.add(t.colorName);
				diagnostics.push({
					line: lineNo,
					col: t.col + offset,
					message: `不认识的颜色「${t.colorName}」，先用默认色代替（可在颜色表里添加）`,
					severity: "warn"
				});
			}
			let targetStart = -1;
			let targetEnd = -1;
			let sourceLabel = "";
			if (prev && prevCount > 0) {
				if (def.consumes === 0) {
					targetStart = Math.min(cursor, prevCount - 1);
					targetEnd = targetStart;
				} else {
					if (cursor + def.consumes - 1 < prevCount) {
						targetStart = cursor;
						targetEnd = cursor + def.consumes - 1;
					} else {
						outOfRange = true;
						targetStart = Math.min(cursor, prevCount - 1);
						targetEnd = prevCount - 1;
					}
					const fromIdx = targetStart + 1;
					const toIdx = targetEnd + 1;
					sourceLabel = def.consumes > 1 ? `R${prev.n}-${fromIdx}~${toIdx}` : `R${prev.n}-${fromIdx}`;
					cursor += def.consumes;
				}
			}
			for (let k = 0; k < def.produces; k++) stitches.push({
				key: t.key,
				colorName: t.colorName,
				color: colorHex,
				round: n,
				index: stitches.length,
				targetStart,
				targetEnd,
				sourceLabel,
				repeat: t.repeat,
				col: t.col + offset
			});
		}
		if (prev && !flat && lp.tokens.length > 0) {
			if (outOfRange) diagnostics.push({
				line: lineNo,
				col: 1,
				message: `本圈有针找不到入针位置：上一圈只有 ${prevCount} 针，这里却用到了第 ${cursor} 针（多半是少钩了一圈或加针写多了）`,
				severity: "error"
			});
			else if (cursor < prevCount) diagnostics.push({
				line: lineNo,
				col: 1,
				message: `上一圈有 ${prevCount} 针，这一圈只用了 ${cursor} 针——还剩 ${prevCount - cursor} 针没用上（漏针了？）`,
				severity: "warn"
			});
		}
		const total = stitches.length;
		if (claimed !== null && claimed !== total) diagnostics.push({
			line: lineNo,
			col: 1,
			message: `括号里写的是 ${claimed} 针，按这个写法算出来是 ${total} 针`,
			severity: "error"
		});
		rounds.push({
			n,
			line: lineNo,
			raw: body.trim(),
			stitches,
			total,
			claimed,
			flat
		});
		totalStitches += total;
	});
	rounds.sort((a, b) => a.n - b.n);
	const byRound = [];
	for (const r of rounds) byRound[r.n] = r;
	return {
		rounds,
		diagnostics,
		byRound,
		totalStitches
	};
}
function normalizeColorMap(map) {
	const out = {};
	for (const [k, v] of Object.entries(map)) out[k.trim().toLowerCase()] = v;
	return out;
}
function resolveColor(name, colorMap, defaultColor) {
	var _colorMap$name$trim$t;
	if (!name) return defaultColor;
	if (/^#/.test(name)) return name;
	return (_colorMap$name$trim$t = colorMap[name.trim().toLowerCase()]) !== null && _colorMap$name$trim$t !== void 0 ? _colorMap$name$trim$t : defaultColor;
}
// src/crochet/engine/doc.ts
/** 钩织文档模型：作品 = 多个部件，每个部件是一段文本图解；颜色表全局共用。 */
var doc_exports = /* @__PURE__ */ __exportAll({
	DEFAULT_COLORS: () => DEFAULT_COLORS,
	analyzePart: () => analyzePart,
	computeDocStats: () => computeDocStats,
	createBlankPart: () => createBlankPart,
	deserializeCrochetDoc: () => deserializeCrochetDoc,
	docColorMap: () => docColorMap,
	docDefaultColor: () => docDefaultColor,
	estimateGrams: () => estimateGrams,
	exportPatternText: () => exportPatternText,
	roundToText: () => roundToText,
	serializeCrochetDoc: () => serializeCrochetDoc
});
var DEFAULT_COLORS = [
	{
		name: "奶黄",
		hex: "#F2C75C"
	},
	{
		name: "米白",
		hex: "#F4EBDD"
	},
	{
		name: "浅粉",
		hex: "#F2A7B8"
	},
	{
		name: "薄荷",
		hex: "#8FCBB0"
	},
	{
		name: "天蓝",
		hex: "#8FB8E8"
	},
	{
		name: "可可",
		hex: "#8B5E3C"
	}
];
function docColorMap(doc) {
	const m = {};
	for (const c of doc.colors) m[c.name.trim().toLowerCase()] = c.hex;
	return m;
}
function docDefaultColor(doc) {
	var _doc$colors$0$hex, _doc$colors$;
	return (_doc$colors$0$hex = (_doc$colors$ = doc.colors[0]) === null || _doc$colors$ === void 0 ? void 0 : _doc$colors$.hex) !== null && _doc$colors$0$hex !== void 0 ? _doc$colors$0$hex : "#E3C27A";
}
function analyzePart(part, doc) {
	const flatSet = part.flatFrom ? /* @__PURE__ */ new Set() : void 0;
	if (flatSet && part.flatFrom) for (let n = part.flatFrom; n < part.flatFrom + 400; n++) flatSet.add(n);
	return {
		part,
		parsed: parsePattern(part.text, {
			colorMap: docColorMap(doc),
			defaultColor: docDefaultColor(doc)
		}, flatSet)
	};
}
function computeDocStats(_doc, analyses) {
	let rounds = 0;
	let stitches = 0;
	let errors = 0;
	let warns = 0;
	const hexCount = /* @__PURE__ */ new Map();
	const stitchCount = {};
	for (const a of analyses) {
		rounds += a.parsed.rounds.length;
		stitches += a.parsed.totalStitches;
		for (const d of a.parsed.diagnostics) if (d.severity === "error") errors++;
		else warns++;
		for (const r of a.parsed.rounds) for (const s of r.stitches) {
			var _hexCount$get, _stitchCount$s$key;
			hexCount.set(s.color, ((_hexCount$get = hexCount.get(s.color)) !== null && _hexCount$get !== void 0 ? _hexCount$get : 0) + 1);
			stitchCount[s.key] = ((_stitchCount$s$key = stitchCount[s.key]) !== null && _stitchCount$s$key !== void 0 ? _stitchCount$s$key : 0) + 1;
		}
	}
	const usage = [...hexCount.entries()].map(([hex, count]) => ({
		hex,
		count
	})).sort((a, b) => b.count - a.count);
	return {
		rounds,
		stitches,
		errors,
		warns,
		usage,
		stitchCount,
		totalRounds: rounds
	};
}
/** 估算用线克数：以短针 4 股牛奶棉粗线为基准，每针约 0.11g（长针等按 loops 放大）。 */
function estimateGrams(stats) {
	let g = 0;
	for (const [key, count] of Object.entries(stats.stitchCount)) {
		const def = STITCHES[key];
		g += count * .1 * (def ? .65 + .35 * def.loops : 1);
	}
	return Math.round(g);
}
function createBlankPart(idx) {
	return {
		id: "p" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
		name: idx === 0 ? "主体" : `部件${idx + 1}`,
		text: "R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)\nR4: (2X, V)*6 (24)\nR5: (3X, V)*6 (30)",
		flatFrom: null
	};
}
function serializeCrochetDoc(doc) {
	return {
		v: 1,
		kind: "yuzaki-crochet",
		title: doc.title,
		colors: doc.colors,
		parts: doc.parts,
		attaches: doc.attaches && doc.attaches.length ? doc.attaches : void 0,
		notes: doc.notes,
		hook: doc.hook,
		yarnSpec: doc.yarnSpec
	};
}
function deserializeCrochetDoc(json) {
	if (!json || typeof json !== "object") return { error: "文件内容不是有效的工程文件" };
	const o = json;
	if (o.kind !== "yuzaki-crochet" || !Array.isArray(o.parts)) return { error: "这不是玉琦钩织工作台导出的 .json 工程文件" };
	const parts = o.parts.filter((p) => p && typeof p === "object").map((p, i) => ({
		id: typeof p.id === "string" ? p.id : "p" + i,
		name: typeof p.name === "string" ? p.name : `部件${i + 1}`,
		text: typeof p.text === "string" ? p.text : "",
		flatFrom: typeof p.flatFrom === "number" ? p.flatFrom : null
	}));
	if (!parts.length) return { error: "工程文件里没有部件" };
	const colors = Array.isArray(o.colors) && o.colors.length ? o.colors.filter((c) => c && typeof c.hex === "string").map((c) => {
		var _c$name;
		return {
			name: String((_c$name = c.name) !== null && _c$name !== void 0 ? _c$name : ""),
			hex: c.hex
		};
	}) : DEFAULT_COLORS;
	const partIds = new Set(parts.map((p) => p.id));
	const validPlaces = /* @__PURE__ */ new Set([
		"top",
		"bottom",
		"front",
		"back",
		"side-l",
		"side-r",
		"cover"
	]);
	const attaches = Array.isArray(o.attaches) ? o.attaches.filter((a) => a && typeof a === "object" && partIds.has(a.partId) && partIds.has(a.toPartId) && validPlaces.has(a.place) && typeof a.toRound === "number").map((a) => ({
		partId: a.partId,
		toPartId: a.toPartId,
		toRound: Math.max(1, Math.round(a.toRound)),
		place: a.place,
		dx: typeof a.dx === "number" ? a.dx : void 0,
		dy: typeof a.dy === "number" ? a.dy : void 0,
		dz: typeof a.dz === "number" ? a.dz : void 0,
		label: typeof a.label === "string" ? a.label : void 0
	})) : [];
	return { doc: {
		title: typeof o.title === "string" ? o.title : "未命名作品",
		colors,
		parts,
		attaches: attaches.length ? attaches : void 0,
		notes: typeof o.notes === "string" ? o.notes : void 0,
		hook: typeof o.hook === "string" ? o.hook : void 0,
		yarnSpec: typeof o.yarnSpec === "string" ? o.yarnSpec : void 0
	} };
}
/** 把一圈的针目重新写成文本（压缩连续相同针法为 6X / 3(X,V) 形式，保持可读）。 */
function roundToText(round) {
	const tokens = [];
	for (const s of round.stitches) {
		const t = STITCHES[s.key].symbol + (s.colorName ? `[${s.colorName}]` : "");
		if (tokens.length && tokens[tokens.length - 1] === t) continue;
		tokens.push(t);
	}
	const parts = [];
	let i = 0;
	while (i < tokens.length) {
		let j = i;
		while (j < tokens.length && tokens[j] === tokens[i]) j++;
		const n = j - i;
		parts.push(n > 1 ? `${n}${tokens[i]}` : tokens[i]);
		i = j;
	}
	return parts.join(", ");
}
function exportPatternText(doc, analyses) {
	const out = [];
	out.push(`# ${doc.title}`);
	if (doc.hook || doc.yarnSpec) out.push([doc.hook && `钩针 ${doc.hook}`, doc.yarnSpec && `线材 ${doc.yarnSpec}`].filter(Boolean).join(" · "));
	out.push("");
	for (const a of analyses) {
		out.push(`## ${a.part.name}`);
		for (const r of a.parsed.rounds) {
			const flat = r.flat ? "（片钩）" : "";
			out.push(`R${r.n}: ${r.raw} (${r.total})${flat}`);
		}
		out.push("");
	}
	if (doc.notes) {
		out.push("## 备注");
		out.push(doc.notes);
		out.push("");
	}
	return out.join("\n");
}
// src/crochet/engine/steps.ts
/**
* 跟练步骤展开：把任意图解（含括号重复）展开成一针一针的线性步骤 + 每圈开工提示。
* 零基础用户只需要关心"当前这一针"。
*/
var steps_exports = /* @__PURE__ */ __exportAll({
	describeStep: () => describeStep,
	expandSteps: () => expandSteps,
	roundIntro: () => roundIntro,
	roundLegend: () => roundLegend,
	stepToTextRange: () => stepToTextRange
});
function expandSteps(parsed) {
	const steps = [];
	const seen = /* @__PURE__ */ new Set();
	let counter = 0;
	const sorted = [...parsed.rounds].sort((a, b) => a.n - b.n);
	for (const r of sorted) {
		const total = r.stitches.length;
		r.stitches.forEach((s, idx) => {
			const isNew = !seen.has(s.key);
			if (isNew) seen.add(s.key);
			steps.push({
				stepIndex: counter++,
				round: r.n,
				index: idx,
				key: s.key,
				color: s.color,
				colorName: s.colorName,
				targetStart: s.targetStart,
				targetEnd: s.targetEnd,
				sourceRound: s.targetStart >= 0 ? r.n - 1 : null,
				sourceLabel: s.sourceLabel,
				repeat: s.repeat,
				roundTotal: total,
				isRoundStart: idx === 0,
				isRoundEnd: idx === total - 1,
				isNewStitch: isNew,
				flat: r.flat
			});
		});
	}
	return steps;
}
/** 每圈开工提示：起针教学 / 立针 / 引拔结圈 / 翻面。 */
function roundIntro(parsed, round) {
	const r = parsed.byRound[round];
	const prev = parsed.byRound[round - 1];
	const hints = [];
	if (!r) return {
		round,
		hints: [],
		startKind: "continue"
	};
	const first = r.stitches[0];
	const allChain = r.stitches.every((s) => s.key === "CH");
	const hasChain = (first === null || first === void 0 ? void 0 : first.key) === "CH";
	if (round === 1 || !prev) {
		if (allChain) {
			hints.push(`锁针起针：先钩 ${r.total} 个锁针（CH），再翻到背面从倒数第 2 个锁针开始钩`);
			if (r.flat) hints.push("这是片钩的第 1 行，每行结束要翻面");
			return {
				round,
				hints,
				startKind: "chain-start"
			};
		}
		if (hasChain) {
			hints.push(`锁针起针：先钩 ${r.stitches.filter((s) => s.key === "CH").length} 个锁针打底`);
			return {
				round,
				hints,
				startKind: "chain-start"
			};
		}
		if (r.flat) {
			hints.push("片钩：先钩锁针起针，再按本行针目钩");
			return {
				round,
				hints,
				startKind: "chain-start"
			};
		}
		hints.push(`环形起针（魔术圈）：在手指上的线圈里钩 ${r.total} 针，钩完拉紧线头收成小圈`);
		hints.push("小提示：环起比锁针起针更不容易留洞，新手推荐先看针法卡里的「魔术圈」演示");
		return {
			round,
			hints,
			startKind: "magic-ring"
		};
	}
	if (r.flat) {
		if (hasChain) {
			hints.push(`翻面片钩：先钩 ${r.stitches.filter((s) => s.key === "CH").length} 个锁针作为起立针`);
			return {
				round,
				hints,
				startKind: "chain-turn"
			};
		}
		if (prev.flat) {
			hints.push("翻面：把织片翻到背面，准备钩这一行");
			return {
				round,
				hints,
				startKind: "turn"
			};
		}
	}
	if (hasChain && prev && !prev.flat) {
		hints.push(`先钩 ${r.stitches.filter((s) => s.key === "CH").length} 个锁针作为起立针，再继续钩`);
		return {
			round,
			hints,
			startKind: "chain-turn"
		};
	}
	if (prev.total !== prev.stitches.length) {}
	return {
		round,
		hints,
		startKind: "continue"
	};
}
/** 把一针的目标描述成零基础能懂的话 */
function describeStep(step) {
	const def = STITCHES[step.key];
	const title = `${def.symbol} ${def.zh}`;
	const lines = [];
	const prevRound = step.sourceRound;
	if (step.key === "CH") {
		lines.push("绕线拉出，形成一个小辫子（锁针）");
		return {
			title,
			lines
		};
	}
	if (prevRound === null || step.targetStart < 0) lines.push(step.round === 1 ? "在起针的线圈里入针" : "在第一圈的锁针里入针");
	else if (step.targetStart === step.targetEnd) lines.push(`插入上一圈（第 ${prevRound} 圈）的第 ${step.targetStart + 1} 针——从针目上方的两条辫子下面穿过去`);
	else lines.push(`依次插入上一圈的 ${step.targetStart + 1}～${step.targetEnd + 1} 针（共 ${step.targetEnd - step.targetStart + 1} 针）`);
	if (step.key === "V") lines.push("同一个针孔里钩 2 个短针：先正常钩 1 个短针，再在同一个针孔里再钩 1 个短针");
	else if (step.key === "W") lines.push("同一个针孔里钩 3 个短针");
	else if (step.key === "A") lines.push("两针并一针：在第 1 针里拉出线圈不完成，在第 2 针里再拉出线圈，最后绕线一次收掉 3 个线圈");
	else if (step.key === "M") lines.push("三针并一针：三针各拉出一个线圈，最后绕线一次收掉 4 个线圈");
	else if (step.key === "T") lines.push("钩针先绕线，入针拉出线圈（钩针上 3 个线圈），绕线一次收掉全部 3 个线圈");
	else if (step.key === "F") lines.push("钩针先绕线，入针拉出线圈（钩针上 3 个线圈），绕线收掉 2 个，再绕线收掉剩下 2 个");
	else if (step.key === "E") lines.push("钩针绕两次线，入针拉出后分三次收掉线圈");
	else if (step.key === "SS") lines.push("入针，绕线拉出，直接穿过钩针上原有的线圈（不绕线收针）");
	else if (step.key === "PUFF" || step.key === "BOB" || step.key === "POP") lines.push("同一个针孔里反复绕线拉出几次长线圈，最后一次绕线收掉全部线圈，形成一个立体小鼓包");
	else lines.push("正常钩 1 个短针：入针、绕线拉出（钩针上 2 个线圈）、绕线一次收掉这 2 个线圈");
	return {
		title,
		lines
	};
}
/** 从文本里找到当前步骤所在的圈/列，用于编辑器高亮 */
function stepToTextRange(parsed, round, index) {
	const r = parsed.byRound[round];
	if (!r) return null;
	const s = r.stitches[index];
	if (!s) return null;
	return {
		line: r.line - 1,
		col: s.col,
		length: 1
	};
}
/** 某圈里每种针法的说明（图例用） */
function roundLegend(r) {
	var _map$get;
	const map = /* @__PURE__ */ new Map();
	for (const s of r.stitches) map.set(s.key, ((_map$get = map.get(s.key)) !== null && _map$get !== void 0 ? _map$get : 0) + 1);
	return [...map.entries()].map(([key, count]) => ({
		key,
		count
	}));
}
// src/crochet/engine/tutorial.ts
var tutorial_exports = /* @__PURE__ */ __exportAll({
	COUNT_ERRORS: () => COUNT_ERRORS,
	START_GUIDES: () => START_GUIDES,
	TUTORIALS: () => TUTORIALS,
	loopStateCaption: () => loopStateCaption
});
var TUTORIALS = {
	X: {
		key: "X",
		steps: [
			"钩针穿过针目上方的两条辫子（入针）",
			"钩针绕线，把线拉出来——钩针上现在有 2 个线圈",
			"再绕线一次，一次拉过这 2 个线圈——完成 1 个短针"
		],
		mistakes: ["只穿了辫子的一条线，钩出来会松垮；要同时穿过两条辫子", "忘记第二次绕线，或者只拉过一个线圈"],
		loopStates: [
			1,
			2,
			1
		]
	},
	V: {
		key: "V",
		steps: [
			"先找到要加针的那一个针孔",
			"在这个针孔里正常钩第 1 个短针",
			"还在同一个针孔里，再钩第 2 个短针——这就是加针，同一个孔出了 2 针"
		],
		mistakes: ["两针钩在了相邻的不同针孔里（变成普通两针短针，针数没增加）", "插得不够深，两针挤在一起钩不出来"],
		loopStates: [
			1,
			2,
			1,
			2,
			1
		]
	},
	A: {
		key: "A",
		steps: [
			"钩针先穿过第 1 针，绕线拉出来（钩针上 2 个线圈），不完成",
			"钩针再穿过第 2 针（相邻的下一针），绕线拉出来（钩针上 3 个线圈）",
			"钩针绕线，一次拉过全部 3 个线圈——两针并成了 1 针"
		],
		mistakes: ["只并了 1 个线圈就收针，会变松变大", "两针穿得不够近，中间留出洞"],
		loopStates: [
			1,
			2,
			3,
			1
		]
	},
	W: {
		key: "W",
		steps: ["在同一个针孔里连续钩 3 个短针", "钩完可以数一下：这个孔里能看到 3 个针目"],
		mistakes: ["三针钩得高低不一，稍微拉紧一点让它们并排"],
		loopStates: [
			1,
			2,
			1,
			2,
			1,
			2,
			1
		]
	},
	M: {
		key: "M",
		steps: [
			"第 1 针：入针绕线拉出，不完成（钩针上 2 个线圈）",
			"第 2 针：入下一针绕线拉出（3 个线圈）",
			"第 3 针：再入下一针绕线拉出（4 个线圈）",
			"绕线，一次拉过全部 4 个线圈——三针并成一针"
		],
		mistakes: ["并针位置错位，把本该分开的针并到了一起"],
		loopStates: [
			1,
			2,
			3,
			4,
			1
		]
	},
	T: {
		key: "T",
		steps: [
			"钩针先绕线一次",
			"入针，绕线拉出——钩针上 3 个线圈",
			"绕线，一次拉过全部 3 个线圈——完成 1 个中长针"
		],
		mistakes: ["忘了开头先绕线", "分两次收针（那是长针的做法）"],
		loopStates: [
			2,
			3,
			1
		]
	},
	F: {
		key: "F",
		steps: [
			"钩针先绕线一次",
			"入针，绕线拉出——钩针上 3 个线圈",
			"绕线，拉过前 2 个线圈（剩 2 个）",
			"再绕线，拉过剩下 2 个线圈——完成 1 个长针"
		],
		mistakes: ["漏掉第二次绕线", "起立针不够高，长针会歪（起立针通常要钩 2~3 个锁针）"],
		loopStates: [
			2,
			3,
			2,
			1
		]
	},
	E: {
		key: "E",
		steps: [
			"钩针绕两次线",
			"入针，绕线拉出——钩针上 4 个线圈",
			"绕线，拉过前 2 个线圈",
			"再绕线拉过 2 个线圈",
			"绕线拉过最后 2 个线圈——完成 1 个长长针"
		],
		mistakes: ["绕线次数不对（长长针要绕两次）"],
		loopStates: [
			3,
			4,
			3,
			2,
			1
		]
	},
	SS: {
		key: "SS",
		steps: ["入针，绕线拉出", "直接让拉出的线圈穿过钩针上原有的线圈——完成 1 个引拔针"],
		mistakes: ["把它当成短针去收针，会多绕一次线导致针目变大"],
		loopStates: [
			1,
			2,
			1
		]
	},
	CH: {
		key: "CH",
		steps: ["钩针绕线", "把线从钩针上的线圈里拉出来——完成 1 个锁针，像一个小辫子"],
		mistakes: ["拉得太紧，后面入针找不到辫子；松一点，能轻松穿过钩针"],
		loopStates: [
			1,
			2,
			1
		]
	},
	PUFF: {
		key: "PUFF",
		steps: [
			"在同一针孔里：绕线入针拉出几圈长线圈（通常 4~5 次），每次都拉高",
			"最后一次绕线，一次拉过全部线圈",
			"再钩 1 个锁针锁住——形成一个鼓鼓的小泡芙"
		],
		mistakes: ["线圈拉得高低不齐", "忘了最后锁针，泡芙会散开"],
		loopStates: [1, 2]
	},
	POP: {
		key: "POP",
		steps: [
			"在同一个针孔里钩 4~5 个完整长针",
			"插回第 1 个长针的顶部，绕线拉出穿过所有线圈收拢",
			"形成一个小球，可以把它顶到正面"
		],
		mistakes: ["长针数量不一致导致大小不一"],
		loopStates: [1, 2]
	},
	BOB: {
		key: "BOB",
		steps: ["在同一个针孔里钩 3~4 个未完成长针（每个都是绕线入针拉出、再绕线拉过前 2 个线圈就停）", "最后一次绕线，一次拉过全部线圈——形成枣形"],
		mistakes: ["把未完成长针做成了完整长针", "线圈拉得太长"],
		loopStates: [1, 2]
	}
};
var START_GUIDES = {
	"magic-ring": {
		id: "magic-ring",
		title: "环形起针（魔术圈）",
		steps: [
			"把线在两根手指上绕一圈，交叉处捏住，形成一个圆环",
			"钩针穿进圆环，勾线拉出 1 个线圈",
			"钩 1 个锁针固定（环起第一圈有起立针时按图解钩）",
			"钩针穿过圆环，按图解正常钩针：钩针上的线包括圆环和线尾",
			"钩完本圈所有针后，拉紧线头，把中心的孔收紧成一个小圈",
			"与第 1 针的顶部引拔连接，第 1 圈完成"
		],
		tip: "环起能让起针处没有洞，是玩偶头、身体最常用的起法。拉线头时要一边拉一边整理线圈。"
	},
	"chain-start": {
		id: "chain-start",
		title: "锁针起针",
		steps: [
			"先在线上打一个活结，套在钩针上",
			"钩针绕线，从活结线圈里拉出来——这是第 1 个锁针",
			"按图解要求的针数继续钩锁针（每个锁针都是\"绕线拉出\"）",
			"钩够后，按图解从指定位置开始入针（通常是倒数第 2 个锁针，或从第 1 个锁针绕到背面）"
		],
		tip: "锁针不要钩太紧，能轻松让钩针穿过辫子中心最好。"
	},
	"chain-turn": {
		id: "chain-turn",
		title: "翻面片钩与起立针",
		steps: [
			"把织片翻到背面（翻面）",
			"按图解钩对应数量的锁针作为\"起立针\"（高度相当于这一行的针法）",
			"起立针不算一针，它只是把线带到合适高度",
			"从下一针开始按图解入针"
		],
		tip: "片钩每一行结束都要翻面，钩出来是薄的平面作品（杯垫、贴花）。"
	},
	turn: {
		id: "turn",
		title: "翻面",
		steps: [
			"把织片翻到背面",
			"按图解钩起立针（如果有）",
			"开始钩下一行"
		],
		tip: "翻面时不要扭转织片，保持同一边"
	}
};
/** 常见错误诊断：用户自检发现针数不对时展示 */
var COUNT_ERRORS = [
	"钩到一半发现某一针钩重了：拆到数错的那一针重新钩（拆的时候钩针别抽出来，线拉回来即可）",
	"加针和减针写的位置没对上：加针 V 看起来是\"两针\"，但它只占上一圈的 1 个针孔——数针时以本圈顶部辫子为准",
	"锁针起立针被当成了 1 针：大多数图解里起立针不计入针数",
	"上一圈引拔针接错了针目：引拔要接在第 1 针的顶部辫子上",
	"怀疑漏了一针：从头数本圈，每 5 针做个记号，或者用屏上计数器边钩边点"
];
/** 生成简单的步骤插图 SVG 描述（给 StitchCard 画线圈图用） */
function loopStateCaption(n) {
	var _map$n;
	return (_map$n = {
		0: "钩针空",
		1: "1 个线圈在钩针上",
		2: "2 个线圈",
		3: "3 个线圈",
		4: "4 个线圈",
		5: "5 个线圈"
	}[n]) !== null && _map$n !== void 0 ? _map$n : `${n} 个线圈`;
}
// src/crochet/engine/geometry3d.ts
var geometry3d_exports = /* @__PURE__ */ __exportAll({
	buildPartGeometry: () => buildPartGeometry,
	clamp: () => clamp,
	computeRingMetrics: () => computeRingMetrics,
	partExtent: () => partExtent,
	stitchId: () => stitchId
});
var TAU = Math.PI * 2;
var ROUND_H_BASE = .8;
var ROW_GAP = .92;
function stitchId(round, index) {
	return `${round}-${index}`;
}
function clamp(v, lo, hi) {
	return Math.max(lo, Math.min(hi, v));
}
/** 计算每一圈的截面指标（局部坐标：第 1 圈在顶部 y≈0，向下递减）。 */
function computeRingMetrics(rounds, opt = {}) {
	var _opt$stitchSpacing, _opt$roundHeight;
	const spacing = (_opt$stitchSpacing = opt.stitchSpacing) !== null && _opt$stitchSpacing !== void 0 ? _opt$stitchSpacing : 1;
	const rh = (_opt$roundHeight = opt.roundHeight) !== null && _opt$roundHeight !== void 0 ? _opt$roundHeight : ROUND_H_BASE;
	const sorted = [...rounds].sort((a, b) => a.n - b.n);
	const out = /* @__PURE__ */ new Map();
	let flatFactor = 1;
	if (!sorted.some((r) => r.flat) && sorted.length > 1) {
		const totals = sorted.map((r) => r.stitches.length);
		let mono = true;
		for (let i = 1; i < totals.length; i++) if (totals[i] < totals[i - 1]) {
			mono = false;
			break;
		}
		if (mono && totals[totals.length - 1] > totals[0]) flatFactor = .28;
	}
	const rawRx = /* @__PURE__ */ new Map();
	const hMap = /* @__PURE__ */ new Map();
	let y = 0;
	let flatIdx = 0;
	for (const r of sorted) {
		const n = r.stitches.length;
		if (r.flat) {
			const len = Math.max(2, n) * spacing;
			const h = rh * .8;
			out.set(r.n, {
				n,
				rx: len / 2,
				rz: .15,
				y: 0,
				z: -flatIdx * ROW_GAP * spacing,
				h,
				flat: true
			});
			flatIdx++;
			continue;
		}
		rawRx.set(r.n, Math.max(1, n) * spacing / (2 * Math.PI));
		const loopsAvg = n > 0 ? r.stitches.reduce((s, x) => s + STITCHES[x.key].loops, 0) / n : 1;
		hMap.set(r.n, rh * (.8 + .2 * loopsAvg) * flatFactor);
	}
	const ringKeys = sorted.filter((r) => !r.flat).map((r) => r.n);
	const smoothSigma = Math.max(.5, 1.3 / Math.sqrt(spacing));
	for (let i = 0; i < ringKeys.length; i++) {
		const k = ringKeys[i];
		const R = Math.ceil(smoothSigma * 3);
		let s = 0;
		let ws = 0;
		for (let d = -R; d <= R; d++) {
			const j = Math.min(ringKeys.length - 1, Math.max(0, i + d));
			const w = Math.exp(-(d * d) / (2 * smoothSigma * smoothSigma));
			s += rawRx.get(ringKeys[j]) * w;
			ws += w;
		}
		const rx = s / ws;
		const h = hMap.get(k);
		out.set(k, {
			n: sorted.find((r) => r.n === k).stitches.length,
			rx,
			rz: rx,
			y: y - h / 2,
			z: 0,
			h,
			flat: false
		});
		y -= h;
	}
	return out;
}
/** 每圈的主色：取该圈出现最多的颜色（内芯 / 封顶用） */
function dominantColor(r) {
	var _m$get;
	if (!r.stitches.length) return "#E3C27A";
	const m = /* @__PURE__ */ new Map();
	for (const s of r.stitches) m.set(s.color, ((_m$get = m.get(s.color)) !== null && _m$get !== void 0 ? _m$get : 0) + 1);
	let best = r.stitches[0].color;
	let bc = 0;
	for (const [c, k] of m) if (k > bc) {
		bc = k;
		best = c;
	}
	return best;
}
function buildPartGeometry(parsed, opt = {}) {
	var _opt$stitchSpacing2, _opt$scale, _opt$offset;
	const spacing = (_opt$stitchSpacing2 = opt.stitchSpacing) !== null && _opt$stitchSpacing2 !== void 0 ? _opt$stitchSpacing2 : 1;
	const scale = (_opt$scale = opt.scale) !== null && _opt$scale !== void 0 ? _opt$scale : 1;
	const offset = (_opt$offset = opt.offset) !== null && _opt$offset !== void 0 ? _opt$offset : {
		x: 0,
		y: 0,
		z: 0
	};
	const metrics = computeRingMetrics(parsed.rounds, opt);
	const sorted = [...parsed.rounds].sort((a, b) => a.n - b.n);
	const tubes = [];
	const core = [];
	const caps = [];
	const slabs = [];
	const holes = /* @__PURE__ */ new Map();
	const tops = /* @__PURE__ */ new Map();
	let minY = 1e400;
	let maxY = -1e400;
	let maxR = 0;
	const tubeRadius = .4 * spacing * scale;
	const P = (x, y, z) => ({
		x: offset.x + x * scale,
		y: offset.y + y * scale,
		z: offset.z + z * scale
	});
	const ringRadius = (m) => m.flat ? m.rx : Math.max(m.rx, m.rz);
	const track = (p) => {
		minY = Math.min(minY, p.y);
		maxY = Math.max(maxY, p.y);
		maxR = Math.max(maxR, Math.hypot(p.x - offset.x, p.z - offset.z));
	};
	if (sorted.some((r) => r.flat)) {
		let prevM;
		let rowIdx = 0;
		for (const r of sorted) {
			var _opt$roundHeight2;
			const n = r.stitches.length;
			if (!n) continue;
			const m = {
				n,
				rx: Math.max(2, n) * spacing / 2,
				rz: .15,
				y: 0,
				z: -rowIdx * ROW_GAP * spacing,
				h: ((_opt$roundHeight2 = opt.roundHeight) !== null && _opt$roundHeight2 !== void 0 ? _opt$roundHeight2 : ROUND_H_BASE) * .8,
				flat: true
			};
			rowIdx++;
			let i0 = 0;
			while (i0 < n) {
				let j = i0;
				while (j + 1 < n && r.stitches[j + 1].color === r.stitches[i0].color) j++;
				const runLen = j - i0 + 1;
				const cx = ((i0 + j) / 2 - (n - 1) / 2) * spacing;
				slabs.push({
					x: offset.x + cx * scale,
					y: offset.y + .04 * scale,
					z: offset.z + m.z * scale,
					w: runLen * spacing * scale * 1.02,
					d: ROW_GAP * spacing * scale * .96,
					h: .32 * scale,
					color: r.stitches[i0].color
				});
				i0 = j + 1;
			}
			for (let i = 0; i < n; i++) {
				const s = r.stitches[i];
				const def = STITCHES[s.key];
				const x = (i - (n - 1) / 2) * spacing;
				const crest = P(x, .46 + (def.loops - 1) * .16, m.z);
				let aA;
				let aB;
				if (prevM) {
					const nPrev = prevM.n;
					const tS = clamp(s.targetStart >= 0 ? s.targetStart : i, 0, nPrev - 1);
					const tE = clamp(s.targetEnd >= 0 ? s.targetEnd : tS, 0, nPrev - 1);
					const xS = (tS - (nPrev - 1) / 2) * spacing;
					const xE = (tE - (nPrev - 1) / 2) * spacing;
					const anchorZ = prevM.z + ROW_GAP * spacing * .38;
					aA = P(xS, .05, anchorZ);
					aB = def.consumes > 1 ? P(xE, .05, anchorZ) : { ...aA };
				} else {
					aA = P(x, .03, m.z + ROW_GAP * spacing * .45);
					aB = { ...aA };
				}
				const midY = offset.y + .3 * scale;
				const sA = {
					x: (aA.x + crest.x) / 2 - .24 * spacing * scale,
					y: midY,
					z: (aA.z + crest.z) / 2
				};
				const sB = {
					x: (aB.x + crest.x) / 2 + .24 * spacing * scale,
					y: midY,
					z: (aB.z + crest.z) / 2
				};
				const points = [
					aA,
					sA,
					crest,
					sB,
					aB
				];
				tubes.push({
					points,
					radius: tubeRadius,
					color: s.color,
					round: r.n,
					index: i,
					key: s.key
				});
				const id = stitchId(r.n, i);
				holes.set(id, aA);
				tops.set(id, crest);
				for (const p of points) track(p);
			}
			prevM = m;
		}
		for (const sl of slabs) {
			maxR = Math.max(maxR, Math.hypot(sl.x - offset.x, sl.z - offset.z) + sl.w / 2);
			minY = Math.min(minY, sl.y - sl.h / 2);
			maxY = Math.max(maxY, sl.y + sl.h / 2);
		}
	} else {
		let prevM;
		for (const r of sorted) {
			const m = metrics.get(r.n);
			const n = r.stitches.length;
			if (!m || !n) continue;
			if (n >= 3) {
				const rr = Math.max(.06, ringRadius(m) - tubeRadius * .5) * scale;
				core.push({
					rTop: rr,
					rBottom: rr,
					y: offset.y + m.y * scale,
					h: m.h * scale * 1.04,
					color: dominantColor(r)
				});
			}
			for (let i = 0; i < n; i++) {
				const s = r.stitches[i];
				const def = STITCHES[s.key];
				const a = i / n * TAU;
				const crestR = ringRadius(m) + .3;
				const lift = def.loops > 1 ? (def.loops - 1) * .16 : 0;
				const crest = P(Math.cos(a) * crestR, m.y + m.h * .16 + lift, Math.sin(a) * crestR * (m.rz / Math.max(.001, m.rx)));
				let aA;
				let aB;
				if (prevM) {
					const nPrev = prevM.n;
					const tS = clamp(s.targetStart >= 0 ? s.targetStart : i, 0, nPrev - 1);
					const tE = clamp(s.targetEnd >= 0 ? s.targetEnd : tS, 0, nPrev - 1);
					const angS = tS / nPrev * TAU;
					const angE = tE / nPrev * TAU;
					const anchorR = ringRadius(prevM) - .12;
					const anchorY = prevM.y - prevM.h * .3;
					const zs = prevM.flat ? prevM.rz / Math.max(.001, prevM.rx) : 1;
					aA = P(Math.cos(angS) * anchorR, anchorY, Math.sin(angS) * anchorR * zs);
					aB = def.consumes > 1 ? P(Math.cos(angE) * anchorR, anchorY, Math.sin(angE) * anchorR * zs) : { ...aA };
				} else {
					aA = P(Math.cos(a) * .1, m.y + m.h * .46, Math.sin(a) * .1);
					aB = { ...aA };
				}
				const tx = -Math.sin(a);
				const tz = Math.cos(a);
				const spread = .24 * spacing * scale;
				const midAx = (aA.x + crest.x) / 2;
				const midAy = (aA.y + crest.y) / 2 + .04 * scale;
				const midAz = (aA.z + crest.z) / 2;
				const midBx = (aB.x + crest.x) / 2;
				const midBy = (aB.y + crest.y) / 2 + .04 * scale;
				const midBz = (aB.z + crest.z) / 2;
				const sA = {
					x: midAx + tx * spread,
					y: midAy,
					z: midAz + tz * spread
				};
				const sB = {
					x: midBx - tx * spread,
					y: midBy,
					z: midBz - tz * spread
				};
				const points = [
					aA,
					sA,
					crest,
					sB,
					aB
				];
				tubes.push({
					points,
					radius: tubeRadius,
					color: s.color,
					round: r.n,
					index: i,
					key: s.key
				});
				const id = stitchId(r.n, i);
				holes.set(id, aA);
				tops.set(id, crest);
				for (const p of points) track(p);
			}
			prevM = m;
		}
		if (sorted.length) {
			const rings = sorted.filter((r) => !r.flat);
			if (rings.length) {
				const first = rings[0];
				const fm = metrics.get(first.n);
				if (fm && fm.n > 0) caps.push({
					y: offset.y + (fm.y + fm.h * .42) * scale,
					r: Math.max(.3, fm.rx * 1.12) * scale,
					up: true,
					squash: .62,
					color: dominantColor(first)
				});
				const last = rings[rings.length - 1];
				const lm = metrics.get(last.n);
				if (lm && lm.n > 0) caps.push({
					y: offset.y + (lm.y - lm.h * .42) * scale,
					r: Math.max(.3, lm.rx * 1.12) * scale,
					up: false,
					squash: .55,
					color: dominantColor(last)
				});
			}
		}
	}
	if (!isFinite(minY)) {
		minY = 0;
		maxY = 1;
	}
	const cy = (minY + maxY) / 2;
	return {
		tubes,
		core,
		caps,
		slabs,
		holes,
		tops,
		bounds: {
			minY,
			maxY,
			radius: Math.max(.5, maxR),
			cx: offset.x,
			cy,
			cz: offset.z
		}
	};
}
/** 部件在局部坐标里的高度与最大半径（摆位与取景用） */
function partExtent(parsed, opt = {}) {
	var _opt$scale2;
	const metrics = computeRingMetrics(parsed.rounds, opt);
	let minY = 1e400;
	let maxY = -1e400;
	let maxR = 0;
	for (const m of metrics.values()) {
		if (m.flat) {
			minY = Math.min(minY, 0);
			maxY = Math.max(maxY, .8);
			maxR = Math.max(maxR, m.rx, Math.abs(m.z));
			continue;
		}
		minY = Math.min(minY, m.y - m.h / 2);
		maxY = Math.max(maxY, m.y + m.h / 2);
		maxR = Math.max(maxR, m.rx);
	}
	if (!isFinite(minY)) {
		minY = 0;
		maxY = 1;
	}
	const scale = (_opt$scale2 = opt.scale) !== null && _opt$scale2 !== void 0 ? _opt$scale2 : 1;
	return {
		height: (maxY - minY) * scale,
		radius: maxR * scale,
		top: maxY * scale,
		bottom: minY * scale
	};
}
// src/crochet/engine/attach.ts
var attach_exports = /* @__PURE__ */ __exportAll({
	attachPlace: () => attachPlace,
	computePlacements: () => computePlacements,
	describeAttach: () => describeAttach,
	placeLabel: () => placeLabel
});
var PLACE_ZH = {
	top: "顶部",
	bottom: "底部",
	front: "正面",
	back: "背面",
	"side-l": "左侧",
	"side-r": "右侧",
	cover: "外侧"
};
function placeLabel(place) {
	var _PLACE_ZH$place;
	return (_PLACE_ZH$place = PLACE_ZH[place]) !== null && _PLACE_ZH$place !== void 0 ? _PLACE_ZH$place : place;
}
function attachPlace(attaches, partId) {
	return attaches === null || attaches === void 0 ? void 0 : attaches.find((a) => a.partId === partId);
}
/** 由起止圈号与方位生成一句人话 */
function describeAttach(a, parts) {
	var _parts$find$name, _parts$find, _parts$find$name2, _parts$find2;
	const toName = (_parts$find$name = (_parts$find = parts.find((p) => p.id === a.toPartId)) === null || _parts$find === void 0 ? void 0 : _parts$find.name) !== null && _parts$find$name !== void 0 ? _parts$find$name : a.toPartId;
	return `${(_parts$find$name2 = (_parts$find2 = parts.find((p) => p.id === a.partId)) === null || _parts$find2 === void 0 ? void 0 : _parts$find2.name) !== null && _parts$find$name2 !== void 0 ? _parts$find$name2 : a.partId} 接在「${toName}」第 ${a.toRound} 圈的${PLACE_ZH[a.place]}`;
}
function partMaxRadius(metrics) {
	let r = 0;
	for (const m of metrics.values()) r = Math.max(r, m.rx, Math.abs(m.z) + .5);
	return Math.max(.4, r);
}
/**
* 由 attach 关系链计算每个部件的摆放偏移。
* 没有 attach 的「根部件」放在原点；多个根部件横向排开互不重叠。
*/
function computePlacements(parts, attaches, scaleOf = () => 1) {
	const out = /* @__PURE__ */ new Map();
	const byId = new Map(parts.map((p) => [p.id, p]));
	const indexOf = new Map(parts.map((p, i) => [p.id, i]));
	const metricsCache = /* @__PURE__ */ new Map();
	const getMetrics = (id) => {
		if (!metricsCache.has(id)) metricsCache.set(id, computeRingMetrics(byId.get(id).parsed.rounds));
		return metricsCache.get(id);
	};
	const attachByPart = /* @__PURE__ */ new Map();
	for (const a of attaches !== null && attaches !== void 0 ? attaches : []) attachByPart.set(a.partId, a);
	const attachedIds = new Set((attaches !== null && attaches !== void 0 ? attaches : []).map((a) => a.partId));
	const rootOffsets = /* @__PURE__ */ new Map();
	const roots = parts.filter((p) => !attachedIds.has(p.id));
	if (roots.length <= 1) {
		if (roots[0]) rootOffsets.set(roots[0].id, {
			x: 0,
			y: 0,
			z: 0
		});
	} else {
		const ext = roots.map((p) => {
			const s = scaleOf(indexOf.get(p.id));
			return {
				id: p.id,
				r: Math.max(.6, partMaxRadius(getMetrics(p.id)) * s)
			};
		});
		let x = -(ext.reduce((sum, e) => sum + e.r * 2, 0) + (ext.length - 1) * 1.2) / 2;
		for (const e of ext) {
			rootOffsets.set(e.id, {
				x: x + e.r,
				y: 0,
				z: 0
			});
			x += e.r * 2 + 1.2;
		}
	}
	const resolving = /* @__PURE__ */ new Set();
	const resolve = (id) => {
		var _firstM$rx, _att$dx, _att$dy, _att$dz;
		const cached = out.get(id);
		if (cached) return cached;
		if (!byId.get(id)) return { offset: {
			x: 0,
			y: 0,
			z: 0
		} };
		const att = attachByPart.get(id);
		if (!att || !byId.has(att.toPartId) || att.toPartId === id || resolving.has(id)) {
			var _rootOffsets$get;
			const placement = { offset: (_rootOffsets$get = rootOffsets.get(id)) !== null && _rootOffsets$get !== void 0 ? _rootOffsets$get : {
				x: 0,
				y: 0,
				z: 0
			} };
			out.set(id, placement);
			return placement;
		}
		resolving.add(id);
		const parent = resolve(att.toPartId);
		const parentMetrics = getMetrics(att.toPartId);
		const parentScale = scaleOf(indexOf.get(att.toPartId));
		const childMetrics = getMetrics(id);
		const childScale = scaleOf(indexOf.get(id));
		let pm = parentMetrics.get(att.toRound);
		if (!pm) {
			let best;
			for (const m of parentMetrics.values()) if (!best || m.y < best.y) best = m;
			pm = best;
		}
		if (!pm) {
			resolving.delete(id);
			const placement = {
				offset: parent.offset,
				attach: att
			};
			out.set(id, placement);
			return placement;
		}
		const ringWorldY = parent.offset.y + pm.y * parentScale;
		const ringR = pm.rx * parentScale;
		const ringH = pm.h * parentScale;
		const firstM = childMetrics.get(Math.min(...childMetrics.keys()));
		const topR = ((_firstM$rx = firstM === null || firstM === void 0 ? void 0 : firstM.rx) !== null && _firstM$rx !== void 0 ? _firstM$rx : .5) * childScale;
		let childMaxR = 0;
		for (const m of childMetrics.values()) childMaxR = Math.max(childMaxR, m.rx, m.flat ? Math.abs(m.z) + .5 : 0);
		childMaxR *= childScale;
		childMaxR = Math.max(childMaxR, topR);
		const firstKey = Math.min(...childMetrics.keys());
		const lastKey = Math.max(...childMetrics.keys());
		const firstRing = childMetrics.get(firstKey);
		const lastRing = childMetrics.get(lastKey);
		const childTopLocal = (firstRing.y + firstRing.h / 2) * childScale;
		const childBottomLocal = (lastRing.y - lastRing.h * .5) * childScale;
		const childCenterLocal = (childTopLocal + childBottomLocal) / 2;
		let offset = {
			x: parent.offset.x,
			y: parent.offset.y,
			z: parent.offset.z
		};
		switch (att.place) {
			case "top": {
				const targetY = ringWorldY + ringH * .42;
				offset = {
					x: parent.offset.x,
					y: targetY - childBottomLocal,
					z: parent.offset.z
				};
				break;
			}
			case "bottom":
				offset = {
					x: parent.offset.x,
					y: ringWorldY - ringH * .42 - childTopLocal,
					z: parent.offset.z
				};
				break;
			case "front":
				offset = {
					x: parent.offset.x,
					y: ringWorldY - childCenterLocal,
					z: parent.offset.z + ringR * .92 + childMaxR * .55
				};
				break;
			case "back":
				offset = {
					x: parent.offset.x,
					y: ringWorldY - childCenterLocal,
					z: parent.offset.z - ringR * .92 - childMaxR * .55
				};
				break;
			case "side-l":
			case "side-r": {
				const dir = att.place === "side-l" ? -1 : 1;
				offset = {
					x: parent.offset.x + dir * (ringR * .88 + childMaxR * .62),
					y: ringWorldY - childCenterLocal,
					z: parent.offset.z
				};
				break;
			}
			case "cover": offset = {
				x: parent.offset.x,
				y: parent.offset.y,
				z: parent.offset.z
			};
		}
		offset = {
			x: offset.x + ((_att$dx = att.dx) !== null && _att$dx !== void 0 ? _att$dx : 0),
			y: offset.y + ((_att$dy = att.dy) !== null && _att$dy !== void 0 ? _att$dy : 0),
			z: offset.z + ((_att$dz = att.dz) !== null && _att$dz !== void 0 ? _att$dz : 0)
		};
		resolving.delete(id);
		const placement = {
			offset,
			attach: att,
			joinPoint: {
				x: parent.offset.x,
				y: ringWorldY,
				z: parent.offset.z
			}
		};
		out.set(id, placement);
		return placement;
	};
	for (const p of parts) resolve(p.id);
	return out;
}
// src/crochet/engine/samples.ts
var samples_exports = /* @__PURE__ */ __exportAll({
	CROCHET_SAMPLES: () => CROCHET_SAMPLES,
	getSample: () => getSample
});
var BALL_TEXT = [
	"// 标准球体：6X 起针，加到 36 针，直钩 3 圈，再对称收针",
	"R1: 6X (6)",
	"R2: 6V (12)",
	"R3: (X, V)*6 (18)",
	"R4: (2X, V)*6 (24)",
	"R5: (3X, V)*6 (30)",
	"R6: (4X, V)*6 (36)",
	"R7: 36X (36)",
	"R8: 36X (36)",
	"R9: 36X (36)",
	"R10: (4X, A)*6 (30)",
	"R11: (3X, A)*6 (24)",
	"R12: (2X, A)*6 (18)",
	"R13: (X, A)*6 (12)",
	"R14: 6A (6)"
].join("\n");
/** 小黄鸭脑袋：后脑勺下半部用浅黄，正面脸用奶黄，最后收口 */
var CROCHET_SAMPLES = [
	{
		id: "coaster",
		name: "奶油杯垫",
		difficulty: "入门",
		minutes: 15,
		blurb: "只会环起和短针就能完成，第一件作品推荐。",
		doc: {
			title: "奶油杯垫",
			colors: [{
				name: "奶黄",
				hex: "#F2C75C"
			}, {
				name: "米白",
				hex: "#F4EBDD"
			}],
			hook: "3.0mm",
			yarnSpec: "4 股牛奶棉",
			parts: [{
				id: "coaster-main",
				name: "杯垫",
				flatFrom: null,
				text: [
					"// 圆片杯垫：每圈加 6 针，片越来越大、越来越平",
					"R1: 6X (6)",
					"R2: 6V (12)",
					"R3: (X, V)*6 (18)",
					"R4: (2X, V)*6 (24)",
					"R5: (3X, V)*6 (30)",
					"R6: (4X, V)*6 (36)",
					"R7: (5X, V)*6 (42)",
					"R8: (6X, V)*6 (48)",
					"R9: 48X[米白] (48)"
				].join("\n")
			}],
			notes: "钩完藏好线头即可。最后一圈用米白线钩出一圈花边，配色可以按喜好换。"
		}
	},
	{
		id: "ball",
		name: "圆圆小球",
		difficulty: "入门",
		minutes: 30,
		blurb: "第一件立体作品：先加针变圆、中间直钩鼓起来、再减针收口。",
		doc: {
			title: "圆圆小球",
			colors: [{
				name: "薄荷",
				hex: "#8FCBB0"
			}, {
				name: "米白",
				hex: "#F4EBDD"
			}],
			hook: "3.0mm",
			yarnSpec: "4 股牛奶棉",
			parts: [{
				id: "ball-main",
				name: "球体",
				flatFrom: null,
				text: BALL_TEXT
			}],
			notes: "钩到 R12 左右塞入填充棉，塞到饱满但不要撑变形。R14 收口后留 15cm 线头，用缝合针穿过最后 6 针拉紧藏线。"
		}
	},
	{
		id: "duck",
		name: "小黄鸭",
		difficulty: "简单",
		minutes: 90,
		blurb: "三个部件：圆身体 + 圆脑袋 + 小嘴巴，练习减针、换色和缝合。",
		doc: {
			title: "小黄鸭",
			colors: [
				{
					name: "奶黄",
					hex: "#F2C75C"
				},
				{
					name: "浅黄",
					hex: "#F7D98B"
				},
				{
					name: "橘红",
					hex: "#E9834F"
				},
				{
					name: "米白",
					hex: "#F4EBDD"
				}
			],
			hook: "2.5mm",
			yarnSpec: "4 股牛奶棉",
			parts: [
				{
					id: "duck-body",
					name: "身体",
					flatFrom: null,
					text: [
						"// 身体：圆滚滚的蛋形，加到 54 针后直钩几圈鼓起来，再对称收口",
						"R1: 6X (6)",
						"R2: 6V (12)",
						"R3: (X, V)*6 (18)",
						"R4: (2X, V)*6 (24)",
						"R5: (3X, V)*6 (30)",
						"R6: (4X, V)*6 (36)",
						"R7: (5X, V)*6 (42)",
						"R8: (6X, V)*6 (48)",
						"R9: 48X (48)",
						"R10: 48X (48)",
						"R11: 48X (48)",
						"R12: 48X (48)",
						"R13: (7X, V)*6 (54)",
						"R14: 54X (54)",
						"R15: 54X (54)",
						"R16: 54X (54)",
						"R17: 54X (54)",
						"R18: 54X (54)",
						"R19: (7X, A)*6 (48)",
						"R20: (6X, A)*6 (42)",
						"R21: (5X, A)*6 (36)",
						"R22: (4X, A)*6 (30)",
						"R23: (3X, A)*6 (24)",
						"R24: (2X, A)*6 (18)",
						"R25: (X, A)*6 (12)",
						"R26: 6A (6)"
					].join("\n")
				},
				{
					id: "duck-head",
					name: "脑袋",
					flatFrom: null,
					text: [
						"// 脑袋：从头顶起针，加到 42 针后直钩 3 圈变圆，再对称减针收口",
						"R1: 6X (6)",
						"R2: 6V (12)",
						"R3: (X, V)*6 (18)",
						"R4: (2X, V)*6 (24)",
						"R5: (3X, V)*6 (30)",
						"R6: (4X, V)*6 (36)",
						"R7: (5X, V)*6 (42)",
						"R8: 42X (42)",
						"R9: 42X (42)",
						"R10: 42X (42)",
						"R11: (5X, A)*6 (36)",
						"R12: (4X, A)*6 (30)",
						"R13: (3X, A)*6 (24)",
						"R14: (2X, A)*6 (18)",
						"R15: (X, A)*6 (12)",
						"R16: 6A (6)"
					].join("\n")
				},
				{
					id: "duck-beak",
					name: "嘴巴",
					flatFrom: null,
					text: [
						"// 小扁嘴：全部用橘红线，钩一个小椭圆片对折",
						"R1: 6X[橘红] (6)",
						"R2: 6V[橘红] (12)",
						"R3: (X[橘红], V[橘红])*6 (18)",
						"R4: 18X[橘红] (18)",
						"R5: 18X[橘红] (18)",
						"R6: (X[橘红], A[橘红])*6 (12)",
						"R7: 6A[橘红] (6)"
					].join("\n")
				}
			],
			attaches: [{
				partId: "duck-head",
				toPartId: "duck-body",
				toRound: 8,
				place: "top",
				dy: -1.15,
				dz: .5
			}, {
				partId: "duck-beak",
				toPartId: "duck-head",
				toRound: 12,
				place: "front",
				dy: -.1,
				dz: -.35
			}],
			notes: "身体 R26 后塞棉、收口；脑袋塞棉后把底部缝在身体顶部（第 8 圈附近），脑袋稍微往前压一点更像小鸭。嘴巴扁扁的，缝在脑袋正面第 12 圈附近。"
		}
	},
	{
		id: "naibao",
		name: "浴巾奶娃",
		difficulty: "进阶",
		minutes: 240,
		blurb: "多部件作品：头身一体 + 两只胳膊 + 两条腿 + 浴巾帽，接近截图里的成品。",
		doc: {
			title: "浴巾奶娃",
			colors: [
				{
					name: "奶黄",
					hex: "#F2C75C"
				},
				{
					name: "浅黄",
					hex: "#F7D98B"
				},
				{
					name: "米白",
					hex: "#F4EBDD"
				},
				{
					name: "浅粉",
					hex: "#F2A7B8"
				}
			],
			hook: "2.5mm",
			yarnSpec: "4 股牛奶棉",
			parts: [
				{
					id: "naibao-body",
					name: "头身",
					flatFrom: null,
					text: [
						"// 头身一体：从头顶开始钩，先钩出圆脑袋，在脖子处收一点，再往下放大成圆滚滚的身体",
						"R1: 6X (6)",
						"R2: 6V (12)",
						"R3: (X, V)*6 (18)",
						"R4: (2X, V)*6 (24)",
						"R5: (3X, V)*6 (30)",
						"R6: (4X, V)*6 (36)",
						"R7: (5X, V)*6 (42)",
						"R8: (6X, V)*6 (48)",
						"R9: (7X, V)*6 (54)",
						"R10: 54X (54)",
						"R11: 54X (54)",
						"R12: 54X (54)",
						"R13: 54X (54)",
						"R14: (7X, A)*6 (48)",
						"R15: (6X, A)*6 (42)",
						"R16: (5X, A)*6 (36)",
						"R17: 36X (36)",
						"R18: (5X, V)*6 (42)",
						"R19: (6X, V)*6 (48)",
						"R20: 48X (48)",
						"R21: 48X (48)",
						"R22: 48X (48)",
						"R23: 48X (48)",
						"R24: 48X (48)",
						"R25: (6X, A)*6 (42)",
						"R26: (5X, A)*6 (36)",
						"R27: (4X, A)*6 (30)",
						"R28: (3X, A)*6 (24)",
						"R29: (2X, A)*6 (18)",
						"R30: (X, A)*6 (12)",
						"R31: 6A (6)"
					].join("\n")
				},
				{
					id: "naibao-arm-l",
					name: "左臂",
					flatFrom: null,
					text: [
						"// 胳膊：从手尖（顶部）起针，钩成小圆柱",
						"R1: 6X[浅黄] (6)",
						"R2: 6V[浅黄] (12)",
						"R3: (X[浅黄], V[浅黄])*6 (18)",
						"R4: 18X[浅黄] (18)",
						"R5: (4X[浅黄], A[浅黄])*3 (15)",
						"R6: 15X[浅黄] (15)",
						"R7: 15X[浅黄] (15)",
						"R8: (3X[浅黄], A[浅黄])*3 (12)",
						"R9: 6A[浅黄] (6)"
					].join("\n")
				},
				{
					id: "naibao-arm-r",
					name: "右臂",
					flatFrom: null,
					text: [
						"// 胳膊：和左臂完全一样，钩两只",
						"R1: 6X[浅黄] (6)",
						"R2: 6V[浅黄] (12)",
						"R3: (X[浅黄], V[浅黄])*6 (18)",
						"R4: 18X[浅黄] (18)",
						"R5: (4X[浅黄], A[浅黄])*3 (15)",
						"R6: 15X[浅黄] (15)",
						"R7: 15X[浅黄] (15)",
						"R8: (3X[浅黄], A[浅黄])*3 (12)",
						"R9: 6A[浅黄] (6)"
					].join("\n")
				},
				{
					id: "naibao-leg-l",
					name: "左腿",
					flatFrom: null,
					text: [
						"// 腿：比胳膊粗一圈，钩成小胖腿",
						"R1: 6X[浅黄] (6)",
						"R2: 6V[浅黄] (12)",
						"R3: (X[浅黄], V[浅黄])*6 (18)",
						"R4: (2X[浅黄], V[浅黄])*6 (24)",
						"R5: 24X[浅黄] (24)",
						"R6: 24X[浅黄] (24)",
						"R7: (2X[浅黄], A[浅黄])*6 (18)",
						"R8: (X[浅黄], A[浅黄])*6 (12)",
						"R9: 6A[浅黄] (6)"
					].join("\n")
				},
				{
					id: "naibao-leg-r",
					name: "右腿",
					flatFrom: null,
					text: [
						"// 腿：和左腿完全一样，钩两只",
						"R1: 6X[浅黄] (6)",
						"R2: 6V[浅黄] (12)",
						"R3: (X[浅黄], V[浅黄])*6 (18)",
						"R4: (2X[浅黄], V[浅黄])*6 (24)",
						"R5: 24X[浅黄] (24)",
						"R6: 24X[浅黄] (24)",
						"R7: (2X[浅黄], A[浅黄])*6 (18)",
						"R8: (X[浅黄], A[浅黄])*6 (12)",
						"R9: 6A[浅黄] (6)"
					].join("\n")
				},
				{
					id: "naibao-hood",
					name: "浴巾帽",
					flatFrom: null,
					text: [
						"// 浴巾帽：用米白线从头顶的圆开始一圈圈放大，罩住整个脑袋，最后一圈用浅粉钩帽檐",
						"R1: 6X[米白] (6)",
						"R2: 6V[米白] (12)",
						"R3: (X[米白], V[米白])*6 (18)",
						"R4: (2X[米白], V[米白])*6 (24)",
						"R5: (3X[米白], V[米白])*6 (30)",
						"R6: (4X[米白], V[米白])*6 (36)",
						"R7: (5X[米白], V[米白])*6 (42)",
						"R8: (6X[米白], V[米白])*6 (48)",
						"R9: (7X[米白], V[米白])*6 (54)",
						"R10: (8X[米白], V[米白])*6 (60)",
						"R11: 60X[米白] (60)",
						"R12: 60X[浅粉] (60)"
					].join("\n")
				}
			],
			attaches: [
				{
					partId: "naibao-hood",
					toPartId: "naibao-body",
					toRound: 2,
					place: "cover",
					dy: .25
				},
				{
					partId: "naibao-arm-l",
					toPartId: "naibao-body",
					toRound: 19,
					place: "side-l",
					dy: .2,
					dz: 4
				},
				{
					partId: "naibao-arm-r",
					toPartId: "naibao-body",
					toRound: 19,
					place: "side-r",
					dy: .2,
					dz: 4
				},
				{
					partId: "naibao-leg-l",
					toPartId: "naibao-body",
					toRound: 27,
					place: "side-l",
					dy: .3,
					dx: .8,
					dz: 5.5
				},
				{
					partId: "naibao-leg-r",
					toPartId: "naibao-body",
					toRound: 27,
					place: "side-r",
					dy: .3,
					dx: -.8,
					dz: 5.5
				}
			],
			notes: "头身塞棉后，先把两条腿缝在身体底部两侧（第 27 圈附近、稍稍靠前），再缝两条胳膊（第 19 圈附近、正面两侧）。浴巾帽套在头上（第 1 圈起），帽檐是米白线。胳膊和腿用浅黄线钩，和身体区分开更好找缝合位置。最后缝上眼睛和腮红。"
		}
	}
];
function getSample(id) {
	return CROCHET_SAMPLES.find((s) => s.id === id);
}
// src/crochet/engine/imagePattern.ts
var imagePattern_exports = /* @__PURE__ */ __exportAll({
	gridToFlatText: () => gridToFlatText,
	hexToRgb: () => hexToRgb,
	imageToFlatPattern: () => imageToFlatPattern,
	namePalette: () => namePalette,
	nameYarnColor: () => nameYarnColor,
	normalizeBackground: () => normalizeBackground,
	quantizeColors: () => quantizeColors,
	rgbToHex: () => rgbToHex,
	rowsForWidth: () => rowsForWidth,
	sampleImageToGrid: () => sampleImageToGrid
});
function hexToRgb(hex) {
	let h = hex.replace("#", "").trim();
	if (h.length === 3) h = h.split("").map((c) => c + c).join("");
	const n = parseInt(h.slice(0, 6), 16);
	if (!Number.isFinite(n)) return [
		0,
		0,
		0
	];
	return [
		n >> 16 & 255,
		n >> 8 & 255,
		n & 255
	];
}
function rgbToHex(r, g, b) {
	const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
	return ("#" + c(r) + c(g) + c(b)).toUpperCase();
}
function isNearWhite(r, g, b) {
	return r >= 240 && g >= 240 && b >= 240;
}
/**
* 把 RGBA 像素（srcW × srcH）按区域平均缩成 cols × rows 的网格。
* 缩小：每个格子的颜色 = 覆盖区域内所有像素的 alpha 加权平均；放大：最近邻采样。
*/
function sampleImageToGrid(pixels, srcW, srcH, cols, rows) {
	const grid = [];
	const at = (x, y) => {
		var _pixels$i, _pixels, _pixels2, _pixels3;
		const cx = Math.max(0, Math.min(srcW - 1, x));
		const i = (Math.max(0, Math.min(srcH - 1, y)) * srcW + cx) * 4;
		return {
			r: (_pixels$i = pixels[i]) !== null && _pixels$i !== void 0 ? _pixels$i : 0,
			g: (_pixels = pixels[i + 1]) !== null && _pixels !== void 0 ? _pixels : 0,
			b: (_pixels2 = pixels[i + 2]) !== null && _pixels2 !== void 0 ? _pixels2 : 0,
			a: ((_pixels3 = pixels[i + 3]) !== null && _pixels3 !== void 0 ? _pixels3 : 255) / 255
		};
	};
	for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
		const x0 = gx / cols * srcW;
		const x1 = (gx + 1) / cols * srcW;
		const y0 = gy / rows * srcH;
		const y1 = (gy + 1) / rows * srcH;
		const ix0 = Math.floor(x0);
		const ix1 = Math.max(ix0 + 1, Math.ceil(x1));
		const iy0 = Math.floor(y0);
		const iy1 = Math.max(iy0 + 1, Math.ceil(y1));
		let sr = 0;
		let sg = 0;
		let sb = 0;
		let sa = 0;
		let wsum = 0;
		for (let y = iy0; y < iy1 && y < srcH; y++) for (let x = ix0; x < ix1 && x < srcW; x++) {
			const ox = Math.max(0, Math.min(x + 1, x1) - Math.max(x, x0));
			const oy = Math.max(0, Math.min(y + 1, y1) - Math.max(y, y0));
			const w = Math.max(1e-4, ox * oy);
			const p = at(x, y);
			sr += p.r * p.a * w;
			sg += p.g * p.a * w;
			sb += p.b * p.a * w;
			sa += p.a * w;
			wsum += w;
		}
		if (wsum <= 0) {
			const p = at(Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
			grid.push({
				r: p.r,
				g: p.g,
				b: p.b,
				a: p.a
			});
		} else {
			const a = sa / wsum;
			if (a > .001) grid.push({
				r: sr / sa,
				g: sg / sa,
				b: sb / sa,
				a
			});
			else grid.push({
				r: 0,
				g: 0,
				b: 0,
				a: 0
			});
		}
	}
	return grid;
}
/** 透明像素（以及可选的近白像素）替换成底色。 */
function normalizeBackground(grid, bgHex, whiteAsBackground) {
	const [br, bg, bb] = hexToRgb(bgHex);
	return grid.map((p) => {
		if (p.a < .5 || whiteAsBackground && isNearWhite(p.r, p.g, p.b)) return {
			r: br,
			g: bg,
			b: bb,
			a: 1
		};
		return {
			r: p.r,
			g: p.g,
			b: p.b,
			a: 1
		};
	});
}
function colorDist2(a, b) {
	const dr = a[0] - b[0];
	const dg = a[1] - b[1];
	const db = a[2] - b[2];
	return dr * dr * .9 + dg * dg * 1.2 + db * db * .9;
}
/** 中位切分（median cut）量化：把颜色装进不超过 k 个桶，返回每个桶的平均色。 */
function quantizeColors(pixels, k) {
	if (!pixels.length) return [[
		128,
		128,
		128
	]];
	const buckets = /* @__PURE__ */ new Map();
	const keyOf = (c) => c[0] >> 3 << 10 | c[1] >> 3 << 5 | c[2] >> 3;
	for (const c of pixels) {
		const key = keyOf(c);
		const b = buckets.get(key);
		if (b) {
			b.c[0] += c[0];
			b.c[1] += c[1];
			b.c[2] += c[2];
			b.n++;
		} else buckets.set(key, {
			c: [
				c[0],
				c[1],
				c[2]
			],
			n: 1
		});
	}
	let boxes = [[...buckets.values()].map((b) => ({
		c: [
			b.c[0] / b.n,
			b.c[1] / b.n,
			b.c[2] / b.n
		],
		n: b.n
	}))];
	const rangeOf = (box, ch) => {
		let lo = 1e400;
		let hi = -1e400;
		for (const e of box) {
			lo = Math.min(lo, e.c[ch]);
			hi = Math.max(hi, e.c[ch]);
		}
		return hi - lo;
	};
	while (boxes.length < k) {
		let best = -1;
		let bestScore = 0;
		let bestCh = 0;
		for (let i = 0; i < boxes.length; i++) {
			const box = boxes[i];
			if (box.length < 2) continue;
			let ch = 0;
			let rng = rangeOf(box, 0);
			for (const c of [1, 2]) {
				const r = rangeOf(box, c);
				if (r > rng) {
					rng = r;
					ch = c;
				}
			}
			const pop = box.reduce((s, e) => s + e.n, 0);
			const score = rng * Math.sqrt(pop);
			if (score > bestScore) {
				bestScore = score;
				best = i;
				bestCh = ch;
			}
		}
		if (best < 0) break;
		const sorted = [...boxes[best]].sort((a, b) => a.c[bestCh] - b.c[bestCh]);
		const total = sorted.reduce((s, e) => s + e.n, 0);
		let acc = 0;
		let cut = 1;
		for (let i = 0; i < sorted.length - 1; i++) {
			acc += sorted[i].n;
			if (acc >= total / 2) {
				cut = i + 1;
				break;
			}
			cut = i + 1;
		}
		const left = sorted.slice(0, cut);
		const right = sorted.slice(cut);
		if (!left.length || !right.length) break;
		boxes = [
			...boxes.slice(0, best),
			left,
			right,
			...boxes.slice(best + 1)
		];
	}
	return boxes.map((box) => {
		let r = 0;
		let g = 0;
		let b = 0;
		let n = 0;
		for (const e of box) {
			r += e.c[0] * e.n;
			g += e.c[1] * e.n;
			b += e.c[2] * e.n;
			n += e.n;
		}
		return [
			r / n,
			g / n,
			b / n
		];
	});
}
/** 把一个 RGB 颜色按色相/明度/饱和度起一个毛线色名（中文常见叫法）。 */
function nameYarnColor(r, g, b) {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	const d = max - min;
	const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
	let h = 0;
	if (d !== 0) {
		if (max === rn) h = (gn - bn) / d % 6;
		else if (max === gn) h = (bn - rn) / d + 2;
		else h = (rn - gn) / d + 4;
		h *= 60;
		if (h < 0) h += 360;
	}
	if (l > .93 && s < .2) return "纯白";
	if (l < .1) return "墨黑";
	if (s < .09) {
		if (l > .78) return "浅灰";
		if (l > .5) return "中灰";
		if (l > .28) return "深灰";
		return "炭黑";
	}
	if (s < .22 && l > .82) return "米白";
	if (h >= 15 && h < 42) {
		if (l < .3) return "深咖";
		if (s < .45 && l < .68) return "驼色";
		if (l > .78) return "奶杏";
		return "橘棕";
	}
	if (h >= 42 && h < 68) {
		if (l > .82) return "奶油黄";
		if (l > .58) return "奶黄";
		if (l > .4) return "姜黄";
		return "芥末黄";
	}
	if (h >= 68 && h < 160) {
		if (l > .78 && s < .5) return "浅芽绿";
		if (l < .3) return "墨绿";
		if (h >= 110) return l > .55 ? "薄荷绿" : "草绿";
		return "牛油果绿";
	}
	if (h >= 160 && h < 200) {
		if (l < .32) return "深青";
		if (s < .4 && l > .68) return "灰蓝";
		return l > .6 ? "湖蓝" : "孔雀蓝";
	}
	if (h >= 200 && h < 255) {
		if (l < .3) return "藏蓝";
		if (l > .78) return "天蓝";
		if (s < .4) return "牛仔蓝";
		return "湖蓝";
	}
	if (h >= 255 && h < 290) {
		if (l > .78) return "薰衣草紫";
		if (l < .35) return "深紫";
		return "葡萄紫";
	}
	if (h >= 290 && h < 340) {
		if (l > .82 && s < .55) return "浅粉";
		if (l > .62) return "樱花粉";
		if (l < .32) return "梅子红";
		return "玫粉";
	}
	if (l > .82 && s < .6) return "浅粉";
	if (l > .62 && s > .6) return "珊瑚橘";
	if (l > .55) return "西瓜红";
	if (l > .38) return "正红";
	return "酒红";
}
/** 给一组颜色起不重复的中文名 */
function namePalette(rgbs) {
	const used = /* @__PURE__ */ new Map();
	return rgbs.map(([r, g, b]) => {
		var _used$get;
		const base = nameYarnColor(r, g, b);
		const n = ((_used$get = used.get(base)) !== null && _used$get !== void 0 ? _used$get : 0) + 1;
		used.set(base, n);
		return n === 1 ? base : `${base}${n}`;
	});
}
/** 由网格高度推算行数：保持图片宽高比，限制在 2~120 行。 */
function rowsForWidth(srcW, srcH, cols) {
	const ratio = srcH / Math.max(1, srcW);
	return Math.max(2, Math.min(120, Math.round(cols * ratio)));
}
/**
* 主入口：像素 → 片钩图解。
* `pixels` 是 srcW × srcH 的 RGBA（每像素 4 字节，行优先）。
*/
function imageToFlatPattern(pixels, srcW, srcH, opts) {
	var _opts$minRows, _opts$bgHex;
	const cols = Math.max(4, Math.min(80, Math.round(opts.width)));
	const minRows = (_opts$minRows = opts.minRows) !== null && _opts$minRows !== void 0 ? _opts$minRows : 1;
	const maxColors = Math.max(2, Math.min(10, Math.round(opts.maxColors)));
	const bgHex = (_opts$bgHex = opts.bgHex) !== null && _opts$bgHex !== void 0 ? _opts$bgHex : "#F4EBDD";
	const rows = Math.max(minRows, rowsForWidth(srcW, srcH, cols));
	const raw = normalizeBackground(sampleImageToGrid(pixels, srcW, srcH, cols, rows), bgHex, !!opts.whiteAsBackground);
	const rgbs = raw.map((p) => [
		p.r,
		p.g,
		p.b
	]);
	const coarse = /* @__PURE__ */ new Map();
	for (const c of rgbs) {
		const key = c[0] >> 4 << 8 | c[1] >> 4 << 4 | c[2] >> 4;
		if (!coarse.has(key)) coarse.set(key, c);
	}
	const centers = coarse.size <= maxColors ? [...coarse.values()] : quantizeColors(rgbs, maxColors);
	const counts = centers.map(() => 0);
	const grid = raw.map((p) => {
		let best = 0;
		let bd = 1e400;
		const c = [
			p.r,
			p.g,
			p.b
		];
		for (let i = 0; i < centers.length; i++) {
			const d = colorDist2(c, centers[i]);
			if (d < bd) {
				bd = d;
				best = i;
			}
		}
		counts[best]++;
		return best;
	});
	const order = centers.map((_, i) => i).sort((a, b) => counts[b] - counts[a]);
	const remap = /* @__PURE__ */ new Map();
	order.forEach((oldIdx, newIdx) => remap.set(oldIdx, newIdx));
	const hexes = order.map((i) => centers[i]);
	const names = namePalette(hexes);
	const palette = hexes.map((c, i) => ({
		name: names[i],
		hex: rgbToHex(c[0], c[1], c[2]),
		cells: counts[order[i]]
	}));
	const finalGrid = [];
	for (let y = 0; y < rows; y++) {
		var _remap$get;
		const row = [];
		for (let x = 0; x < cols; x++) row.push((_remap$get = remap.get(grid[y * cols + x])) !== null && _remap$get !== void 0 ? _remap$get : 0);
		finalGrid.push(row);
	}
	return {
		width: cols,
		height: rows,
		palette,
		grid: finalGrid,
		text: gridToFlatText(finalGrid, palette),
		stitches: cols * rows,
		notes: [
			`往返片钩像素织片：每行 ${cols} 针，共 ${rows} 行。`,
			"每行钩完钩 1 个锁针起立针、翻面，再钩下一行；每行的每一针都钩进上一行对应位置的一针里（一一对应，不加不减）。",
			"同一颜色连续的针可以按「3X」一次钩完；换色时在最后一针的收针前换上新颜色。",
			"整片钩完后，四周用引拔针或短针钩一圈边会更平整；藏好线头，按喜好熨平或装框。"
		].join("\n")
	};
}
/** 把色块网格写成片钩图解文本：`R1: 3X[米白] 2X[粉] (5)`（默认色不标色名）。 */
function gridToFlatText(grid, palette) {
	const lines = [];
	lines.push("// 图片转片钩图解：每行宽度相同，行尾翻面");
	grid.forEach((row, ri) => {
		const parts = [];
		let i = 0;
		while (i < row.length) {
			var _palette$idx$name, _palette$idx;
			let j = i;
			while (j + 1 < row.length && row[j + 1] === row[i]) j++;
			const n = j - i + 1;
			const idx = row[i];
			const tag = idx === 0 ? "" : `[${(_palette$idx$name = (_palette$idx = palette[idx]) === null || _palette$idx === void 0 ? void 0 : _palette$idx.name) !== null && _palette$idx$name !== void 0 ? _palette$idx$name : "色"}]`;
			parts.push(`${n}X${tag}`);
			i = j + 1;
		}
		lines.push(`R${ri + 1}: ${parts.join(" ")} (${row.length})`);
	});
	return lines.join("\n");
}
// src/crochet/engine/export.ts
/** 导出：2D 逐针图 PNG（浏览器 canvas）、材料清单等。文本/JSON 导出见 doc.ts。 */
var export_exports = /* @__PURE__ */ __exportAll({
	buildMaterialList: () => buildMaterialList,
	downloadBlob: () => downloadBlob,
	downloadText: () => downloadText,
	renderPatternSheet: () => renderPatternSheet
});
/** 逐针图：每圈一行圆形针目，颜色按线色、字母为针法符号；带标题与图例。 */
function renderPatternSheet(doc, analyses, partIdx) {
	const list = partIdx === void 0 ? analyses : analyses.filter((_, i) => i === partIdx);
	const cell = 26;
	const perRow = 40;
	const pad = 36;
	const width = 1180;
	let height = 150;
	for (const a of list) {
		for (const r of a.parsed.rounds) {
			const rows = Math.max(1, Math.ceil(r.stitches.length / perRow));
			height += 34 + rows * 32 + 14;
		}
		height += 46;
	}
	height += 100;
	const canvas = document.createElement("canvas");
	const dpr = 2;
	canvas.width = width * dpr;
	canvas.height = height * dpr;
	const ctx = canvas.getContext("2d");
	ctx.scale(dpr, dpr);
	ctx.fillStyle = "#fffdf8";
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = "#241812";
	ctx.font = "700 30px \"Noto Sans SC\", \"Microsoft YaHei\", sans-serif";
	ctx.fillText(doc.title || "未命名作品", pad, 60);
	ctx.font = "500 14px \"Noto Sans SC\", \"Microsoft YaHei\", sans-serif";
	ctx.fillStyle = "#857668";
	const stats = computeDocStats(doc, analyses);
	const meta = [
		`共 ${stats.rounds} 圈`,
		`${stats.stitches} 针`,
		`约 ${estimateGrams(stats)} g 线`,
		doc.hook ? `钩针 ${doc.hook}` : ""
	].filter(Boolean).join(" · ");
	ctx.fillText(meta, pad, 86);
	let y = 118;
	for (const a of list) {
		ctx.fillStyle = "#e0632f";
		ctx.font = "700 20px \"Noto Sans SC\", \"Microsoft YaHei\", sans-serif";
		ctx.fillText(a.part.name, pad, y + 24);
		ctx.fillStyle = "#857668";
		ctx.font = "500 13px \"Noto Sans SC\", \"Microsoft YaHei\", sans-serif";
		ctx.fillText(`${a.parsed.rounds.length} 圈 · ${a.parsed.totalStitches} 针`, 156, y + 24);
		y += 34;
		for (const r of a.parsed.rounds) {
			ctx.fillStyle = "#4b3a30";
			ctx.font = "700 13px \"Fredoka\", \"Noto Sans SC\", sans-serif";
			ctx.fillText(`R${r.n}${r.flat ? " 片钩" : ""}`, pad, y + 18);
			ctx.fillStyle = "#857668";
			ctx.font = "500 12px \"Noto Sans SC\", sans-serif";
			ctx.fillText(`${r.total} 针`, 88, y + 18);
			y += 24;
			for (let i = 0; i < r.stitches.length; i++) {
				const s = r.stitches[i];
				const def = STITCHES[s.key];
				const col = i % perRow;
				const row = Math.floor(i / perRow);
				const x = pad + col * 32;
				const cy = y + row * 32;
				ctx.beginPath();
				ctx.arc(x + cell / 2, cy + cell / 2, cell / 2, 0, Math.PI * 2);
				ctx.fillStyle = s.color;
				ctx.fill();
				ctx.lineWidth = 1.5;
				ctx.strokeStyle = "rgba(36,24,18,.18)";
				ctx.stroke();
				ctx.fillStyle = pickTextColor(s.color);
				ctx.font = "700 11px \"Fredoka\", \"Noto Sans SC\", sans-serif";
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillText(def.symbol.length > 2 ? def.symbol.slice(0, 2) : def.symbol, x + cell / 2, cy + cell / 2 + .5);
				ctx.textAlign = "left";
				ctx.textBaseline = "alphabetic";
			}
			const rows = Math.max(1, Math.ceil(r.stitches.length / perRow));
			y += rows * 32 + 14;
		}
		y += 30;
	}
	const used = /* @__PURE__ */ new Set();
	for (const a of list) for (const r of a.parsed.rounds) for (const s of r.stitches) used.add(s.key);
	ctx.fillStyle = "#4b3a30";
	ctx.font = "700 14px \"Noto Sans SC\", sans-serif";
	ctx.fillText("针法图例", pad, y + 10);
	let lx = 116;
	let ly = y - 4;
	for (const key of used) {
		const def = STITCHES[key];
		ctx.beginPath();
		ctx.arc(lx + 10, ly + 10, 10, 0, Math.PI * 2);
		ctx.fillStyle = def.color;
		ctx.fill();
		ctx.fillStyle = "#241812";
		ctx.font = "600 13px \"Noto Sans SC\", sans-serif";
		ctx.fillText(`${def.symbol} ${def.zh}`, lx + 26, ly + 15);
		lx += 24 + ctx.measureText(`${def.symbol} ${def.zh}`).width + 22;
		if (lx > 1e3) {
			lx = 116;
			ly += 30;
		}
	}
	ctx.fillStyle = "#b3a698";
	ctx.font = "500 11px \"Noto Sans SC\", sans-serif";
	ctx.fillText("玉琦 · 毛线钩织工作台 · 屏幕色仅供参考，以实物线材为准", pad, height - 22);
	return canvas;
}
function pickTextColor(hex) {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) return "#241812";
	const n = parseInt(m[1], 16);
	const r = n >> 16 & 255;
	const g = n >> 8 & 255;
	const b = n & 255;
	return .299 * r + .587 * g + .114 * b > 150 ? "#241812" : "#fffdf8";
}
/** 材料清单文本 */
function buildMaterialList(doc, analyses) {
	var _doc$hook, _doc$yarnSpec;
	const stats = computeDocStats(doc, analyses);
	const lines = [];
	lines.push(`# ${doc.title} · 材料清单`);
	lines.push(`针数合计：${stats.stitches} 针，共 ${stats.rounds} 圈`);
	lines.push(`建议钩针：${(_doc$hook = doc.hook) !== null && _doc$hook !== void 0 ? _doc$hook : "2.5mm ~ 3.0mm（4 股牛奶棉）"}`);
	lines.push(`线材：${(_doc$yarnSpec = doc.yarnSpec) !== null && _doc$yarnSpec !== void 0 ? _doc$yarnSpec : "4 股牛奶棉"}`);
	lines.push(`预计用线：约 ${estimateGrams(stats)} g`);
	lines.push("");
	lines.push("## 颜色用量");
	for (const u of stats.usage) {
		var _doc$colors$find$name, _doc$colors$find;
		const name = (_doc$colors$find$name = (_doc$colors$find = doc.colors.find((c) => c.hex.toLowerCase() === u.hex.toLowerCase())) === null || _doc$colors$find === void 0 ? void 0 : _doc$colors$find.name) !== null && _doc$colors$find$name !== void 0 ? _doc$colors$find$name : u.hex;
		lines.push(`- ${name} (${u.hex})：${u.count} 针（约 ${Math.max(1, Math.round(u.count * .1))} g）`);
	}
	lines.push("");
	lines.push("## 其他材料");
	lines.push("- 填充棉适量");
	lines.push("- 缝合针 1 根");
	lines.push("- 记号扣若干（新手强烈建议每圈开始处做记号）");
	return lines.join("\n");
}
/** 触发浏览器下载 */
function downloadBlob(filename, blob) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 2e3);
}
function downloadText(filename, text, mime = "text/plain;charset=utf-8") {
	downloadBlob(filename, new Blob(["﻿", text], { type: mime }));
}
// src/mp/engine.ts
var pindou = {
	...color_exports,
	...palette_exports,
	...convert_exports,
	...pattern_exports,
	...export_exports$1
};
var crochet = {
	...stitch_exports,
	...parser_exports,
	...doc_exports,
	...steps_exports,
	...tutorial_exports,
	...attach_exports,
	...geometry3d_exports,
	...samples_exports,
	...imagePattern_exports,
	...export_exports
};
exports.crochet = crochet;
exports.pindou = pindou;
