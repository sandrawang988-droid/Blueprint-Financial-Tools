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
  return `<tr><th style="width:42%;background:#f4f7f5;text-align:left;padding:10px 8px;border-bottom:1px solid #d9e1dc;">${esc(item.label)}</th><td style="padding:10px 8px;border-bottom:1px solid #d9e1dc;font-weight:700;">${esc(item.value)}</td></tr>`;
}

function metric(item, index) {
  const primary = index < 2;
  return `<td style="width:50%;padding:6px;vertical-align:top;"><div style="min-height:82px;background:${primary ? "#176b4f" : "#f6f8f5"};color:${primary ? "#fff" : "#14231b"};border:1px solid #d9e1dc;padding:15px 16px;"><div style="font-size:12px;font-weight:700;">${esc(item.label)}</div><div style="margin-top:9px;font-size:22px;font-weight:800;line-height:1.15;">${esc(item.value)}</div></div></td>`;
}

function projectionRow(item) {
  return `<tr><td style="padding:8px;border-bottom:1px solid #d9e1dc;">${esc(item.age)}</td><td style="padding:8px;border-bottom:1px solid #d9e1dc;text-align:right;">${esc(item.expense)}</td><td style="padding:8px;border-bottom:1px solid #d9e1dc;text-align:right;">${esc(item.socialSecurity)}</td><td style="padding:8px;border-bottom:1px solid #d9e1dc;text-align:right;">${esc(item.netWithdrawal)}</td><td style="padding:8px;border-bottom:1px solid #d9e1dc;text-align:right;">${esc(item.balance)}</td></tr>`;
}

function htmlReport(data) {
  const report = data && typeof data === "object" ? data : {};
  const inputs = Array.isArray(report.inputs) ? report.inputs : [];
  const metrics = Array.isArray(report.metrics) ? report.metrics : [];
  const projection = Array.isArray(report.projection) ? report.projection : [];
  const cards = [];
  for (let i = 0; i < metrics.length; i += 2) {
    cards.push(`<tr>${metric(metrics[i], i)}${metrics[i + 1] ? metric(metrics[i + 1], i + 1) : "<td></td>"}</tr>`);
  }

  return `<div style="margin:0;background:#f6faf8;font-family:Arial,'Microsoft YaHei','PingFang SC',sans-serif;color:#14231b;line-height:1.55;"><div style="max-width:760px;margin:0 auto;background:#fff;border:1px solid #d9e1dc;"><div style="background:#176b4f;color:#fff;padding:26px 30px;"><div style="font-size:13px;font-weight:700;">Planning Report</div><h1 style="margin:8px 0 0;font-size:28px;line-height:1.1;">退休续航报告</h1><div style="margin-top:10px;font-size:15px;">${esc(report.summary || "退休金续航计算器")}</div></div><div style="padding:22px 24px 8px;"><h2 style="margin:0 0 12px;font-size:18px;">输入资料</h2><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;">${inputs.map(row).join("")}</table></div><div style="padding:24px 24px 8px;"><h2 style="margin:0 0 12px;font-size:18px;">测算结果</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">${cards.join("")}</table></div><div style="margin:8px 24px 18px;padding:18px;background:#fff8eb;border-left:5px solid #b7791f;color:#5f4118;font-weight:800;">${esc(report.status || "")}</div><div style="padding:8px 24px 24px;"><h2 style="margin:10px 0 12px;font-size:18px;">逐年退休投影</h2><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;font-size:13px;"><thead><tr style="background:#f4f7f5;"><th style="text-align:left;padding:8px;">年龄</th><th style="text-align:right;padding:8px;">年度支出</th><th style="text-align:right;padding:8px;">社保收入</th><th style="text-align:right;padding:8px;">净提领</th><th style="text-align:right;padding:8px;">储蓄余额</th></tr></thead><tbody>${projection.map(projectionRow).join("")}</tbody></table></div><div style="margin:0 24px 18px;padding:18px;background:#eaf4f0;border-left:5px solid #176b4f;"><h2 style="margin:0 0 8px;font-size:18px;">想要个性化退休规划分析？</h2><p style="margin:0 0 14px;font-size:14px;">欢迎预约免费初次咨询，我们可以一起评估退休支出、Social Security 领取时间、储蓄率和投资风险。</p><div style="font-weight:800;color:#176b4f;margin-bottom:12px;">将由 CFP® 专业人士为您分析这份报告。</div></div><div style="margin:0 24px 24px;padding:14px 16px;background:#fff8eb;border:1px solid #ecd9b6;font-size:13px;"><strong>免责声明：</strong>本报告仅用于教育和初步规划参考，不构成投资、税务、法律、保险或退休规划建议。<div style="margin-top:8px;color:#176b4f;font-weight:700;">将由 CFP® 专业人士为您分析这份报告。</div><div style="margin-top:12px;"><strong>什么是 CFP®？</strong>CFP® 专业人士是获得 CERTIFIED FINANCIAL PLANNER® 认证的财务规划专业人士，需满足教育、考试、经验和道德标准等要求，为家庭提供退休、教育、税务、投资等综合财务规划。</div><div style="margin-top:8px;font-size:11px;color:#666;">Certified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.</div></div></div></div>`;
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
  if (!isEmail(email) || !body.consent || !report) return json(res, 400, { ok: false, message: "请输入有效邮箱，并保留同意接收资讯选项。" });

  const reportData = body.reportData && typeof body.reportData === "object" ? body.reportData : null;
  const testMode = from.includes("onboarding@resend.dev");
  const reportPdf = buildReportPdf({
    lang: "zh",
    title: "退休续航报告",
    summary: (reportData && reportData.summary) || "退休金续航计算器",
    inputs: (reportData && reportData.inputs) || [],
    metrics: (reportData && reportData.metrics) || [],
    note: reportData && reportData.status,
    tableTitle: "逐年退休投影",
    table: Object.assign({ totalLastRow: false }, { headers: ["年龄", "年度支出", "社保收入", "净提领", "储蓄余额"], rows: ((reportData && reportData.projection) || []).map((p) => [p.age, p.expense, p.socialSecurity, p.netWithdrawal, p.balance]) }),
    disclaimer: "免责声明：本报告仅用于教育和初步规划参考，不构成投资、税务、法律、保险或退休规划建议。",
  });
  const reportResponse = await sendResend(apiKey, {
    from,
    to: [email],
    cc: testMode ? undefined : [ADVISOR_EMAIL],
    subject: "您的退休续航报告",
    html: htmlReport(reportData),
    text: `${report}\n\n将由 CFP® 专业人士为您分析这份报告。\n\n什么是 CFP®？CFP® 专业人士是获得 CERTIFIED FINANCIAL PLANNER® 认证的财务规划专业人士，需满足教育、考试、经验和道德标准等要求，为家庭提供退休、教育、税务、投资等综合财务规划。\n\nCertified Financial Planner Board of Standards Center for Financial Planning, Inc. owns and licenses the certification marks CFP®, CERTIFIED FINANCIAL PLANNER®, and CFP® (with plaque design) in the United States to Certified Financial Planner Board of Standards, Inc., which authorizes individuals who successfully complete the organization's initial and ongoing certification requirements to use the certification marks.`,
    attachments: [{ filename: "retirement-runway-report-zh.pdf", content: reportPdf.toString("base64") }],
  });

  if (!reportResponse.ok) return json(res, 502, { ok: false, message: `报告暂时无法发送。Resend: ${(await reportResponse.text()).slice(0, 180)}` });
  return json(res, 200, { ok: true, message: testMode ? "测试邮件已发送。公开使用前请先验证发信域名。" : "报告已发送到您的邮箱，我们也收到了一份副本。" });
};
