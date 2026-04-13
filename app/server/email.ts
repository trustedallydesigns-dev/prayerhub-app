/**
 * PrayerHub Email Notifications
 *
 * Uses Nodemailer with environment-variable SMTP config.
 * Gracefully no-ops when SMTP_HOST / SMTP_USER / SMTP_PASS are not set.
 *
 * Required env vars:
 *   SMTP_HOST     — e.g. smtp.gmail.com | smtp.resend.com | smtp.sendgrid.net
 *   SMTP_PORT     — e.g. 587 (default)
 *   SMTP_USER     — SMTP username / API key username
 *   SMTP_PASS     — SMTP password / API key
 *   EMAIL_FROM    — "from" address, e.g. "PrayerHub <no-reply@prayerhub.life>"
 *
 * For Resend: SMTP_HOST=smtp.resend.com SMTP_USER=resend SMTP_PASS=<your_api_key>
 * For Gmail App Password: SMTP_HOST=smtp.gmail.com SMTP_USER=you@gmail.com SMTP_PASS=<app_password>
 */

import nodemailer from "nodemailer";
import type { Prayer } from "@shared/schema";

const isConfigured =
  process.env.SMTP_HOST &&
  process.env.SMTP_USER &&
  process.env.SMTP_PASS;

const transporter = isConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || "587"),
      secure: parseInt(process.env.SMTP_PORT || "587") === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

const FROM = process.env.EMAIL_FROM || "PrayerHub <no-reply@prayerhub.life>";
const APP_URL = process.env.APP_URL || "https://prayerhub.life";

/**
 * Sends a "you've been crowned today's most prayed-for" notification
 * to the prayer poster. Only fires if:
 *  - SMTP is configured
 *  - The prayer has an associated user with a known email
 *  - We have that email to send to
 *
 * @param prayer    The newly-pinned prayer row
 * @param userEmail The poster's email address (looked up by caller)
 * @param prayCount Today's pray count for this prayer
 */
export async function sendPinnedNotification(
  prayer: Prayer,
  userEmail: string,
  prayCount: number
): Promise<void> {
  if (!transporter) {
    console.log(
      `[PrayerHub] SMTP not configured — skipping pinned notification for prayer ${prayer.id}`
    );
    return;
  }

  const prayerUrl = `${APP_URL}/#/prayer/${prayer.id}`;
  const recipientName = prayer.recipientFirstName;
  const posterName = prayer.displayName;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your prayer has the community's attention</title>
</head>
<body style="margin:0;padding:0;background-color:#0d1421;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0d1421;">
    <tr>
      <td align="center" style="padding:40px 16px;">

        <!-- Card -->
        <table width="100%" style="max-width:560px;background-color:#1a2540;border-radius:16px;overflow:hidden;border:1px solid #2a3a60;">
          
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 20px 32px;border-bottom:1px solid #2a3a60;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">
                      Prayer<span style="color:#4a90d9;">Hub</span>
                    </span>
                  </td>
                  <td align="right">
                    <span style="
                      display:inline-block;
                      background-color:#f5a623;
                      color:#0d1421;
                      font-size:11px;
                      font-weight:700;
                      letter-spacing:0.08em;
                      text-transform:uppercase;
                      padding:4px 10px;
                      border-radius:20px;
                    ">&#9819; Today's Most Prayed For</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px 32px 28px 32px;">
              <p style="margin:0 0 6px 0;font-size:13px;font-weight:600;color:#4a90d9;text-transform:uppercase;letter-spacing:0.08em;">
                Hi ${posterName},
              </p>
              <h1 style="margin:0 0 16px 0;font-size:24px;font-weight:800;color:#ffffff;line-height:1.3;">
                Your prayer for ${recipientName} just became the most prayed-for request of the day.
              </h1>
              <p style="margin:0 0 24px 0;font-size:15px;color:#8b9fc7;line-height:1.6;">
                Right now the entire PrayerHub community has their focus on your request.
                <strong style="color:#c5d3eb;">${prayCount} ${prayCount === 1 ? "person has" : "people have"} prayed</strong> since midnight &mdash;
                and that number is still climbing.
              </p>

              <!-- Prayer snippet -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr>
                  <td style="
                    background-color:#0d1421;
                    border-left:3px solid #4a90d9;
                    border-radius:0 8px 8px 0;
                    padding:16px 20px;
                  ">
                    <p style="margin:0;font-size:14px;color:#8b9fc7;line-height:1.6;font-style:italic;">
                      &ldquo;${prayer.prayerText.length > 200 ? prayer.prayerText.slice(0, 197) + "..." : prayer.prayerText}&rdquo;
                    </p>
                  </td>
                </tr>
              </table>

              <!-- CTA -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <a href="${prayerUrl}" style="
                      display:inline-block;
                      background-color:#4a90d9;
                      color:#ffffff;
                      font-size:14px;
                      font-weight:700;
                      text-decoration:none;
                      padding:13px 28px;
                      border-radius:10px;
                    ">View Your Prayer &rarr;</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #2a3a60;">
              <p style="margin:0;font-size:12px;color:#4a5a80;line-height:1.5;">
                You&rsquo;re receiving this because you posted a prayer on PrayerHub.
                The daily pin resets at midnight EST &mdash; keep the community praying.
              </p>
            </td>
          </tr>

        </table>
        <!-- End card -->

      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
Hi ${posterName},

Your prayer for ${recipientName} just became today's most prayed-for request on PrayerHub.

${prayCount} ${prayCount === 1 ? "person has" : "people have"} prayed since midnight — and counting.

"${prayer.prayerText.slice(0, 200)}${prayer.prayerText.length > 200 ? "..." : ""}"

View your prayer: ${prayerUrl}

The daily pin resets at midnight EST.
  `.trim();

  try {
    await transporter.sendMail({
      from: FROM,
      to: userEmail,
      subject: `🙏 Your prayer for ${recipientName} has the community's attention`,
      text,
      html,
    });
    console.log(`[PrayerHub] Pinned notification sent to ${userEmail} for prayer ${prayer.id}`);
  } catch (err) {
    // Never crash the app over a notification failure
    console.error(`[PrayerHub] Failed to send pinned notification:`, err);
  }
}
