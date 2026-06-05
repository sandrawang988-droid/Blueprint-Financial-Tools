const ADVISOR_EMAIL = "info@sandrawangbiz.com";
const FROM_FALLBACK = "College Planning Tool <onboarding@resend.dev>";
const PHONE = "832-819-5527";
const SITE_URL = "https://www.freedombyblueprint.com";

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

function rowsHtml(data) {
  return Object.keys(data)
    .map((key) => `<tr><td style="width:38%;padding:10px 12px;border-bottom:1px solid #d9e1dc;font-weight:800;background:#f6f8f5;">${esc(key)}</td><td style="padding:10px 12px;border-bottom:1px solid #d9e1dc;">${esc(data[key])}</td></tr>`)
    .join("");
}

function surveyHtml(data, time) {
  return `<div style="font-family:Arial,sans-serif;color:#14231b;line-height:1.55;background:#f6faf8;margin:0;padding:0;"><div style="max-width:760px;margin:0 auto;background:#fff;border:1px solid #d9e1dc;"><div style="background:#176b4f;color:#fff;padding:26px 30px;"><div style="font-size:13px;font-weight:700;">Freedom by Blueprint</div><h1 style="margin:8px 0 0;font-size:28px;">College Financial Aid Assessment</h1><p style="margin:10px 0 0;">Submitted ${esc(time)}</p></div><div style="padding:24px;"><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #d9e1dc;font-size:14px;">${rowsHtml(data)}</table></div><div style="margin:0 24px 24px;padding:14px 16px;background:#fff8eb;border:1px solid #ecd9b6;font-size:13px;"><strong>Disclaimer:</strong> This assessment is for educational and consultation preparation purposes only. It is not financial, tax, legal, or official financial aid advice.<div style="margin-top:8px;color:#176b4f;font-weight:700;">Contact: ${ADVISOR_EMAIL} | ${PHONE} | <a href="${SITE_URL}" style="color:#176b4f;">www.freedombyblueprint.com</a></div></div></div></div>`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.end();
  if (req.method !== "POST") return json(res, 405, { ok: false, message: "Method not allowed." });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_FROM_EMAIL || FROM_FALLBACK;
  if (!apiKey) return json(res, 500, { ok: false, message: "Email service is not configured." });

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return json(res, 400, { ok: false, message: "Invalid request." });
  }

  const data = body.data && typeof body.data === "object" ? body.data : {};
  const email = String(data["Parent email"] || "").trim();
  if (!isEmail(email) || data.Consent !== true) {
    return json(res, 400, { ok: false, message: "Please enter a valid email and keep the consent box checked." });
  }

  const time = submittedTime(body.createdAt);
  const testMode = from.includes("onboarding@resend.dev");
  const textRows = Object.keys(data).map((key) => `${key}: ${data[key]}`).join("\n");
  const assessment = {
    from,
    to: [email],
    cc: testMode ? undefined : [ADVISOR_EMAIL],
    subject: "Your College Financial Aid Assessment",
    html: surveyHtml(data, time),
    text: `College Financial Aid Assessment\nSubmitted: ${time}\n\n${textRows}\n\nContact: ${ADVISOR_EMAIL} | ${PHONE} | www.freedombyblueprint.com`,
  };

  const response = await sendResend(apiKey, assessment);
  if (!response.ok) {
    const error = await response.text();
    console.error("Survey email error:", error);
    return json(res, 502, { ok: false, message: `Assessment could not be sent. Resend: ${error.slice(0, 180)}` });
  }

  if (!testMode) {
    const leadText = `Email: ${email}\nTime submitted: ${time}\nType: English financial aid assessment\nLead list row: ${email} | ${time}`;
    const leadResponse = await sendResend(apiKey, {
      from,
      to: [ADVISOR_EMAIL],
      subject: "New English financial aid assessment lead",
      html: `<div style="font-family:Arial,sans-serif;"><h2>New English financial aid assessment lead</h2><p><b>Email:</b> ${esc(email)}</p><p><b>Time submitted:</b> ${esc(time)}</p><p>${esc(email)} | ${esc(time)}</p></div>`,
      text: leadText,
    });
    if (!leadResponse.ok) console.error("Survey lead error:", await leadResponse.text());
  }

  return json(res, 200, {
    ok: true,
    message: testMode ? "Test assessment email sent. Verify freedombyblueprint.com before public use." : "Assessment submitted. A copy has been emailed to you, and we received a copy and lead notification.",
  });
};
