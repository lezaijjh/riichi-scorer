import "server-only";

/** Refuse cross-site state-changing requests; requests without the header (old clients, curl) pass. */
export function crossSiteRejected(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "跨站请求被拒绝" }, { status: 403 });
  }
  return null;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}
