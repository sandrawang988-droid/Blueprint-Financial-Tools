// Shared white-label PDF report builder (no branding).
// Uses pdfkit with an EMBEDDED subset of Noto Sans SC (see
// _report-font.js) so Chinese text renders in every PDF reader,
// including phone readers with no CJK font. The previous version
// referenced the non-embedded STSong-Light font, which showed
// "????" / blank glyphs on many devices.
// Design: dark green header, result cards, alternating tables,
// highlighted total row — matching the web/email report.

const PDFDocument = require("pdfkit");
const FONT_B64 = require("./_report-font");

const PAGE_W = 612; // US Letter
const PAGE_H = 792;
const MARGIN = 47;
const CONTENT_W = PAGE_W - MARGIN * 2;

const COLORS = {
  dark: "#123B2F",
  green: "#1B7A5A",
  light: "#EAF5F0",
  pale: "#F4FAF7",
  grey: "#596B63",
  line: "#D6E6DE",
  gold: "#C9A227",
  white: "#FFFFFF",
  ink: "#14231B",
  warnBg: "#FFF8EB",
  headerSub: "#BFE3D4",
};

function hasCjk(str) {
  for (const ch of String(str)) {
    if (ch.codePointAt(0) > 0x2e7f) return true;
  }
  return false;
}

class Report {
  constructor(title) {
    this.doc = new PDFDocument({
      size: "LETTER",
      margin: 0,
      autoFirstPage: true,
      info: { Title: title || "Planning Report", Author: "Planning Report", Creator: "Planning Report" },
    });
    this.doc.registerFont("NotoSansSC", Buffer.from(FONT_B64, "base64"));
    this.y = PAGE_H - MARGIN; // y measured from top, like the old builder
  }
  newPage() {
    this.doc.addPage();
    this.y = PAGE_H - MARGIN;
  }
  ensure(space) {
    if (this.y - space < 42) this.newPage();
  }
  fontFor(str, bold) {
    if (hasCjk(str)) return "NotoSansSC";
    return bold ? "Helvetica-Bold" : "Helvetica";
  }
  width(str, size, bold) {
    this.doc.font(this.fontFor(str, bold)).fontSize(size);
    return this.doc.widthOfString(String(str));
  }
  wrap(str, size, maxWidth, bold) {
    const text = String(str == null ? "" : str).replace(/\s+/g, " ").trim();
    if (!text) return [];
    const lines = [];
    let line = "";
    for (const ch of text) {
      const trial = line + ch;
      if (line && this.width(trial, size, bold) > maxWidth) {
        const cut = line.lastIndexOf(" ");
        if (cut > line.length * 0.5 && !hasCjk(ch)) {
          lines.push(line.slice(0, cut));
          line = line.slice(cut + 1) + ch;
        } else {
          lines.push(line);
          line = ch === " " ? "" : ch;
        }
      } else {
        line = trial;
      }
    }
    if (line.trim()) lines.push(line);
    return lines;
  }
  rect(x, yTop, w, h, fill, stroke) {
    const d = this.doc;
    d.rect(x, PAGE_H - yTop, w, h);
    if (fill && stroke) d.fillAndStroke(fill, stroke);
    else if (fill) d.fill(fill);
    else if (stroke) d.stroke(stroke);
  }
  roundRect(x, yTop, w, h, r, fill, stroke) {
    const d = this.doc;
    d.roundedRect(x, PAGE_H - yTop, w, h, r);
    if (fill && stroke) { d.lineWidth(0.8); d.fillAndStroke(fill, stroke); }
    else if (fill) d.fill(fill);
    else if (stroke) d.stroke(stroke);
  }
  line(x1, y1, x2, y2, color, width) {
    this.doc.moveTo(x1, PAGE_H - y1).lineTo(x2, PAGE_H - y2)
      .lineWidth(width || 0.8).stroke(color);
  }
  // One line of text; yTop is distance from page top to text top.
  text(str, x, yTop, size, opts) {
    const o = opts || {};
    const s = String(str == null ? "" : str);
    if (!s) return;
    const w = this.width(s, size, o.bold);
    let tx = x;
    if (o.align === "right") tx = x - w;
    if (o.align === "center") tx = x - w / 2;
    this.doc.font(this.fontFor(s, o.bold)).fontSize(size)
      .fillColor(o.color || COLORS.ink)
      .text(s, tx, PAGE_H - yTop, { lineBreak: false });
  }
  wrapped(str, x, yTop, size, maxWidth, opts) {
    const o = opts || {};
    const lines = this.wrap(str, size, maxWidth, o.bold);
    lines.forEach((ln, i) => this.text(ln, x, yTop - i * size * 1.35, size, o));
    return lines.length * size * 1.35;
  }
  sectionTitle(title) {
    this.ensure(34);
    this.text(title, MARGIN, this.y, 13, { bold: true, color: COLORS.green });
    this.line(MARGIN, this.y - 17, MARGIN + 58, this.y - 17, COLORS.gold, 1.8);
    this.y -= 30;
  }
  finish() {
    return new Promise((resolve, reject) => {
      const chunks = [];
      this.doc.on("data", (c) => chunks.push(c));
      this.doc.on("end", () => resolve(Buffer.concat(chunks)));
      this.doc.on("error", reject);
      this.doc.end();
    });
  }
}

// opts: { lang, title, summary, inputs:[{label,value}],
//         metrics:[{label,value}], tableTitle,
//         table:{headers,rows,totalLastRow}, note, disclaimer }
// Returns a Promise<Buffer> (pdfkit is stream-based) — callers await it.
async function buildReportPdf(opts) {
  const zh = opts.lang === "zh";
  const r = new Report(opts.title);

  // Header band
  r.rect(0, PAGE_H, PAGE_W, 84, COLORS.dark);
  r.rect(0, PAGE_H - 84, PAGE_W, 5, COLORS.gold);
  const titleLines = r.wrap(opts.title, 21, CONTENT_W, true);
  titleLines.slice(0, 2).forEach((ln, i) => {
    r.text(ln, MARGIN, PAGE_H - 30 - i * 26, 21, { bold: true, color: COLORS.white });
  });
  const dateStr = new Date().toLocaleDateString(zh ? "zh-CN" : "en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "long", day: "numeric",
  });
  r.text(dateStr, MARGIN, PAGE_H - 30 - Math.min(titleLines.length, 2) * 26, 9.5, {
    color: COLORS.headerSub,
  });
  r.y = PAGE_H - 112;
  if (opts.summary) {
    const h = r.wrapped(opts.summary, MARGIN, r.y, 10.5, CONTENT_W, { color: COLORS.grey });
    r.y -= h + 12;
  }

  // Result cards (2 per row)
  const metrics = Array.isArray(opts.fields) && opts.fields.length ? opts.fields : (Array.isArray(opts.metrics) ? opts.metrics : []);
  // Big headline figure + caption + summary sentence (website order)
  if (opts.bigValue) {
    r.ensure(96);
    r.sectionTitle(opts.heading || (zh ? "估算结果" : "Estimated result"));
    r.text(String(opts.bigValue), MARGIN, r.y, 34, { bold: true, color: COLORS.dark });
    r.y -= 44;
    if (opts.bigCaption) { r.text(String(opts.bigCaption), MARGIN, r.y, 11, { bold: true, color: COLORS.green }); r.y -= 20; }
    if (opts.sentence) { const h=r.wrapped(opts.sentence, MARGIN, r.y, 10.5, CONTENT_W, {color:COLORS.grey}); r.y -= h + 14; }
  }
  if (metrics.length) {
    if(!opts.bigValue) r.sectionTitle(opts.heading || (zh ? "估算结果" : "Estimated result"));
    const gap = 14;
    const cardW = (CONTENT_W - gap) / 2;
    const cardH = 58;
    metrics.forEach((item, i) => {
      if (i % 2 === 0) r.ensure(cardH + 12);
      const x = MARGIN + (i % 2) * (cardW + gap);
      const top = r.y;
      r.roundRect(x, top, cardW, cardH, 8, COLORS.light, COLORS.line);
      r.rect(x + 8, top, cardW - 16, 4, COLORS.green);
      const labelLines = r.wrap(String(item.label || "").toUpperCase(), 8.5, cardW - 26, true);
      labelLines.slice(0, 2).forEach((ln, j) =>
        r.text(ln, x + 13, top - 14 - j * 11, 8.5, { bold: true, color: COLORS.grey })
      );
      const value = String(item.value == null ? "" : item.value);
      const vSize = r.width(value, 21, true) > cardW - 26 ? 16 : 21;
      r.text(value, x + 13, top - 29, vSize, { bold: true, color: COLORS.dark });
      if (i % 2 === 1 || i === metrics.length - 1) r.y -= cardH + 12;
    });
    r.y -= 4;
  }

  // Note / status box
  if (opts.note) {
    const lines = r.wrap(opts.note, 10.5, CONTENT_W - 28, true);
    const boxH = lines.length * 15 + 18;
    r.ensure(boxH + 14);
    r.roundRect(MARGIN, r.y, CONTENT_W, boxH, 8, COLORS.warnBg, COLORS.line);
    r.rect(MARGIN, r.y, 5, boxH, COLORS.gold);
    lines.forEach((ln, i) =>
      r.text(ln, MARGIN + 16, r.y - 12 - i * 15, 10.5, { bold: true, color: COLORS.dark })
    );
    r.y -= boxH + 12;
  }

  // Inputs (two label/value pairs per row)
  const inputs = Array.isArray(opts.inputs) ? opts.inputs : [];
  if (inputs.length) {
    r.sectionTitle(zh ? "输入资料" : "Your Inputs");
    inputs.forEach((item, i) => {
      r.ensure(24);
      if (i % 2 === 0) r.rect(MARGIN, r.y + 4, CONTENT_W, 22, COLORS.pale);
      r.text(String(item.label || ""), MARGIN + 9, r.y, 9.5, { color: COLORS.grey });
      r.text(String(item.value == null ? "" : item.value), PAGE_W - MARGIN - 9, r.y, 9.5, { bold: true, color: COLORS.dark, align: "right" });
      r.y -= 22;
    });
    r.y -= 14;
  }

  // Data table
  const table = opts.table || {};
  const headers = Array.isArray(table.headers) ? table.headers : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  if (headers.length && rows.length) {
    if (opts.tableTitle) r.sectionTitle(opts.tableTitle);
    const n = headers.length;
    const firstW = n > 3 ? CONTENT_W * 0.16 : CONTENT_W * 0.34;
    const restW = (CONTENT_W - firstW) / Math.max(n - 1, 1);
    const colX = headers.map((_, i) => (i === 0 ? MARGIN : MARGIN + firstW + (i - 1) * restW));
    const colW = headers.map((_, i) => (i === 0 ? firstW : restW));
    const drawHeader = () => {
      r.roundRect(MARGIN, r.y + 4, CONTENT_W, 26, 5, COLORS.dark);
      headers.forEach((h, i) => {
        if (i === 0) r.text(String(h), colX[i] + 10, r.y - 3, 9.5, { bold: true, color: COLORS.white });
        else r.text(String(h), colX[i] + colW[i] - 10, r.y - 3, 9.5, { bold: true, color: COLORS.white, align: "right" });
      });
      r.y -= 30;
    };
    r.ensure(60);
    drawHeader();
    rows.forEach((row, ri) => {
      const isTotal = table.totalLastRow && ri === rows.length - 1;
      if (r.y < 96) {
        r.newPage();
        drawHeader();
      }
      if (isTotal) r.roundRect(MARGIN, r.y + 4, CONTENT_W, 26, 5, COLORS.green);
      else if (ri % 2 === 0) r.rect(MARGIN, r.y + 4, CONTENT_W, 22, COLORS.light);
      (Array.isArray(row) ? row : []).slice(0, n).forEach((cell, ci) => {
        const color = isTotal ? COLORS.white : COLORS.dark;
        if (ci === 0) r.text(String(cell == null ? "" : cell), colX[ci] + 10, r.y - 3, 10, { bold: isTotal, color });
        else r.text(String(cell == null ? "" : cell), colX[ci] + colW[ci] - 10, r.y - 3, 10, { bold: true, color, align: "right" });
      });
      r.y -= isTotal ? 30 : 22;
    });
    r.y -= 14;
  }


  // Chart (stacked bar or balance line/area), matching website
  const chart = opts.chart || null;
  if (chart && chart.type === "stacked") {
    r.ensure(110);
    if (chart.title) r.sectionTitle(chart.title);
    const a = Math.max(0, Number(chart.a)||0), b = Math.max(0, Number(chart.b)||0), tot = a+b;
    const aw = tot>0 ? CONTENT_W*a/tot : 0;
    r.text(String(chart.labelA||""), MARGIN, r.y, 9.5, {bold:true,color:"#244F9E"});
    r.text(String(chart.labelB||""), PAGE_W-MARGIN, r.y, 9.5, {bold:true,color:"#B7791F",align:"right"});
    r.y -= 16;
    r.rect(MARGIN, r.y, CONTENT_W, 20, "#ECF0ED");
    if (aw>0) r.rect(MARGIN, r.y, aw, 20, "#244F9E");
    if (CONTENT_W-aw>0) r.rect(MARGIN+aw, r.y, CONTENT_W-aw, 20, "#B7791F");
    r.y -= 34;
    if (chart.valueA) r.text(String(chart.valueA), MARGIN, r.y, 9.5, {color:COLORS.grey});
    if (chart.valueB) r.text(String(chart.valueB), PAGE_W-MARGIN, r.y, 9.5, {color:COLORS.grey,align:"right"});
    r.y -= 22;
  } else if (chart && chart.type === "line" && Array.isArray(chart.points) && chart.points.length) {
    r.ensure(230);
    if (chart.title) r.sectionTitle(chart.title);
    const pts = chart.points.map(p=>({x:Number(p.x), y:Math.max(0,Number(p.y)||0)}));
    const maxY = Math.max(1, ...pts.map(p=>p.y));
    const plotX=MARGIN+8, plotW=CONTENT_W-16, plotTop=r.y, plotH=150;
    r.rect(MARGIN, plotTop, CONTENT_W, plotH+18, "#F6F8F5");
    const X=i=>plotX+(pts.length===1?0:i/(pts.length-1)*plotW);
    const Y=v=>(plotTop-plotH+18)+(v/maxY)*(plotH-36);
    // area
    const d=r.doc; d.moveTo(X(0), PAGE_H-(plotTop-plotH+4));
    pts.forEach((p,i)=>d.lineTo(X(i), PAGE_H-Y(p.y)));
    d.lineTo(X(pts.length-1), PAGE_H-(plotTop-plotH+4)); d.closePath(); d.fill("#DCEEE7");
    pts.forEach((p,i)=>{ if(i===0) d.moveTo(X(i),PAGE_H-Y(p.y)); else d.lineTo(X(i),PAGE_H-Y(p.y)); });
    d.lineWidth(2.4).stroke(COLORS.green);
    r.line(plotX, plotTop-plotH+4, plotX+plotW, plotTop-plotH+4, COLORS.line, 1);
    r.text(String(chart.yTop||""), plotX+4, plotTop-2, 9, {bold:true,color:COLORS.grey});
    r.text("$0", plotX+4, plotTop-plotH+16, 9, {bold:true,color:COLORS.grey});
    r.y = plotTop-plotH-14;
    r.text(String(chart.xStart||""), MARGIN, r.y, 9.5, {color:COLORS.grey});
    r.text(String(chart.xEnd||""), PAGE_W-MARGIN, r.y, 9.5, {color:COLORS.grey,align:"right"});
    r.y -= 24;
  }

  // Contact invitation block
  r.ensure(100);
  const contactLines = zh
    ? ["如需进一步的财务规划，请联系 WUHU Professional Services 的 CFP® 专业规划师 —", "832-819-5527 — swang@wuhupro.com"]
    : ["For further financial planning, please contact a CFP® professional", "at WUHU Professional Services — 832-819-5527 — swang@wuhupro.com"];
  r.roundRect(MARGIN, r.y, CONTENT_W, 54, 8, COLORS.light, COLORS.line);
  r.rect(MARGIN, r.y, 5, 54, COLORS.green);
  r.text(contactLines[0], MARGIN + 16, r.y - 13, 11, { bold: true, color: COLORS.dark });
  r.text(contactLines[1], MARGIN + 16, r.y - 31, 11, { bold: true, color: COLORS.green });
  r.y -= 70;

  // Disclaimer
  if (opts.disclaimer) {
    const h = r.wrapped(opts.disclaimer, MARGIN, r.y, 8.5, CONTENT_W, { color: COLORS.grey });
    r.y -= h + 8;
  }
  r.line(MARGIN, r.y + 6, PAGE_W - MARGIN, r.y + 6, COLORS.line, 0.8);

  return r.finish();
}

module.exports = { buildReportPdf };
