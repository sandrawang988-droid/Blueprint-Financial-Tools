// Shared white-label PDF report builder (no branding).
// No dependencies: writes a small, valid PDF by hand so the emailed
// attachment matches the clean web/email report design (dark green
// header, result cards, alternating tables, highlighted total row).
// Chinese text uses the standard PDF CJK font STSong-Light
// (UniGB-UCS2-H), which Acrobat/Chrome render without embedding.

const PAGE_W = 612; // US Letter
const PAGE_H = 792;
const MARGIN = 47;
const CONTENT_W = PAGE_W - MARGIN * 2;

const COLORS = {
  dark: [0.07, 0.23, 0.18], // #123B2F
  green: [0.11, 0.48, 0.35], // #1B7A5A
  light: [0.92, 0.96, 0.94], // #EAF5F0
  pale: [0.96, 0.98, 0.97],
  grey: [0.35, 0.42, 0.39],
  line: [0.84, 0.90, 0.87],
  gold: [0.79, 0.63, 0.15],
  white: [1, 1, 1],
  ink: [0.08, 0.14, 0.11],
  warnBg: [1, 0.97, 0.92],
};

function isCjk(ch) {
  const c = ch.codePointAt(0);
  return c > 0x2e7f;
}

// Rough text width estimate (points) for Helvetica / full-width CJK.
function textWidth(str, size, bold) {
  let w = 0;
  for (const ch of String(str)) {
    if (isCjk(ch)) w += size;
    else if ("ilj.,:;'|! ".includes(ch)) w += size * 0.3;
    else if ("mwMW@%".includes(ch)) w += size * 0.85;
    else if (ch >= "A" && ch <= "Z") w += size * 0.68;
    else w += size * 0.55;
  }
  return bold ? w * 1.04 : w;
}

function wrapText(str, size, maxWidth, bold) {
  const text = String(str == null ? "" : str).replace(/\s+/g, " ").trim();
  if (!text) return [];
  const lines = [];
  let line = "";
  for (const ch of text) {
    const trial = line + ch;
    if (line && textWidth(trial, size, bold) > maxWidth) {
      // Prefer breaking at a space for Latin text.
      const cut = line.lastIndexOf(" ");
      if (cut > line.length * 0.5 && !isCjk(ch)) {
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

function pdfEscapeLatin(str) {
  return String(str)
    .replace(/®/g, "\xae")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function utf16Hex(str) {
  let hex = "";
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).padStart(4, "0");
  }
  return hex.toUpperCase();
}

class PdfDoc {
  constructor() {
    this.pages = [];
    this.ops = [];
    this.y = PAGE_H - MARGIN;
  }
  newPage() {
    this.pages.push(this.ops.join("\n"));
    this.ops = [];
    this.y = PAGE_H - MARGIN;
  }
  ensure(space) {
    if (this.y - space < 42) this.newPage();
  }
  color(c, stroke) {
    this.ops.push(`${c[0]} ${c[1]} ${c[2]} ${stroke ? "RG" : "rg"}`);
  }
  rect(x, yTop, w, h, fill, strokeColor) {
    if (fill) this.color(fill);
    if (strokeColor) {
      this.color(strokeColor, true);
      this.ops.push("0.8 w");
    }
    const mode = fill && strokeColor ? "B" : fill ? "f" : "S";
    this.ops.push(`${x.toFixed(1)} ${(yTop - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${mode}`);
  }
  roundRect(x, yTop, w, h, r, fill, strokeColor) {
    const y = yTop - h;
    const k = 0.5523 * r;
    if (fill) this.color(fill);
    if (strokeColor) {
      this.color(strokeColor, true);
      this.ops.push("0.8 w");
    }
    const p = [
      `${(x + r).toFixed(1)} ${y.toFixed(1)} m`,
      `${(x + w - r).toFixed(1)} ${y.toFixed(1)} l`,
      `${(x + w - r + k).toFixed(1)} ${y.toFixed(1)} ${(x + w).toFixed(1)} ${(y + r - k).toFixed(1)} ${(x + w).toFixed(1)} ${(y + r).toFixed(1)} c`,
      `${(x + w).toFixed(1)} ${(y + h - r).toFixed(1)} l`,
      `${(x + w).toFixed(1)} ${(y + h - r + k).toFixed(1)} ${(x + w - r + k).toFixed(1)} ${(y + h).toFixed(1)} ${(x + w - r).toFixed(1)} ${(y + h).toFixed(1)} c`,
      `${(x + r).toFixed(1)} ${(y + h).toFixed(1)} l`,
      `${(x + r - k).toFixed(1)} ${(y + h).toFixed(1)} ${x.toFixed(1)} ${(y + h - r + k).toFixed(1)} ${x.toFixed(1)} ${(y + h - r).toFixed(1)} c`,
      `${x.toFixed(1)} ${(y + r).toFixed(1)} l`,
      `${x.toFixed(1)} ${(y + r - k).toFixed(1)} ${(x + r - k).toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)} c`,
      "h",
      fill && strokeColor ? "B" : fill ? "f" : "S",
    ];
    this.ops.push(p.join("\n"));
  }
  line(x1, y1, x2, y2, color, width) {
    this.color(color, true);
    this.ops.push(`${width || 0.8} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
  }
  // Draw one line of text. align: left | right | center (x is anchor).
  text(str, x, yTop, size, opts) {
    const o = opts || {};
    const s = String(str == null ? "" : str);
    if (!s) return;
    const bold = !!o.bold;
    const w = textWidth(s, size, bold);
    let tx = x;
    if (o.align === "right") tx = x - w;
    if (o.align === "center") tx = x - w / 2;
    this.color(o.color || COLORS.ink);
    const cjk = [...s].some(isCjk);
    const font = cjk ? "F3" : bold ? "F2" : "F1";
    const shown = cjk ? `<${utf16Hex(s)}>` : `(${pdfEscapeLatin(s)})`;
    this.ops.push(
      `BT /${font} ${size} Tf ${tx.toFixed(1)} ${(yTop - size).toFixed(1)} Td ${shown} Tj ET`
    );
  }
  wrapped(str, x, yTop, size, maxWidth, opts) {
    const o = opts || {};
    const lines = wrapText(str, size, maxWidth, o.bold);
    lines.forEach((ln, i) => {
      this.text(ln, x, yTop - i * (size * 1.35), size, o);
    });
    return lines.length * size * 1.35;
  }
  build(title) {
    this.pages.push(this.ops.join("\n"));
    const objects = [];
    const add = (body) => {
      objects.push(body);
      return objects.length; // 1-based object number
    };
    // Reserve: 1 catalog, 2 pages, 3-5 fonts; pages/content after.
    const pageObjNums = this.pages.map((_, i) => 7 + i * 2);
    const contentObjNums = this.pages.map((_, i) => 8 + i * 2);
    add("<< /Type /Catalog /Pages 2 0 R >>");
    add(
      `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${this.pages.length} >>`
    );
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    add(
      "<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H " +
        "/DescendantFonts [6 0 R] >>"
    );
    add(
      "<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light " +
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 2 >> /DW 1000 " +
        "/FontDescriptor << /Type /FontDescriptor /FontName /STSong-Light /Flags 6 " +
        "/FontBBox [0 -200 1000 900] /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >> >>"
    );
    this.pages.forEach((content, i) => {
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> ` +
          `/Contents ${contentObjNums[i]} 0 R >>`
      );
      const stream = Buffer.from(content, "latin1");
      add({ stream });
    });
    const infoNum = objects.length + 1;
    const safeTitle = pdfEscapeLatin(title || "Planning Report");
    objects.push(
      `<< /Title (${safeTitle}) /Author (Planning Report) /Creator (Planning Report) >>`
    );

    const chunks = [Buffer.from("%PDF-1.4\n", "latin1")];
    let offset = chunks[0].length;
    const offsets = [];
    objects.forEach((body, i) => {
      offsets.push(offset);
      let buf;
      if (typeof body === "string") {
        buf = Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, "latin1");
      } else {
        const head = Buffer.from(
          `${i + 1} 0 obj\n<< /Length ${body.stream.length} >>\nstream\n`,
          "latin1"
        );
        const tail = Buffer.from("\nendstream\nendobj\n", "latin1");
        buf = Buffer.concat([head, body.stream, tail]);
      }
      chunks.push(buf);
      offset += buf.length;
    });
    const xrefPos = offset;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach((o) => {
      xref += `${String(o).padStart(10, "0")} 00000 n \n`;
    });
    xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoNum} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    chunks.push(Buffer.from(xref, "latin1"));
    return Buffer.concat(chunks);
  }
}

function sectionTitle(doc, title) {
  doc.ensure(34);
  doc.text(title, MARGIN, doc.y, 13, { bold: true, color: COLORS.green });
  doc.line(MARGIN, doc.y - 17, MARGIN + 58, doc.y - 17, COLORS.gold, 1.8);
  doc.y -= 30;
}

// opts: { lang, title, subtitle, summary, inputs:[{label,value}],
//         metrics:[{label,value}], tableTitle, table:{headers,rows,totalLastRow},
//         note, disclaimer }
function buildReportPdf(opts) {
  const zh = opts.lang === "zh";
  const doc = new PdfDoc();

  // Header band
  doc.rect(0, PAGE_H, PAGE_W, 84, COLORS.dark);
  doc.rect(0, PAGE_H - 84, PAGE_W, 5, COLORS.gold);
  const titleLines = wrapText(opts.title, 21, CONTENT_W, true);
  titleLines.slice(0, 2).forEach((ln, i) => {
    doc.text(ln, MARGIN, PAGE_H - 30 - i * 26, 21, {
      bold: true, color: COLORS.white,
    });
  });
  const dateStr = new Date().toLocaleDateString(zh ? "zh-CN" : "en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "long", day: "numeric",
  });
  doc.text(dateStr, MARGIN, PAGE_H - 30 - Math.min(titleLines.length, 2) * 26, 9.5, {
    color: [0.75, 0.89, 0.83],
  });
  doc.y = PAGE_H - 112;
  if (opts.summary) {
    const h = doc.wrapped(opts.summary, MARGIN, doc.y, 10.5, CONTENT_W, { color: COLORS.grey });
    doc.y -= h + 12;
  }

  // Result cards (2 per row)
  const metrics = Array.isArray(opts.metrics) ? opts.metrics.slice(0, 6) : [];
  if (metrics.length) {
    sectionTitle(doc, zh ? "测算结果" : "Results");
    const gap = 14;
    const cardW = (CONTENT_W - gap) / 2;
    const cardH = 58;
    metrics.forEach((item, i) => {
      if (i % 2 === 0) doc.ensure(cardH + 12);
      const x = MARGIN + (i % 2) * (cardW + gap);
      const top = doc.y;
      doc.roundRect(x, top, cardW, cardH, 8, COLORS.light, COLORS.line);
      doc.rect(x + 8, top, cardW - 16, 4, COLORS.green);
      const labelLines = wrapText(String(item.label || "").toUpperCase(), 8.5, cardW - 26, true);
      labelLines.slice(0, 2).forEach((ln, j) =>
        doc.text(ln, x + 13, top - 14 - j * 11, 8.5, { bold: true, color: COLORS.grey })
      );
      const value = String(item.value == null ? "" : item.value);
      const vSize = textWidth(value, 21, true) > cardW - 26 ? 16 : 21;
      doc.text(value, x + 13, top - 29, vSize, { bold: true, color: COLORS.dark });
      if (i % 2 === 1 || i === metrics.length - 1) doc.y -= cardH + 12;
    });
    doc.y -= 4;
  }

  // Note / status box
  if (opts.note) {
    const lines = wrapText(opts.note, 10.5, CONTENT_W - 28, true);
    const boxH = lines.length * 15 + 18;
    doc.ensure(boxH + 14);
    doc.roundRect(MARGIN, doc.y, CONTENT_W, boxH, 8, COLORS.warnBg, COLORS.line);
    doc.rect(MARGIN, doc.y, 5, boxH, COLORS.gold);
    lines.forEach((ln, i) =>
      doc.text(ln, MARGIN + 16, doc.y - 12 - i * 15, 10.5, { bold: true, color: COLORS.dark })
    );
    doc.y -= boxH + 12;
  }

  // Inputs (two label/value pairs per row)
  const inputs = Array.isArray(opts.inputs) ? opts.inputs : [];
  if (inputs.length) {
    sectionTitle(doc, zh ? "输入资料" : "Your Inputs");
    const colW = CONTENT_W / 2;
    for (let i = 0; i < inputs.length; i += 2) {
      doc.ensure(24);
      const rowIndex = i / 2;
      if (rowIndex % 2 === 0) doc.rect(MARGIN, doc.y + 4, CONTENT_W, 22, COLORS.pale);
      [inputs[i], inputs[i + 1]].forEach((item, j) => {
        if (!item) return;
        const x = MARGIN + j * colW;
        doc.text(String(item.label || ""), x + 9, doc.y, 9.5, { color: COLORS.grey });
        doc.text(String(item.value == null ? "" : item.value), x + colW - 9, doc.y, 9.5, {
          bold: true, color: COLORS.dark, align: "right",
        });
      });
      doc.y -= 22;
    }
    doc.y -= 14;
  }

  // Data table
  const table = opts.table || {};
  const headers = Array.isArray(table.headers) ? table.headers : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  if (headers.length && rows.length) {
    if (opts.tableTitle) sectionTitle(doc, opts.tableTitle);
    const n = headers.length;
    const firstW = n > 3 ? CONTENT_W * 0.16 : CONTENT_W * 0.34;
    const restW = (CONTENT_W - firstW) / Math.max(n - 1, 1);
    const colX = headers.map((_, i) => (i === 0 ? MARGIN : MARGIN + firstW + (i - 1) * restW));
    const colW = headers.map((_, i) => (i === 0 ? firstW : restW));
    const drawHeader = () => {
      doc.roundRect(MARGIN, doc.y + 4, CONTENT_W, 26, 5, COLORS.dark);
      headers.forEach((h, i) => {
        if (i === 0) doc.text(String(h), colX[i] + 10, doc.y - 3, 9.5, { bold: true, color: COLORS.white });
        else doc.text(String(h), colX[i] + colW[i] - 10, doc.y - 3, 9.5, { bold: true, color: COLORS.white, align: "right" });
      });
      doc.y -= 30;
    };
    doc.ensure(60);
    drawHeader();
    rows.forEach((row, ri) => {
      const isTotal = table.totalLastRow && ri === rows.length - 1;
      if (doc.y < 96) {
        doc.newPage();
        drawHeader();
      }
      if (isTotal) doc.roundRect(MARGIN, doc.y + 4, CONTENT_W, 26, 5, COLORS.green);
      else if (ri % 2 === 0) doc.rect(MARGIN, doc.y + 4, CONTENT_W, 22, COLORS.light);
      (Array.isArray(row) ? row : []).slice(0, n).forEach((cell, ci) => {
        const color = isTotal ? COLORS.white : COLORS.dark;
        if (ci === 0) doc.text(String(cell == null ? "" : cell), colX[ci] + 10, doc.y - 3, 10, { bold: isTotal, color });
        else doc.text(String(cell == null ? "" : cell), colX[ci] + colW[ci] - 10, doc.y - 3, 10, { bold: true, color, align: "right" });
      });
      doc.y -= isTotal ? 30 : 22;
    });
    doc.y -= 14;
  }

  // Advisor analysis line (no personal name / email / phone / branding)
  doc.ensure(zh ? 118 : 105);
  const cfpLine = zh
    ? "将由 CFP® 专业人士为您分析这份报告。"
    : "A CFP® professional will help you analyze this report.";
  doc.roundRect(MARGIN, doc.y, CONTENT_W, 40, 8, COLORS.light, COLORS.line);
  doc.rect(MARGIN, doc.y, 5, 40, COLORS.green);
  doc.text(cfpLine, MARGIN + 16, doc.y - 15, 11.5, { bold: true, color: COLORS.dark });
  doc.y -= 56;

  // Chinese-only explainer: many readers do not know what CFP® means.
  // The spelled-out mark appears in its own sentence, never as a
  // parenthetical expansion/abbreviation of CFP® (CFP Board rule).
  if (zh) {
    const defTitle = "什么是 CFP®？";
    const defBody = "CFP® 专业人士是获得 CERTIFIED FINANCIAL PLANNER® 认证的财务规划专业人士，需满足教育、考试、经验和道德标准等要求，为家庭提供退休、教育、税务、投资等综合财务规划。";
    const defLines = wrapText(defBody, 9, CONTENT_W - 28, false);
    const boxH = 24 + defLines.length * 12.5 + 8;
    doc.ensure(boxH + 14);
    doc.roundRect(MARGIN, doc.y, CONTENT_W, boxH, 8, COLORS.pale, COLORS.line);
    doc.rect(MARGIN, doc.y, 5, boxH, COLORS.gold);
    doc.text(defTitle, MARGIN + 16, doc.y - 10, 11, { bold: true, color: COLORS.green });
    defLines.forEach((ln, i) =>
      doc.text(ln, MARGIN + 16, doc.y - 28 - i * 12.5, 9, { color: COLORS.dark })
    );
    doc.y -= boxH + 12;
  }

  // Disclaimer
  if (opts.disclaimer) {
    const h = doc.wrapped(opts.disclaimer, MARGIN, doc.y, 8.5, CONTENT_W, { color: COLORS.grey });
    doc.y -= h + 8;
  }
  doc.line(MARGIN, doc.y + 6, PAGE_W - MARGIN, doc.y + 6, COLORS.line, 0.8);
  doc.y -= 6;

  // CFP Board legal tagline (required on materials using the marks).
  const tagline =
    "Certified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.";
  const th = doc.wrapped(tagline, MARGIN, doc.y, 7, CONTENT_W, { color: COLORS.grey });
  doc.y -= th;

  return doc.build(opts.title);
}

module.exports = { buildReportPdf };
