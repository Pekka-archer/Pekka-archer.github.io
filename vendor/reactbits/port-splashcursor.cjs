// 由 vendor/reactbits/SplashCursor.jsx 机械生成原生 JS 移植版。
// 只做三件事：(1) 去掉 React 外壳；(2) 把 useEffect 主体逐字取出；
// (3) 把 animationFrameId.current 换成局部变量。函数体本身零改动。
// 用法: node port-splashcursor.cjs <SplashCursor.jsx> <输出.js>
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');

const sigStart = src.indexOf('function SplashCursor({');
const sigEnd = src.indexOf('}) {', sigStart);
if (sigStart < 0 || sigEnd < 0) throw new Error('找不到组件签名');
const params = src.slice(sigStart + 'function SplashCursor({'.length, sigEnd).replace(/\s+$/, '');

const effStart = src.indexOf('useEffect(() => {', sigEnd);
const bodyStart = effStart + 'useEffect(() => {'.length;
const bodyEnd = src.indexOf('}, []);', bodyStart);
if (effStart < 0 || bodyEnd < 0) throw new Error('找不到 useEffect 主体');

let lines = src.slice(bodyStart, bodyEnd).split('\n');
lines = lines.filter(l => !/const canvas = canvasRef\.current;/.test(l));
lines = lines.filter(l => !/^\s*if \(!canvas\) return;\s*$/.test(l));
lines = lines.filter(l => !/eslint-disable-next-line/.test(l));
lines = lines.filter((l, i, a) => !(l.trim() === '' && (i === 0 || a[i - 1].trim() === '' || i === a.length - 1)));
let body = lines.join('\n').replace(/animationFrameId\.current/g, 'animationFrameId');

const header = `/*!
 * SplashCursor — 原生 JS 移植版
 * 原作者: David Haz / React Bits (https://reactbits.dev)
 * 许可: MIT + Commons Clause License Condition v1.0 (全文见 vendor/reactbits/LICENSE.md)
 * 原始源码: vendor/reactbits/SplashCursor.jsx
 * 本文件由 vendor/reactbits/port-splashcursor.cjs 机械生成，请勿手工修改。
 * 与上游的差异仅限: 移除 React 外壳、useEffect 主体原样保留、animationFrameId 改为局部变量。
 */
`;

const out = header + `function createSplashCursor(canvas, options) {
  const {
${params}
  } = options || {};

  let animationFrameId = null;
${body}
}

window.createSplashCursor = createSplashCursor;
`;
fs.writeFileSync(process.argv[3], out);
console.log('生成完成，行数:', out.split('\n').length);
