// W Obfuscator — упаковка кода с возвратом исходника только через деобфускатор того же сайта.
// Python: deflate-raw + base64(перевёрнутый) внутри exec().
// JS/HTML: base64(перевёрнутый, UTF-8) внутри eval()/document.write().

const SITE = 'wobfuscator.onrender.com';
const VNAME = '_0xw1', VTMP = '_0xw2';

function banner(lang, isDeobf) {
  const label = isDeobf ? 'Deobfuscated' : 'Obfuscated';
  const cl = { python: 'Python', javascript: 'JavaScript', html: 'HTML' }[lang];
  const lines = [
    `${label} by W Obfuscator `,
    `Site: ${SITE}`,
    `Date: ${new Date().toISOString().slice(0, 10)}`,
    `CL: ${cl}`,
  ];
  if (lang === 'python') return lines.map(l => '# ' + l).join('\n') + '\n\n';
  if (lang === 'javascript') return lines.map(l => '// ' + l).join('\n') + '\n\n';
  return '<!--\n' + lines.join('\n') + '\n-->\n';
}

const reverseStr = s => [...s].reverse().join('');
const b64encode = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const b64decode = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const utf8ToB64 = s => btoa(unescape(encodeURIComponent(s)));
const b64ToUtf8 = s => decodeURIComponent(escape(atob(s)));

async function deflateRaw(str) {
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

function notRecognized() {
  throw new Error('Код не распознан: это не формат, упакованный W Obfuscator.');
}

// ---------- Python ----------
async function obfuscatePython(code) {
  const packed = await deflateRaw(code);
  const data = reverseStr(b64encode(packed));
  const body =
    `import base64\nimport zlib as ${VTMP}\n` +
    `${VNAME} = "${data}"\n` +
    `exec(${VTMP}.decompress(base64.b64decode(${VNAME}[::-1]), -15))\n`;
  return banner('python', false) + body;
}
async function deobfuscatePython(code) {
  const m = code.match(new RegExp(VNAME + '\\s*=\\s*"([^"]*)"'));
  if (!m) notRecognized();
  const packed = b64decode(reverseStr(m[1]));
  const src = await inflateRaw(packed);
  return banner('python', true) + src;
}

// ---------- JavaScript ----------
function obfuscateJS(code) {
  const data = reverseStr(utf8ToB64(code));
  const body =
    `var ${VNAME}="${data}";\n` +
    `var ${VTMP}=${VNAME}.split("").reverse().join("");\n` +
    `eval(decodeURIComponent(escape(atob(${VTMP}))));\n`;
  return banner('javascript', false) + body;
}
function deobfuscateJS(code) {
  const m = code.match(new RegExp(VNAME + '\\s*=\\s*"([^"]*)"'));
  if (!m) notRecognized();
  const src = b64ToUtf8(reverseStr(m[1]));
  return banner('javascript', true) + src;
}

// ---------- HTML ----------
function obfuscateHTML(code) {
  const data = reverseStr(utf8ToB64(code));
  const body =
    `<script>\n` +
    `var ${VNAME}="${data}";\n` +
    `var ${VTMP}=${VNAME}.split("").reverse().join("");\n` +
    `document.write(decodeURIComponent(escape(atob(${VTMP}))));\n` +
    `</script>\n`;
  return banner('html', false) + body;
}
function deobfuscateHTML(code) {
  const m = code.match(new RegExp(VNAME + '\\s*=\\s*"([^"]*)"'));
  if (!m) notRecognized();
  const src = b64ToUtf8(reverseStr(m[1]));
  return banner('html', true) + src;
}

const api = { obfuscatePython, deobfuscatePython, obfuscateJS, deobfuscateJS, obfuscateHTML, deobfuscateHTML };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.WObf = api;
