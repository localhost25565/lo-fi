import type { Safety } from "./safety.ts";

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Whether a request carries the admin password (HTTP basic auth, any user name). */
export function isAdmin(request: Request, adminToken: string | null): boolean {
  if (!adminToken) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Basic ")) return false;
  const decoded = Buffer.from(header.slice(6), "base64").toString();
  const password = decoded.slice(decoded.indexOf(":") + 1);
  const a = Buffer.from(password);
  const b = Buffer.from(adminToken);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function askForAdmin(): Response {
  return new Response("Admin only", {
    status: 401,
    headers: { "www-authenticate": 'Basic realm="lo-fi admin"' },
  });
}

const REASON_TEXT: Record<string, string> = {
  name: "Player name",
  "pet-name": "Pet name",
  home: "Their home",
  trade: "A trade",
  other: "Something else",
};

/** The admin page: open reports, with buttons to reset a name or mark them handled. */
export async function adminPage(safety: Safety): Promise<Response> {
  const reports = await safety.openReports();
  const rows = reports
    .map(
      (r) => `<tr>
        <td>${escape(REASON_TEXT[r.reason] ?? r.reason)}</td>
        <td>${escape(r.reportedName)}${r.currentName !== r.reportedName ? ` (now ${escape(r.currentName)})` : ""}</td>
        <td>${r.petName ? escape(r.petName) : ""}</td>
        <td>${r.reports}</td>
        <td>${escape(r.createdAt.slice(0, 16).replace("T", " "))}</td>
        <td>
          <form method="post" action="/admin/reset-name"><input type="hidden" name="id" value="${r.reportedId}"><button>Reset name</button></form>
          <form method="post" action="/admin/resolve"><input type="hidden" name="id" value="${r.reportedId}"><input type="hidden" name="reason" value="${escape(r.reason)}"><button>Handled</button></form>
        </td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>lo-fi reports</title>
    <style>body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:16px;color:#1d1d1f}
    table{border-collapse:collapse;width:100%}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}
    form{display:inline}button{font:inherit;margin:2px;padding:6px 10px;border-radius:8px;border:1px solid #ccc;background:#f5f5f7}</style>
    </head><body><h1>Open reports</h1>
    ${reports.length === 0 ? "<p>No open reports.</p>" : `<table><tr><th>About</th><th>Player</th><th>Pet</th><th>Reports</th><th>First</th><th></th></tr>${rows}</table>`}
    </body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
