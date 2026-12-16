// 微信小程序复用的共享引擎入口：
// 只导出不依赖 DOM 的纯逻辑（color / palette / convert / pattern / 导出文本，
// 以及钩织的 parser / doc / steps / tutorial / geometry3d / attach / imagePattern）。
// 浏览器专属的 canvas 渲染（export.ts 里的 renderPatternImage / renderPatternSheet）由小程序侧重写。
import * as color from '../engine/color';
import * as palette from '../engine/palette';
import * as convert from '../engine/convert';
import * as pattern from '../engine/pattern';
import * as pindouExport from '../engine/export';
import * as stitch from '../crochet/engine/stitch';
import * as parser from '../crochet/engine/parser';
import * as doc from '../crochet/engine/doc';
import * as steps from '../crochet/engine/steps';
import * as tutorial from '../crochet/engine/tutorial';
import * as attach from '../crochet/engine/attach';
import * as geometry3d from '../crochet/engine/geometry3d';
import * as samples from '../crochet/engine/samples';
import * as imagePattern from '../crochet/engine/imagePattern';
import * as crochetExport from '../crochet/engine/export';

export const pindou = {
  ...color,
  ...palette,
  ...convert,
  ...pattern,
  ...pindouExport,
};

export const crochet = {
  ...stitch,
  ...parser,
  ...doc,
  ...steps,
  ...tutorial,
  ...attach,
  ...geometry3d,
  ...samples,
  ...imagePattern,
  ...crochetExport,
};
