// W Obfuscator — упаковка кода с возвратом исходника только через деобфускатор того же сайта.
//
// Схема (для языков с поддержкой XOR и сжатия, напр. Python/JS/PHP/Ruby):
//   utf8(код) -> deflate-raw -> XOR со случайным 4-байтным ключом (ключ приписан спереди)
//   -> base64 -> строка переворачивается целиком.
// Для языков без надёжного стандартного zlib (Perl, Bash) сжатие пропускается, XOR остаётся.
// Для Lua пропускаются и сжатие, и XOR (в Lua 5.1/Luau нет переносимых битовых операций) —
// остаётся base64 + разворот строки.
// Каждый запуск даёт новый случайный ключ, поэтому одинаковый код обфусцируется по-разному.

const SITE = 'wobfuscator.onrender.com';
const VNAME = 'WOBF_DATA';

const LANGS = {
  python:     { label: 'Python',     ext: '.py',   compress: true,  xor: true,  comment: '#'  },
  javascript: { label: 'JavaScript', ext: '.js',   compress: true,  xor: true,  comment: '//' },
  php:        { label: 'PHP',        ext: '.php',  compress: true,  xor: true,  comment: '//' },
  ruby:       { label: 'Ruby',       ext: '.rb',   compress: true,  xor: true,  comment: '#'  },
  perl:       { label: 'Perl',       ext: '.pl',   compress: false, xor: true,  comment: '#'  },
  bash:       { label: 'Bash',       ext: '.sh',   compress: false, xor: true,  comment: '#'  },
  lua:        { label: 'Lua',        ext: '.lua',  compress: false, xor: false, comment: '--' },
  html:       { label: 'HTML',       ext: '.html', compress: true,  xor: true,  comment: 'html' },
};

// ---------- байтовые утилиты ----------
const utf8Encode = s => new TextEncoder().encode(s);
const utf8Decode = b => new TextDecoder().decode(b);
const reverseStr = s => [...s].reverse().join('');
const b64encodeBytes = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const b64decodeBytes = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const randBytes = n => crypto.getRandomValues(new Uint8Array(n));
const xorBytes = (bytes, key) => bytes.map((b, i) => b ^ key[i % key.length]);
function concatBytes(...arrs) {
  const len = arrs.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(len);
  let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---------- banner ----------
function banner(lang, isDeobf) {
  const label = isDeobf ? 'Deobfuscated' : 'Obfuscated';
  const prof = LANGS[lang];
  const lines = [
    `${label} by W Obfuscator `,
    `Site: ${SITE}`,
    `Date: ${new Date().toISOString().slice(0, 10)}`,
    `CL: ${prof.label}`,
  ];
  if (prof.comment === 'html') return '<!--\n' + lines.join('\n') + '\n-->\n';
  return lines.map(l => prof.comment + ' ' + l).join('\n') + '\n\n';
}

function detectLangFromBanner(text) {
  const m = text.match(/CL:\s*([A-Za-z]+)/);
  if (!m) return null;
  const name = m[1].toLowerCase();
  const found = Object.keys(LANGS).find(k => LANGS[k].label.toLowerCase() === name);
  return found || null;
}

function notRecognized() {
  throw new Error('Код не распознан: это не формат, упакованный W Obfuscator (нет строки ' + VNAME + ').');
}

// ---------- общее кодирование/декодирование полезной нагрузки ----------
async function encodePayload(code, prof) {
  let bytes = utf8Encode(code);
  if (prof.compress) bytes = await deflateRaw(bytes);
  if (prof.xor) {
    const key = randBytes(4);
    bytes = concatBytes(key, xorBytes(bytes, key));
  }
  return reverseStr(b64encodeBytes(bytes));
}
async function decodePayload(data, prof) {
  let bytes = b64decodeBytes(reverseStr(data));
  if (prof.xor) {
    const key = bytes.slice(0, 4);
    bytes = xorBytes(bytes.slice(4), key);
  }
  if (prof.compress) bytes = await inflateRaw(bytes);
  return utf8Decode(bytes);
}
function extractData(code) {
  const m = code.match(new RegExp(VNAME + '\\s*=\\s*"([^"]*)"'));
  if (!m) notRecognized();
  return m[1];
}

// ---------- стабы на целевом языке ----------
function buildStub(lang, data) {
  switch (lang) {
    case 'python': return (
`import base64, zlib
${VNAME} = "${data}"
_bin = base64.b64decode(${VNAME}[::-1])
_key, _payload = _bin[:4], _bin[4:]
_payload = bytes(b ^ _key[i % 4] for i, b in enumerate(_payload))
exec(zlib.decompress(_payload, -15).decode('utf-8'))
`);
    case 'javascript': return (
`var ${VNAME} = "${data}";
(async function () {
  var bin = atob(${VNAME}.split('').reverse().join(''));
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var key = bytes.slice(0, 4), payload = bytes.slice(4);
  for (var i = 0; i < payload.length; i++) payload[i] ^= key[i % 4];
  var stream = new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  var src = await new Response(stream).text();
  eval(src);
})();
`);
    case 'php': return (
`<?php
$${VNAME} = "${data}";
$bin = base64_decode(strrev($${VNAME}));
$key = substr($bin, 0, 4);
$payload = substr($bin, 4);
$out = '';
for ($i = 0; $i < strlen($payload); $i++) { $out .= $payload[$i] ^ $key[$i % 4]; }
eval(gzinflate($out));
`);
    case 'ruby': return (
`require 'base64'
require 'zlib'
${VNAME} = "${data}"
bin = Base64.decode64(${VNAME}.reverse)
key = bin.byteslice(0, 4).bytes
payload = bin.byteslice(4, bin.bytesize - 4).bytes
out = payload.each_with_index.map { |b, i| b ^ key[i % 4] }.pack('C*')
src = Zlib::Inflate.new(-Zlib::MAX_WBITS).inflate(out)
eval(src)
`);
    case 'perl': return (
`use MIME::Base64;
my $${VNAME} = "${data}";
my $bin = decode_base64(scalar reverse($${VNAME}));
my $key = substr($bin, 0, 4);
my $payload = substr($bin, 4);
my $out = '';
for my $i (0 .. length($payload) - 1) {
    $out .= chr(ord(substr($payload, $i, 1)) ^ ord(substr($key, $i % 4, 1)));
}
eval($out);
`);
    case 'bash': return (
`${VNAME}="${data}"
mapfile -t _B < <(printf '%s' "$${VNAME}" | rev | base64 -d | od -An -tu1 | tr -s ' ' '\\n' | sed '/^$/d')
_OUT=""
for ((_i = 4; _i < \${#_B[@]}; _i++)); do
  _K=\${_B[$((_i % 4))]}
  _P=\${_B[_i]}
  _X=$((_P ^ _K))
  _OUT+=$(printf "\\\\$(printf '%03o' $_X)")
done
eval "$_OUT"
`);
    case 'lua': return (
`local ${VNAME} = "${data}"
local _B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
local function _d(data)
  data = string.gsub(data, '[^' .. _B .. '=]', '')
  return (data:gsub('.', function(x)
    if x == '=' then return '' end
    local r, f = '', (_B:find(x) - 1)
    for i = 6, 1, -1 do r = r .. (f % 2 ^ i - f % 2 ^ (i - 1) > 0 and '1' or '0') end
    return r
  end):gsub('%d%d%d?%d?%d?%d?%d?%d?', function(x)
    if #x ~= 8 then return '' end
    local c = 0
    for i = 1, 8 do c = c + (x:sub(i, i) == '1' and 2 ^ (8 - i) or 0) end
    return string.char(c)
  end))
end
load(_d(${VNAME}:reverse()))()
`);
    case 'html': return (
`<script>
var ${VNAME} = "${data}";
(async function () {
  var bin = atob(${VNAME}.split('').reverse().join(''));
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var key = bytes.slice(0, 4), payload = bytes.slice(4);
  for (var i = 0; i < payload.length; i++) payload[i] ^= key[i % 4];
  var stream = new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  var src = await new Response(stream).text();
  document.write(src);
})();
</script>
`);
  }
}

// ---------- публичное API ----------
async function obfuscate(lang, code) {
  const prof = LANGS[lang];
  if (lang === 'php') code = code.replace(/^\s*<\?php\s?/i, '').replace(/\?>\s*$/, '');
  const data = await encodePayload(code, prof);
  let stub = buildStub(lang, data);
  if (lang === 'php') {
    // <?php должен быть первой строкой файла, плашка — внутри PHP-комментария после него
    stub = stub.replace('<?php\n', '<?php\n' + banner(lang, false));
  } else {
    stub = banner(lang, false) + stub;
  }
  return stub;
}
async function deobfuscate(lang, code) {
  const data = extractData(code);
  let src = await decodePayload(data, LANGS[lang]);
  if (lang === 'php') src = '<?php\n' + src;
  return banner(lang, true) + src;
}

const api = { LANGS, obfuscate, deobfuscate, detectLangFromBanner };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.WObf = api;
