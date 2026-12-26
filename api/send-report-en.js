const ADVISOR_EMAIL = "info@sandrawangbiz.com";
const SURVEY_URL = "https://blueprint-financial-tools.vercel.app/en/financial-aid-survey/";
const { buildReportPdf } = require("./_report-pdf");

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function esc(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || "");
}

function submittedTime(value) {
  const date = value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return safeDate.toLocaleString("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function metricCard(item, index) {
  const primary = index < 2;
  const bg = primary ? "#176b4f" : index < 4 ? "#f6f8f5" : "#ffffff";
  const color = primary ? "#ffffff" : "#14231b";
  return `<td style="width:50%;padding:6px;vertical-align:top;"><div style="min-height:82px;background:${bg};color:${color};border:1px solid #d9e1dc;padding:15px 16px;"><div style="font-size:12px;font-weight:700;">${esc(item.label)}</div><div style="margin-top:9px;font-size:22px;font-weight:800;line-height:1.15;">${esc(item.value)}</div></div></td>`;
}

function inputRow(item) {
  return `<tr><th style="width:44%;background:#f4f7f5;text-align:left;padding:10px 8px;border-bottom:1px solid #d9e1dc;font-size:13px;">${esc(item.label)}</th><td style="background:#ffffff;padding:10px 8px;border-bottom:1px solid #d9e1dc;font-size:13px;font-weight:700;">${esc(item.value)}</td></tr>`;
}

function htmlReport(data, fallbackReport) {
  const report = data && typeof data === "object" ? data : {};
  const inputs = Array.isArray(report.inputs) ? report.inputs : [];
  const metrics = Array.isArray(report.metrics) ? report.metrics : [];
  const table = report.table && typeof report.table === "object" ? report.table : {};
  const headers = Array.isArray(table.headers) ? table.headers : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const cards = [];
  for (let i = 0; i < metrics.length; i += 2) {
    cards.push(`<tr>${metricCard(metrics[i], i)}${metrics[i + 1] ? metricCard(metrics[i + 1], i + 1) : "<td></td>"}</tr>`);
  }
  const tableHtml = headers.length && rows.length
    ? `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;font-size:13px;"><thead><tr>${headers.map((h) => `<th style="background:#f4f7f5;text-align:left;padding:10px 8px;border-bottom:1px solid #d9e1dc;">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((row, rowIndex) => `<tr>${row.map((cell, cellIndex) => { const total = rowIndex === rows.length - 1 || cellIndex === row.length - 1; return `<td style="background:${total ? "#fff8eb" : "#ffffff"};padding:10px 8px;border-bottom:1px solid #d9e1dc;text-align:${cellIndex ? "right" : "left"};font-weight:${total ? "800" : "600"};white-space:nowrap;">${esc(cell)}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`
    : `<pre style="white-space:pre-wrap;font-family:Arial,sans-serif;font-size:14px;background:#f6f8f5;border:1px solid #d9e1dc;padding:18px;">${esc(fallbackReport)}</pre>`;
  const inputsHtml = inputs.length
    ? `<div style="padding:22px 24px 8px;"><h2 style="margin:0 0 12px;font-size:18px;">Input Data</h2><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;">${inputs.map(inputRow).join("")}</table></div>`
    : "";

  return `<div style="margin:0;background:#f6faf8;font-family:Arial,sans-serif;color:#14231b;line-height:1.55;"><div style="max-width:760px;margin:0 auto;background:#ffffff;border:1px solid #d9e1dc;"><div style="background:#176b4f;color:#fff;padding:26px 30px;"><div style="font-size:13px;font-weight:700;">Planning Report</div><h1 style="margin:8px 0 0;font-size:28px;line-height:1.1;">College Cost Planning Report</h1><div style="margin-top:10px;font-size:15px;">${esc(report.summary || "College Cost Planning")} | ${esc(report.modeLabel || "")}</div></div>${inputsHtml}<div style="padding:24px 24px 8px;"><h2 style="margin:0 0 12px;font-size:18px;">Results</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">${cards.join("")}</table></div><div style="padding:8px 24px 24px;"><h2 style="margin:10px 0 12px;font-size:18px;">Annual Cost Table</h2>${tableHtml}</div><div style="margin:0 24px 18px;padding:18px;background:#eaf4f0;border-left:5px solid #176b4f;"><h2 style="margin:0 0 8px;font-size:18px;">Want to know if your college fund is on track?</h2><p style="margin:0 0 14px;font-size:14px;">Book a free first consultation. We can review your child age, projected college costs, current savings, and the monthly funding gap.</p><div style="font-weight:800;color:#176b4f;margin-bottom:12px;">A CFP® professional will help you analyze this report.</div></div><div style="margin:0 24px 18px;padding:18px;background:#f6f8f5;border:1px solid #d9e1dc;"><h2 style="margin:0 0 8px;font-size:18px;">Next Step: Complete the College Financial Aid Assessment</h2><p style="margin:0 0 14px;font-size:14px;">If you want help with FAFSA, CSS Profile, or need-based aid planning, complete this assessment before your consultation so we can prepare.</p><a href="${SURVEY_URL}" style="display:inline-block;background:#176b4f;color:#fff;text-decoration:none;font-weight:800;padding:11px 16px;">Complete the Assessment</a></div><div style="margin:0 24px 24px;padding:14px 16px;background:#fff8eb;border:1px solid #ecd9b6;font-size:13px;"><strong>Disclaimer:</strong> This report is for educational and preliminary planning purposes only. It is not financial, investment, tax, or legal advice. Actual college costs, investment returns, and savings needs may vary.<div style="margin-top:8px;color:#176b4f;font-weight:700;">A CFP® professional will help you analyze this report.</div><div style="margin-top:8px;font-size:11px;color:#666;">Certified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.</div></div></div></div>`;
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function sendResend(apiKey, payload) {
  return fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.end();
  if (req.method !== "POST") return json(res, 405, { ok: false, message: "Method not allowed." });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_FROM_EMAIL || "College Planning Tool <onboarding@resend.dev>";
  if (!apiKey) return json(res, 500, { ok: false, message: "Email service is not configured." });

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return json(res, 400, { ok: false, message: "Invalid request." });
  }

  const email = String(body.email || "").trim();
  const report = String(body.report || "").trim();
  if (!isEmail(email) || !body.consent || !report) {
    return json(res, 400, { ok: false, message: "Please enter a valid email and keep the consent box checked." });
  }

  const reportData = body.reportData && typeof body.reportData === "object" ? body.reportData : null;
  const time = submittedTime(body.createdAt);
  const testMode = from.includes("onboarding@resend.dev");
  const reportPdf = buildReportPdf({
    lang: "en",
    title: "College Cost Planning Report",
    summary: (reportData && reportData.summary) || "College Cost Planning",
    inputs: (reportData && reportData.inputs) || [],
    metrics: (reportData && reportData.metrics) || [],
    note: null,
    tableTitle: "Annual Cost Table",
    table: Object.assign({ totalLastRow: true }, reportData && reportData.table ? reportData.table : { headers: [], rows: [] }),
    disclaimer: "Disclaimer: This report is for educational and preliminary planning purposes only. It is not financial, investment, tax, or legal advice. Actual college costs, investment returns, and savings needs may vary.",
  });
  const reportResponse = await sendResend(apiKey, {
    from,
    to: [email],
    cc: testMode ? undefined : [ADVISOR_EMAIL],
    subject: "Your College Cost Planning Report",
    html: htmlReport(reportData, report),
    text: `${report}\n\nA CFP® professional will help you analyze this report.\n\nCertified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.`,
    attachments: [{ filename: "college-report-en.pdf", content: reportPdf.toString("base64") }],
  });

  if (!reportResponse.ok) {
    const error = await reportResponse.text();
    console.error("Resend English report error:", error);
    return json(res, 502, { ok: false, message: `Report could not be sent. Resend: ${error.slice(0, 180)}` });
  }

  if (!testMode) {
    const leadText = `Email: ${email}\nTime submitted: ${time}\nReport type: ${reportData ? reportData.modeLabel : body.mode}\nLead list row: ${email} | ${time}`;
    const leadResponse = await sendResend(apiKey, {
      from,
      to: [ADVISOR_EMAIL],
      subject: "New English college planning lead",
      html: `<div style="font-family:Arial,sans-serif;"><h2>New English college planning lead</h2><p><b>Email:</b> ${esc(email)}</p><p><b>Time submitted:</b> ${esc(time)}</p><p><b>Report type:</b> ${esc(reportData ? reportData.modeLabel : body.mode)}</p><p>${esc(email)} | ${esc(time)}</p></div>`,
      text: leadText,
    });
    if (!leadResponse.ok) console.error("Resend English lead error:", await leadResponse.text());
  }

  return json(res, 200, {
    ok: true,
    message: testMode ? "Test email sent. Verify the sending domain before public use." : "Your report has been emailed. We also received a report copy and lead notification.",
  });
};
