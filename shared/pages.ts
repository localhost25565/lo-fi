import { DELETION_TEXT, GAME_NAME, PRIVACY_TEXT } from "../src/text/pages.ts";

/**
 * The game's public web pages as plain HTML (system fonts, light and dark,
 * phone first). The server serves both; the build also writes the privacy
 * policy next to the game, so it's public even with no server.
 */

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const STYLE = `:root{color-scheme:light dark;--ink:#1d1d1f;--soft:#6e6e73;--bg:#fbfbfd;--card:#fff;--line:#d2d2d7;--accent:#0a66c2}
@media (prefers-color-scheme:dark){:root{--ink:#f5f5f7;--soft:#a1a1a6;--bg:#000;--card:#1c1c1e;--line:#38383a;--accent:#4aa3ff}}
*{box-sizing:border-box}html{font-size:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:1.0625rem/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:42rem;margin:0 auto;padding:24px 16px 48px}
h1{font-size:2rem;line-height:1.2;margin:0 0 4px}h2{font-size:1.25rem;margin:32px 0 8px}
p,li{margin:0 0 12px}.soft{color:var(--soft);font-size:.9375rem}a{color:var(--accent)}
table{width:100%;border-collapse:collapse;margin:8px 0 12px}th,td{text-align:left;vertical-align:top;padding:10px 8px;border-bottom:1px solid var(--line)}
th{font-size:.875rem;color:var(--soft);font-weight:600}
form{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:16px 0}
label{display:block;font-weight:600;margin:0 0 4px}input{width:100%;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);margin:0 0 4px}
.field{margin:0 0 16px}button{font:inherit;font-weight:600;color:#fff;background:#d70015;border:0;border-radius:12px;padding:12px 18px;min-height:44px;width:100%}
.note{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}`;

function htmlDocument(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(`${title} · ${GAME_NAME}`)}</title><style>${STYLE}</style></head>
<body><main>${body}</main></body></html>`;
}

function page(title: string, body: string, status = 200): Response {
  return new Response(htmlDocument(title, body), {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
    },
  });
}

const list = (items: readonly string[]) =>
  `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
const para = (text: string) => `<p>${escapeHtml(text)}</p>`;
const heading = (text: string) => `<h2>${escapeHtml(text)}</h2>`;

/**
 * The privacy policy. `deleteUrl`: where the account deletion page is (the
 * server's `/delete-account`); none when the game has no online features.
 */
export function privacyHtml(deleteUrl: string | null): string {
  const t = PRIVACY_TEXT;
  const rows = t.online
    .map(([data, why]) => `<tr><td>${escapeHtml(data)}</td><td>${escapeHtml(why)}</td></tr>`)
    .join("");
  return `<h1>${escapeHtml(t.title)}</h1><p class="soft">${escapeHtml(GAME_NAME)} · ${escapeHtml(t.updated)}</p>
${para(t.intro)}
${heading(t.neverTitle)}${list(t.never)}
${heading(t.offlineTitle)}${para(t.offline)}
${heading(t.onlineTitle)}${para(t.onlineIntro)}
<table><tr><th>${escapeHtml(t.tableHead[0])}</th><th>${escapeHtml(t.tableHead[1])}</th></tr>${rows}</table>
${para(t.serverNote)}${para(t.purchases)}
${heading(t.sharingTitle)}${para(t.sharing)}
${heading(t.keepTitle)}${para(t.keep)}
${heading(t.deleteTitle)}${para(t.delete)}
${deleteUrl ? `<p><a href="${escapeHtml(deleteUrl)}">${escapeHtml(t.deleteLink)}</a></p>` : ""}
${heading(t.childrenTitle)}${para(t.children)}
${heading(t.changesTitle)}${para(t.changes)}`;
}

/** A whole privacy policy page, as a file (the build writes it). */
export function privacyDocument(deleteUrl: string | null): string {
  return htmlDocument(PRIVACY_TEXT.title, privacyHtml(deleteUrl));
}

export function privacyPage(deleteUrl: string | null): Response {
  return page(PRIVACY_TEXT.title, privacyHtml(deleteUrl));
}

/** The account deletion request page: the form, or (`sent`) the answer to it. */
export function deletionPage(state: "form" | "sent" | "too-many"): Response {
  const t = DELETION_TEXT;
  const back = `<p><a href="/privacy">${escapeHtml(t.back)}</a></p>`;
  if (state === "sent") {
    return page(
      t.title,
      `<h1>${escapeHtml(t.title)}</h1><p class="note">${escapeHtml(t.done)}</p>${back}`,
    );
  }
  if (state === "too-many") {
    return page(
      t.title,
      `<h1>${escapeHtml(t.title)}</h1><p class="note">${escapeHtml(t.tooMany)}</p>${back}`,
      429,
    );
  }
  return page(
    t.title,
    `<h1>${escapeHtml(t.title)}</h1>${para(t.intro)}${para(t.withoutGame)}${para(t.whatGoes)}
<form method="post" action="/delete-account">
<div class="field"><label for="code">${escapeHtml(t.code)}</label>
<input id="code" name="code" required maxlength="20" autocomplete="off" autocapitalize="characters" aria-describedby="code-hint">
<p id="code-hint" class="soft">${escapeHtml(t.codeHint)}</p></div>
<div class="field"><label for="name">${escapeHtml(t.name)}</label>
<input id="name" name="name" required maxlength="64" autocomplete="off"></div>
<button type="submit">${escapeHtml(t.submit)}</button></form>${back}`,
  );
}
