import { autoReleaseAt } from "@/domain/agreement";
import { formatDateTime } from "@/lib/dates";
import type { Texts } from "@/lib/texts";
import { fill } from "@/lib/texts/fill";

// NF5.2: the mail the receiver gets when the helper marks the help as given (F13), so
// they can confirm it, or dispute it before the points are released automatically (F15).
export type HelpGivenMailInput = {
  receiverName: string;
  helperName: string;
  postTitle: string;
  helperConfirmedAt: Date;
  // Where the app runs, from APP_URL, so the link fits the environment.
  appUrl: string;
};

// Sent as multipart/alternative, like the sign-in codes from Neon Auth: the mail program
// shows the HTML, and one that cannot shows the text. Both are built from the same words.
export type Mail = { subject: string; html: string; text: string };

type Words = Texts["mail"]["helpGiven"];

// The colours and sizes are those of the sign-in code mail from Neon Auth, so the two
// mails look alike. They are written out here and not taken from app/globals.css,
// because a mail program reads no stylesheet. Only the button has the blue of the
// StudySwap logo, because the code mail has nothing to click.
const STYLE = {
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  text: "#2c3e50",
  box: "#34495e",
  muted: "#6c757d",
  faint: "#adb5bd",
  card: "#f8f9fa",
  border: "#e9ecef",
  rule: "#dee2e6",
  button: "#1e4fd8",
} as const;

export function helpGivenMail(
  { receiverName, helperName, postTitle, helperConfirmedAt, appUrl }: HelpGivenMailInput,
  words: Words,
): Mail {
  const receiver = oneLine(receiverName);
  const helper = oneLine(helperName) || words.unnamedHelper;
  const title = oneLine(postTitle);
  const releaseAt = formatDateTime(autoReleaseAt(helperConfirmedAt));
  const link = new URL("/agreements", appUrl).toString();

  const greeting = receiver ? fill(words.greeting, { receiver }) : words.greetingUnnamed;
  const marked = fill(words.marked, { helper, title });

  // The same order as the HTML, as the code mail does.
  const text = [
    "StudySwap",
    "",
    greeting,
    "",
    marked,
    "",
    words.releaseLabel,
    "",
    `${releaseAt} (${words.timeZone})`,
    "",
    words.confirmOrDispute,
    "",
    `${words.link}: ${link}`,
    "",
    "",
    words.signOff,
    "",
    "StudySwap",
    "",
    words.footer,
  ].join("\n");

  // Every value from a student is escaped before it goes into the HTML, so a name or a
  // title such as <a href="..."> is shown as text and never becomes a link or markup.
  const htmlGreeting = receiver
    ? fill(escapeHtml(words.greeting), { receiver: `<strong>${escapeHtml(receiver)}</strong>` })
    : escapeHtml(words.greetingUnnamed);
  const htmlMarked = fill(escapeHtml(words.marked), {
    helper: `<strong>${escapeHtml(helper)}</strong>`,
    title: `<strong>${escapeHtml(title)}</strong>`,
  });

  // Built like the code mail: a card of divs with inline styles. Only the button is a
  // table, because Outlook on Windows ignores padding on a link.
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(words.subject)}</title>
</head>
<body style="font-family: ${STYLE.font}; line-height: 1.6; color: ${STYLE.text}; max-width: 600px; margin: 0 auto; padding: 20px;">
<div style="background-color: ${STYLE.card}; border-radius: 8px; padding: 30px; border: 1px solid ${STYLE.border};">
<h1 style="color: ${STYLE.text}; margin-top: 0; font-size: 24px;">StudySwap</h1>
<p>${htmlGreeting}</p>
<p>${htmlMarked}</p>
<p style="font-size: 14px; color: ${STYLE.muted}; text-align: center; margin-top: 30px;">${escapeHtml(words.releaseLabel)}</p>
<div style="text-align: center; margin: 0 0 30px;">
<div style="background-color: #ffffff; color: ${STYLE.text}; padding: 16px 30px; border-radius: 8px; display: inline-block; font-size: 22px; font-weight: bold; border: 2px solid ${STYLE.box};">${escapeHtml(releaseAt)}<div style="font-size: 13px; font-weight: normal; color: ${STYLE.muted};">${escapeHtml(words.timeZone)}</div></div>
</div>
<p style="font-size: 14px; color: ${STYLE.muted};">${escapeHtml(words.confirmOrDispute)}</p>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin: 24px auto;"><tr>
<td bgcolor="${STYLE.button}" style="border-radius: 6px;"><a href="${escapeHtml(link)}" style="display: inline-block; padding: 12px 24px; font-size: 15px; font-weight: bold; color: #ffffff; text-decoration: none;">${escapeHtml(words.link)}</a></td>
</tr></table>
<br>
<p style="margin-bottom: 5px;">${escapeHtml(words.signOff)}</p>
<p style="margin-top: 5px;"><strong>StudySwap</strong></p>
<div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid ${STYLE.rule};">
<p style="font-size: 12px; color: ${STYLE.faint}; margin: 0; text-align: center;">${escapeHtml(words.footer)}</p>
</div>
</div>
</body>
</html>`;

  return { subject: words.subject, html, text };
}

// A name or a title on one line, so it cannot add lines of its own to the mail.
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

// The five characters that mean something in HTML, in text and in attribute values.
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
