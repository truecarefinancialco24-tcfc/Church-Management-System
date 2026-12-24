/**
 * ChurchOne Direct Gmail Mailer (Google Apps Script)
 * Paste into https://script.google.com while signed in as newbornchurch21@gmail.com
 * Deploy -> New deployment -> Web app -> Execute as: Me | Who has access: Anyone
 */

// Change this to your own secret phrase and save the EXACT same value
// in Cloudflare Worker Secret: GMAIL_WEBHOOK_SECRET
const SECRET_TOKEN = "REPLACE_WITH_YOUR_SECRET_PHRASE";

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || "{}");

    if (SECRET_TOKEN && data.secret !== SECRET_TOKEN) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Invalid secret token" })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (!data.to || !data.subject) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Missing recipient or subject" })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    MailApp.sendEmail({
      to: data.to,
      subject: data.subject,
      body: data.text || data.subject,
      htmlBody: data.html || data.text || "",
      name: data.senderName || "ChurchOne",
    });

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
