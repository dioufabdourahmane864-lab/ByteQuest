/*
  Fabrique de PDF de test — deux cas réels d'exportation :
  1. Word « moderne » : Type0 / Identity-H + CMap ToUnicode (codage Unicode).
  2. Word « sous-ensemble » : Identity-H sans ToUnicode, seule la table cmap
     du programme TrueType embarqué permet de retrouver les caractères.
     C'est ce cas qui affichait « QE », « ¥Å » dans l'application.
*/
const zlib = require('node:zlib');

const hex2 = (value) => value.toString(16).toUpperCase().padStart(4, '0');
const u16 = (value) => Buffer.from([(value >> 8) & 0xff, value & 0xff]);
const u32 = (value) => Buffer.from([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);

/** Faux programme TrueType : en-tête sfnt + table cmap (format 4) suffisante. */
function trueTypeProgram(codes) {
  const entries = Array.from(codes.entries())
    .map(([character, glyph]) => [character.codePointAt(0), glyph])
    .sort((first, second) => first[0] - second[0]);
  const segments = entries.length + 1;
  const endCodes = entries.map(([code]) => u16(code)).concat(u16(0xffff));
  const startCodes = entries.map(([code]) => u16(code)).concat(u16(0xffff));
  const deltas = entries.map(([code, glyph]) => u16((glyph - code) & 0xffff)).concat(u16(1));
  const rangeOffsets = Array.from({ length: segments }, () => u16(0));

  const subtable = Buffer.concat([
    u16(4), u16(16 + segments * 8), u16(0),
    u16(segments * 2), u16(0), u16(0), u16(0),
    ...endCodes, u16(0), ...startCodes, ...deltas, ...rangeOffsets,
  ]);

  const cmap = Buffer.concat([u16(0), u16(1), u16(3), u16(1), u32(12), subtable]);
  const directory = Buffer.concat([
    Buffer.from('cmap', 'latin1'), u32(0), u32(28), u32(cmap.length),
  ]);
  const header = Buffer.concat([u32(0x00010000), u16(1), u16(16), u16(0), u16(0)]);
  return Buffer.concat([header, directory, cmap]);
}

function buildPdf(pages, { wordByWord = false, glyphOnly = false } = {}) {
  const codes = new Map();
  const encodeText = (text) => Array.from(String(text)).map((character) => {
    if (!codes.has(character)) codes.set(character, glyphOnly ? 3 + codes.size : 0x0101 + codes.size);
    return hex2(codes.get(character));
  }).join('');

  const pageContent = (lines) => {
    const parts = [];
    let y = 800;
    lines.forEach((line) => {
      if (!line) { y -= 18; return; }
      if (y < 60) y = 800;
      if (wordByWord) {
        let x = 56;
        parts.push('BT', '/F1 11 Tf');
        line.split(' ').forEach((word) => {
          parts.push(`${x.toFixed(1)} ${y.toFixed(1)} Td`, `<${encodeText(word)}> Tj`);
          x += Math.max(14, word.length * 5.6) + 6;
        });
        parts.push('ET');
      } else {
        const chunks = [];
        const words = line.split(' ');
        words.forEach((word, index) => {
          chunks.push(`<${encodeText(word)}>`);
          if (index < words.length - 1) chunks.push('-250');
        });
        parts.push('BT', '/F1 11 Tf', `56 ${y} Td`, `[${chunks.join(' ')}] TJ`, 'ET');
      }
      y -= 18;
    });
    return parts.join('\n');
  };

  const contents = pages.map((lines) => zlib.deflateSync(Buffer.from(pageContent(lines), 'latin1')));
  const pageIds = pages.map((_, index) => 6 + index * 2);
  const fontFileId = 6 + pages.length * 2;
  const stream = (data) => `<< /Length ${data.length} /Filter /FlateDecode >>\nstream\n${data.toString('latin1')}\nendstream`;

  const fontObjects = glyphOnly
    ? [
      '<< /Type /Font /Subtype /Type0 /BaseFont /ABCDEF+Arial /Encoding /Identity-H /DescendantFonts [4 0 R] >>',
      '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /ABCDEF+Arial /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 1000 /CIDToGIDMap /Identity /FontDescriptor 5 0 R >>',
      `<< /Type /FontDescriptor /FontName /ABCDEF+Arial /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /FontFile2 ${fontFileId} 0 R >>`,
    ]
    : [
      '<< /Type /Font /Subtype /Type0 /BaseFont /ABCDEF+Arial /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 5 0 R >>',
      '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /ABCDEF+Arial /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 1000 >>',
    ];

  if (!glyphOnly) {
    const entries = Array.from(codes.entries())
      .map(([character, code]) => `<${hex2(code)}> <${hex2(character.codePointAt(0))}>`)
      .join('\n');
    const cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n'
      + '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n'
      + '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n'
      + '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n'
      + `${codes.size} beginbfchar\n${entries}\nendbfchar\n`
      + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
    fontObjects.push(stream(zlib.deflateSync(Buffer.from(cmap, 'latin1'))));
  }

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    ...fontObjects,
  ];
  pages.forEach((_, index) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageIds[index] + 1} 0 R >>`);
    objects.push(stream(contents[index]));
  });
  if (glyphOnly) objects.push(stream(zlib.deflateSync(trueTypeProgram(codes))));

  let pdf = '%PDF-1.7\n';
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

module.exports = { buildPdf };
