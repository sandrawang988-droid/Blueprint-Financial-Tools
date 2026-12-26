const ADVISOR_EMAIL = "info@sandrawangbiz.com";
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

function row(item) {
  return `<tr><th style="width:44%;background:#f4f7f5;text-align:left;padding:10px 8px;border-bottom:1px solid #d9e1dc;">${esc(item.label)}</th><td style="padding:10px 8px;border-bottom:1px solid #d9e1dc;font-weight:700;">${esc(item.value)}</td></tr>`;
}

function metric(item, index) {
  const primary = index < 2;
  return `<td style="width:50%;padding:6px;vertical-align:top;"><div style="min-height:82px;background:${primary ? "#176b4f" : "#f6f8f5"};color:${primary ? "#fff" : "#14231b"};border:1px solid #d9e1dc;padding:15px 16px;"><div style="font-size:12px;font-weight:700;">${esc(item.label)}</div><div style="margin-top:9px;font-size:22px;font-weight:800;line-height:1.15;">${esc(item.value)}</div></div></td>`;
}

function htmlReport(data, fallbackReport) {
  const report = data && typeof data === "object" ? data : {};
  const inputs = Array.isArray(report.inputs) ? report.inputs : [];
  const metrics = Array.isArray(report.metrics) ? report.metrics : [];
  const snapshot = Array.isArray(report.snapshot) ? report.snapshot : [];
  const cards = [];
  for (let i = 0; i < metrics.length; i += 2) {
    cards.push(`<tr>${metric(metrics[i], i)}${metrics[i + 1] ? metric(metrics[i + 1], i + 1) : "<td></td>"}</tr>`);
  }
  return `<div style="margin:0;background:#f6faf8;font-family:Arial,sans-serif;color:#14231b;line-height:1.55;"><div style="max-width:760px;margin:0 auto;background:#fff;border:1px solid #d9e1dc;"><div style="background:#176b4f;color:#fff;padding:26px 30px;"><div style="font-size:13px;font-weight:700;">Planning Report</div><h1 style="margin:8px 0 0;font-size:28px;line-height:1.1;">Retirement Gap Report</h1><div style="margin-top:10px;font-size:15px;">${esc(report.summary || "Retirement Gap Calculator")}</div></div><div style="padding:22px 24px 8px;"><h2 style="margin:0 0 12px;font-size:18px;">Input Data</h2><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;">${inputs.map(row).join("")}</table></div><div style="padding:24px 24px 8px;"><h2 style="margin:0 0 12px;font-size:18px;">Results</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">${cards.join("")}</table></div><div style="margin:8px 24px 18px;padding:18px;background:${report.shortfall ? "#fff1f0" : "#eef8f3"};border-left:5px solid ${report.shortfall ? "#b42318" : "#176b4f"};color:${report.shortfall ? "#8f1d14" : "#123d2f"};font-weight:800;">${esc(report.conclusion || "")}</div><div style="padding:8px 24px 24px;"><h2 style="margin:10px 0 12px;font-size:18px;">Planning Snapshot</h2><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;">${snapshot.map(row).join("")}</table></div><div style="margin:0 24px 18px;padding:18px;background:#eaf4f0;border-left:5px solid #176b4f;"><h2 style="margin:0 0 8px;font-size:18px;">Want a personalized retirement review?</h2><p style="margin:0 0 14px;font-size:14px;">Book a free first consultation. We can review your retirement spending, Social Security timing, savings rate, and planning gap.</p><div style="font-weight:800;color:#176b4f;margin-bottom:12px;">A CFP® professional will help you analyze this report.</div></div><div style="margin:0 24px 24px;padding:14px 16px;background:#fff8eb;border:1px solid #ecd9b6;font-size:13px;"><strong>Disclaimer:</strong> This report is for educational and preliminary planning purposes only. It is not investment, tax, legal, insurance, or retirement planning advice.<div style="margin-top:8px;color:#176b4f;font-weight:700;">A CFP® professional will help you analyze this report.</div><div style="margin-top:8px;font-size:11px;color:#666;">Certified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.</div></div></div></div>`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.end();
  if (req.method !== "POST") return json(res, 405, { ok: false, message: "Method not allowed." });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_FROM_EMAIL || "Retirement Planning Tool <onboarding@resend.dev>";
  if (!apiKey) return json(res, 500, { ok: false, message: "Email service is not configured." });

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return json(res, 400, { ok: false, message: "Invalid request." });
  }

  const email = String(body.email || "").trim();
  const report = String(body.report || "").trim();
  if (!isEmail(email) || !body.consent || !report) return json(res, 400, { ok: false, message: "Please enter a valid email and keep the consent box checked." });

  const reportData = body.reportData && typeof body.reportData === "object" ? body.reportData : null;
  const testMode = from.includes("onboarding@resend.dev");
  const reportPdf = buildReportPdf({
    lang: "en",
    title: "Retirement Gap Report",
    summary: (reportData && reportData.summary) || "Retirement Gap Calculator",
    inputs: (reportData && reportData.inputs) || [],
    metrics: (reportData && reportData.metrics) || [],
    note: reportData && reportData.conclusion,
    tableTitle: "Planning Snapshot",
    table: Object.assign({ totalLastRow: false }, { headers: ["Planning Snapshot", ""], rows: ((reportData && reportData.snapshot) || []).map((p) => [p.label, p.value]) }),
    disclaimer: "Disclaimer: This report is for educational and preliminary planning purposes only. It is not investment, tax, legal, insurance, or retirement planning advice.",
  });
  const reportResponse = await sendResend(apiKey, {
    from,
    to: [email],
    cc: testMode ? undefined : [ADVISOR_EMAIL],
    subject: "Your Retirement Gap Report",
    html: htmlReport(reportData, report),
    text: `${report}\n\nA CFP® professional will help you analyze this report.\n\nCertified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.`,
    attachments: [{ filename: "retirement-gap-report-en.pdf", content: reportPdf.toString("base64") }],
  });

  if (!reportResponse.ok) return json(res, 502, { ok: false, message: `Report could not be sent. Resend: ${(await reportResponse.text()).slice(0, 180)}` });
  return json(res, 200, { ok: true, message: testMode ? "Test email sent. Verify the sending domain before public use." : "Your report has been emailed. We also received a report copy." });
};
