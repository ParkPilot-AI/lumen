// Lumen launcher: "What shall we watch?"
// Lumen sends a mood, a length and up to 80 candidates (from the household's ONYX Continue watching
// and favourites, and Trakt). Claude picks three and says why in one line each. Only candidates that
// were sent can come back, so a pick always opens something real.
//
// Access: the household's ONYX sync code (the same credential ONYX's sync uses). public.lumen_ai_take
// checks it exists and counts calls (60 per household per day). Secrets: ANTHROPIC_API_KEY.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const MODEL = Deno.env.get("LUMEN_AI_MODEL") ?? "claude-haiku-5-5";
const LIMIT = Number(Deno.env.get("LUMEN_AI_DAILY_LIMIT") ?? 60);

type Candidate = { id: string; title: string; type?: string; year?: number; note?: string; overview?: string; genres?: string[]; runtime?: number };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const SYSTEM = `You help a household pick something to watch on their TV tonight.
You get their mood, how long they have, and a numbered list of candidates they already have access to
(things they're part-way through, their favourites, their Trakt watchlist and next episodes).
Pick exactly three different candidates that best fit the mood and time. Prefer finishing things they're
part-way through when they fit. Never invent a title or an id: only use ids from the list.
For each pick write one short, warm line (max 14 words) saying why it fits tonight, in British English,
without spoilers.
Reply with JSON only: {"picks":[{"id":"…","why":"…"},…]}`;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method" });
  let input: { code?: string; mood?: string; length?: string; candidates?: Candidate[] };
  try {
    input = await req.json();
  } catch {
    return json(400, { error: "json" });
  }
  const code = String(input.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{20,64}$/.test(code)) return json(401, { error: "code" });
  const cands = (Array.isArray(input.candidates) ? input.candidates : [])
    .filter((c) => c && typeof c.id === "string" && typeof c.title === "string")
    .slice(0, 80)
    .map((c) => ({
      id: c.id.slice(0, 80),
      title: c.title.slice(0, 120),
      type: String(c.type ?? "").slice(0, 20),
      year: Number(c.year) || undefined,
      note: String(c.note ?? "").slice(0, 80),
      overview: String(c.overview ?? "").slice(0, 280),
      genres: Array.isArray(c.genres) ? c.genres.slice(0, 4).map((g) => String(g).slice(0, 20)) : undefined,
      runtime: Number(c.runtime) || undefined,
    }));
  if (cands.length < 1) return json(400, { error: "empty" });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(503, { error: "not_configured" });

  // Household check + daily allowance.
  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const take = await fetch(`${url}/rest/v1/rpc/lumen_ai_take`, {
    method: "POST",
    headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_code: code, p_limit: LIMIT }),
  });
  if (!take.ok) return json(502, { error: "db" });
  const left = Number(await take.json());
  if (left === -1) return json(401, { error: "code" });
  if (left === -2) return json(429, { error: "limit" });

  const list = cands
    .map((c, i) => {
      const bits = [c.type, c.year, c.runtime ? `${c.runtime} min` : "", c.genres?.join(", "), c.note].filter(Boolean).join(" · ");
      return `${i + 1}. [${c.id}] ${c.title}${bits ? ` (${bits})` : ""}${c.overview ? ` — ${c.overview}` : ""}`;
    })
    .join("\n");
  const mood = String(input.mood ?? "Surprise me").slice(0, 60);
  const length = String(input.length ?? "Any length").slice(0, 40);

  const ai = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 500,
      system: SYSTEM,
      messages: [{ role: "user", content: `Mood: ${mood}\nTime: ${length}\n\nCandidates:\n${list}` }],
    }),
  });
  if (!ai.ok) return json(502, { error: "ai", status: ai.status });
  const out = await ai.json();
  const text: string = (out.content ?? []).map((b: { text?: string }) => b.text ?? "").join("");
  let picks: { id: string; why: string }[] = [];
  try {
    const m = text.match(/\{[\s\S]*\}/);
    picks = JSON.parse(m ? m[0] : text).picks ?? [];
  } catch {
    picks = [];
  }
  const ids = new Set(cands.map((c) => c.id));
  const seen = new Set<string>();
  picks = picks
    .filter((p) => p && ids.has(p.id) && !seen.has(p.id) && seen.add(p.id))
    .slice(0, 3)
    .map((p) => ({ id: p.id, why: String(p.why ?? "").slice(0, 140) }));
  return json(200, { picks, left });
});
