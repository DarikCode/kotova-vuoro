#!/usr/bin/env node
// Local development only: prints the newest sign-in link the local stack
// "sent" to an address (read from the local test inbox, nothing real is sent).
// Usage: node scripts/dev-link.mjs owner@vuorokone.example
const INBOX = "http://127.0.0.1:55324";
const email = process.argv[2];
if (!email) {
  console.error("usage: node scripts/dev-link.mjs <email>");
  process.exit(1);
}
const list = await (await fetch(`${INBOX}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`)).json();
const message = list.messages?.[0];
if (!message) {
  console.error(`no email for ${email} in the local inbox`);
  process.exit(1);
}
const full = await (await fetch(`${INBOX}/api/v1/message/${message.ID}`)).json();
const link = `${full.Text}\n${full.HTML}`.match(/https?:\/\/[^\s"<>]+verify[^\s"<>]+/)?.[0];
if (!link) {
  console.error("no sign-in link in the newest email");
  process.exit(1);
}
console.log(link.replaceAll("&amp;", "&"));
