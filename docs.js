/* DEBONE Digital Hub - writes Excel (.xlsx), Word (.docx), PDF and CSV files without any extra package.
   Used for: bulk-upload templates, the agent price list and the customer activity report.
   An .xlsx / .docx is a zip of XML files, so a tiny zip writer is all that is needed. */
'use strict';
const zlib = require('zlib');

/* ---------- zip ---------- */
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = buf => { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(files) { // files: [{ name, data: string|Buffer }]
  const parts = [], central = []; let off = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8'), raw = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8'), def = zlib.deflateRawSync(raw), crc = crc32(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x21, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, def);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x21, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, name); off += 30 + name.length + def.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const X = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- CSV (opens correctly in Excel; cells that start with = + - @ are made harmless) ---------- */
const csvCell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = rows => '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/* ---------- Excel ----------
   sheet: { name, widths: [n], rows: [[cell]], validations: [{ col, from, to, list: [..] }], freeze: true }
   cell: string | number | { v, s } where s is one of 'head' | 'note' | 'example' | 'num' | 'bold' | 'title' */
const STY = { text: 0, head: 1, note: 2, example: 3, num: 4, bold: 5, title: 6 };
const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
function xlsx(sheets) {
  const sx = sh => {
    const rows = sh.rows.map((r, ri) => '<row r="' + (ri + 1) + '"' + (r.h ? ' ht="' + r.h + '" customHeight="1"' : '') + '>' + (r.cells || r).map((c, ci) => {
      const o = c && typeof c === 'object' ? c : { v: c }, st = STY[o.s || (typeof o.v === 'number' ? 'num' : 'text')] || 0, ref = colName(ci) + (ri + 1);
      if (o.v === '' || o.v == null) return st ? '<c r="' + ref + '" s="' + st + '"/>' : '';
      return typeof o.v === 'number' && Number.isFinite(o.v) ? '<c r="' + ref + '" s="' + st + '"><v>' + o.v + '</v></c>' : '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + X(o.v) + '</t></is></c>';
    }).join('') + '</row>').join('');
    const dv = (sh.validations || []).filter(v => v.list && v.list.length && v.list.join(',').length < 250);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<sheetViews><sheetView workbookViewId="0" showGridLines="' + (sh.grid === false ? 0 : 1) + '"' + (sh.active ? ' tabSelected="1"' : '') + '>' + (sh.freeze ? '<pane ySplit="' + sh.freeze + '" topLeftCell="A' + (sh.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews>'
      + '<sheetFormatPr defaultRowHeight="18"/>'
      + (sh.widths ? '<cols>' + sh.widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' : '')
      + '<sheetData>' + rows + '</sheetData>'
      + (sh.autofilter ? '<autoFilter ref="' + sh.autofilter + '"/>' : '')
      + (sh.merges && sh.merges.length ? '<mergeCells count="' + sh.merges.length + '">' + sh.merges.map(r => '<mergeCell ref="' + r + '"/>').join('') + '</mergeCells>' : '')
      + (dv.length ? '<dataValidations count="' + dv.length + '">' + dv.map(v => '<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Pick from the list" error="Please choose one of the options in the list." sqref="' + colName(v.col) + v.from + ':' + colName(v.col) + v.to + '"><formula1>"' + X(v.list.join(',')) + '"</formula1></dataValidation>').join('') + '</dataValidations>' : '')
      + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/></worksheet>';
  };
  const font = (b, i, color, sz) => '<font>' + (b ? '<b/>' : '') + (i ? '<i/>' : '') + '<sz val="' + (sz || 11) + '"/>' + (color ? '<color rgb="FF' + color + '"/>' : '') + '<name val="Calibri"/></font>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<fonts count="6">' + font() + font(1, 0, 'FFFFFF') + font(0, 1, '6B7280') + font(1) + font(1, 0, '111827', 16) + font(0, 0, '374151') + '</fonts>'
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF111827"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill></fills>'
    + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFE5E7EB"/></left><right style="thin"><color rgb="FFE5E7EB"/></right><top style="thin"><color rgb="FFE5E7EB"/></top><bottom style="thin"><color rgb="FFE5E7EB"/></bottom><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="7">'
    + '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="49" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"><alignment vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="49" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>'
    + '<xf numFmtId="49" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="49" fontId="4" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"><alignment vertical="center"/></xf>'
    + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + X(String(s.name).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/styles.xml', data: styles },
    ...sheets.map((s, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sx({ ...s, active: i === 0 }) })),
  ];
  return zip(files);
}

/* ---------- Word ----------
   blocks: { h: 'Heading' } | { p: 'Paragraph', small?, bold?, center? } | { table: { head: [..], rows: [[..]], widths: [percent..] } } | { gap: true } */
function docx(blocks, o = {}) {
  const run = (t, p = {}) => '<w:r><w:rPr>' + (p.b ? '<w:b/>' : '') + (p.color ? '<w:color w:val="' + p.color + '"/>' : '') + '<w:sz w:val="' + (p.sz || 21) + '"/></w:rPr><w:t xml:space="preserve">' + X(t) + '</w:t></w:r>';
  const para = (t, p = {}) => '<w:p><w:pPr><w:spacing w:before="' + (p.before || 0) + '" w:after="' + (p.after == null ? 120 : p.after) + '"/>' + (p.center ? '<w:jc w:val="center"/>' : '') + '</w:pPr>' + run(t, p) + '</w:p>';
  const cell = (t, w, p = {}) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (p.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + p.fill + '"/>' : '') + '<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="60" w:after="60"/>' + (p.right ? '<w:jc w:val="right"/>' : '') + '</w:pPr>' + run(t, { b: p.b, color: p.color, sz: 19 }) + '</w:p></w:tc>';
  const W = 10400; // usable width in twips on A4 with 0.6 inch margins
  const body = blocks.map(b => {
    if (b.h) return para(b.h, { b: true, sz: b.big ? 40 : 28, color: '111827', before: b.big ? 0 : 240, after: b.big ? 60 : 100 });
    if (b.p != null) return para(b.p, { sz: b.small ? 17 : 21, color: b.small ? '6B7280' : '374151', b: b.bold, center: b.center });
    if (b.gap) return para('', { after: 60 });
    if (b.table) {
      const t = b.table, ws = (t.widths || t.head.map(() => 100 / t.head.length)).map(w => Math.round(W * w / 100));
      const bd = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="D1D5DB"/>').join('') + '</w:tblBorders>';
      return '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/>' + bd + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + ws.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>'
        + '<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' + t.head.map((x, i) => cell(x, ws[i], { fill: '111827', color: 'FFFFFF', b: true, right: t.right && t.right.includes(i) })).join('') + '</w:tr>'
        + t.rows.map((r, ri) => '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map((x, i) => cell(x, ws[i], { fill: r.group ? 'FEF3C7' : ri % 2 ? 'F9FAFB' : '', b: r.group || (t.bold && t.bold.includes(i)), right: t.right && t.right.includes(i) })).join('') + '</w:tr>').join('') + '</w:tbl>' + para('', { after: 80 });
    }
    return '';
  }).join('');
  const foot = '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>' + run(o.footer || '', { sz: 16, color: '9CA3AF' }) + '</w:p></w:ftr>';
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body + '<w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="750" w:bottom="1000" w:left="750" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>';
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>' },
    { name: 'word/document.xml', data: doc }, { name: 'word/footer1.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + foot },
  ]);
}

/* ---------- PDF (A4, Helvetica) ---------- */
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const pdfText = s => String(s == null ? '' : s).replace(/₦/g, 'NGN ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
const tw = (s, size, bold) => { let w = 0; for (const ch of s) w += HW[ch.charCodeAt(0) - 32] || 556; return w * size / 1000 * (bold ? 1.06 : 1); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
function wrap(text, size, width, bold) {
  const out = []; let line = '';
  for (const word of pdfText(text).split(/\s+/)) {
    if (!word) continue; const t = line ? line + ' ' + word : word;
    if (tw(t, size, bold) <= width) { line = t; continue; }
    if (line) out.push(line); line = word;
    while (tw(line, size, bold) > width && line.length > 1) { let k = line.length - 1; while (k > 1 && tw(line.slice(0, k), size, bold) > width) k--; out.push(line.slice(0, k)); line = line.slice(k); }
  }
  if (line) out.push(line); return out.length ? out : [''];
}
function pdf(blocks, o = {}) {
  const PW = 595.28, PH = 841.89, M = 40, CW = PW - 2 * M, pages = []; let ops = [], y = PH - M - 10;
  const newPage = () => { pages.push(ops.join('\n')); ops = []; y = PH - M - 10; };
  const text = (s, x, yy, size, bold, rgb) => ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + (rgb || '0.2 0.22 0.27') + ' rg ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' Td (' + esc(s) + ') Tj ET');
  const rect = (x, yy, w, h, rgb) => ops.push(rgb + ' rg ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f');
  const line = (x1, y1, x2, y2) => ops.push('0.82 0.84 0.86 RG 0.5 w ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S');
  for (const b of blocks) {
    if (b.h) { const size = b.big ? 22 : 14; if (y < M + size * 3) newPage(); if (!b.big) y -= 8; for (const l of wrap(b.h, size, CW, true)) { text(l, M, y - size, size, true, '0.07 0.09 0.15'); y -= size * 1.25; } y -= 4; }
    else if (b.p != null) { const size = b.small ? 8.5 : 10.5; for (const l of wrap(b.p, size, CW, b.bold)) { if (y < M + 20) newPage(); text(l, b.center ? M + (CW - tw(l, size, b.bold)) / 2 : M, y - size, size, b.bold, b.small ? '0.42 0.45 0.5' : '0.22 0.25 0.32'); y -= size * 1.45; } y -= 3; }
    else if (b.page) newPage();
    else if (b.gap) y -= 8;
    else if (b.table) {
      const t = b.table, ws = (t.widths || t.head.map(() => 100 / t.head.length)).map(w => CW * w / 100), size = 9, pad = 5, lead = size * 1.35;
      const rowH = cells => Math.max(...cells.map((c, i) => wrap(c, size, ws[i] - 2 * pad, false).length)) * lead + 2 * pad - 2;
      const drawRow = (cells, kind, idx) => {
        const h = rowH(cells); if (y - h < M + 24) { newPage(); if (kind !== 'head') drawRow(t.head, 'head'); }
        const top = y; if (kind === 'head') rect(M, top - h, CW, h, '0.07 0.09 0.15'); else if (cells.group) rect(M, top - h, CW, h, '0.996 0.953 0.78'); else if (idx % 2) rect(M, top - h, CW, h, '0.976 0.98 0.984');
        let x = M; cells.forEach((c, i) => { const ls = wrap(c, size, ws[i] - 2 * pad, kind === 'head' || cells.group); ls.forEach((l, k) => { const rx = t.right && t.right.includes(i) ? x + ws[i] - pad - tw(l, size, kind === 'head') : x + pad; text(l, rx, top - pad - size - k * lead + 2, size, kind === 'head' || cells.group || (t.bold && t.bold.includes(i)), kind === 'head' ? '1 1 1' : '0.12 0.14 0.2'); }); x += ws[i]; });
        line(M, top - h, M + CW, top - h); y -= h;
      };
      drawRow(t.head, 'head'); t.rows.forEach((r, i) => drawRow(r, 'row', i)); y -= 10;
    }
  }
  pages.push(ops.join('\n'));
  const n = pages.length, objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = '<< /Type /Pages /Kids [' + pages.map((_, i) => (5 + i * 2) + ' 0 R').join(' ') + '] /Count ' + n + ' >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((c, i) => {
    const foot = 'BT /F1 8 Tf 0.6 0.62 0.66 rg ' + M + ' 24 Td (' + esc(pdfText(o.footer || '')) + ') Tj ET\nBT /F1 8 Tf 0.6 0.62 0.66 rg ' + (PW - M - 50) + ' 24 Td (Page ' + (i + 1) + ' of ' + n + ') Tj ET';
    const stream = c + '\n' + foot;
    objs[5 + i * 2] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>';
    objs[6 + i * 2] = '<< /Length ' + Buffer.byteLength(stream, 'latin1') + ' >>\nstream\n' + stream + '\nendstream';
  });
  let out = '%PDF-1.4\n'; const offs = [];
  for (let i = 1; i < objs.length; i++) { offs[i] = Buffer.byteLength(out, 'latin1'); out += i + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
  const xr = Buffer.byteLength(out, 'latin1');
  out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n' + offs.slice(1).map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF';
  return Buffer.from(out, 'latin1');
}

module.exports = { zip, xlsx, docx, pdf, csv, crc32, colName };
