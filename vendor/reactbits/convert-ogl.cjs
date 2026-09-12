// 把 ogl 的 ESM 单文件包机械转换为传统脚本，暴露 globalThis.ogl。
// ogl 官方只发布 ES module，而 file:// 双击打开会拦截 ES module，
// 故此转换是让 file:// 可用的必要条件。转换只做导出语法的机械改写，
// 不改动任何函数体。
// 用法: node convert-ogl.cjs <输入.esm.js> <输出.js>
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const idx = src.lastIndexOf('export{');
if (idx < 0) { console.error('未找到尾部 export{'); process.exit(2); }
const close = src.indexOf('}', idx);
const body = src.slice(idx + 'export{'.length, close);
const pairs = body.split(',').map(s => s.trim()).filter(Boolean).map(entry => {
  const as = entry.split(/\s+as\s+/);
  return as.length === 2 ? `${as[1]}:${as[0]}` : `${as[0]}:${as[0]}`;
});
const tail = src.slice(close + 1).replace(/\/\/#\s*sourceMappingURL=\S*/g, '');
fs.writeFileSync(process.argv[3], src.slice(0, idx) + `\nglobalThis.ogl={${pairs.join(',')}};` + tail);
console.log('导出项:', pairs.length);
