// robots.txt rules as search engines read them (RFC 9309): the group that names the crawler wins over "*", the longest
// matching path decides, and Allow wins a tie.

type Rule = { allow: boolean; path: string };
/** Each crawler points at the rule lists of the groups that name it. The lists are shared, never copied per crawler, so a file
 * with thousands of crawlers and rules stays as small in memory as it is on the wire. */
export type Robots = { groups: Map<string, Set<Rule[]>>; sitemaps: string[]; /** Only the start of the file was read: a rule may be missing. */ partial?: true };

const encoder = new TextEncoder();

/** One spelling for a path (RFC 9309, 2.2.2): Thai and other special characters as %XX, needless %XX of plain ones undone. */
export function normalizePath(path: string): string {
  return path
    .replace(/%[0-9a-f]{2}/gi, (code) => {
      const char = String.fromCharCode(parseInt(code.slice(1), 16));
      return /[\w.~-]/.test(char) ? char : code.toUpperCase();
    })
    .replace(/[^\x21-\x7e]+|["<>`{}]/g, (run) => Array.from(encoder.encode(run), (byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join(""));
}

export function parseRobots(text: string): Robots {
  const groups: Robots["groups"] = new Map();
  const sitemaps: string[] = [];
  let rules: Rule[] = [];
  let inRules = false;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.split("#", 1)[0];
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (inRules) rules = [];
      inRules = false;
      // As Google reads it: only the name counts, so "Googlebot*" and "Googlebot/2.1" are Googlebot.
      const agent = /^[a-z_-]+/.exec(value.toLowerCase())?.[0] ?? value;
      const named = groups.get(agent);
      if (named) named.add(rules);
      else groups.set(agent, new Set([rules]));
    } else if (key === "allow" || key === "disallow") {
      inRules = true;
      if (value !== "") rules.push({ allow: key === "allow", path: normalizePath(value) });
    } else if (key === "sitemap" && value !== "") sitemaps.push(value);
  }
  return { groups, sitemaps };
}

/** Path match with `*` and a closing `$`, by plain searching (no regular expression built from a stranger's file). */
export function matchesPath(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  if (parts.length === 1) return !anchored || at === path.length;
  const last = parts.length - 1;
  for (let index = 1; index < last; index += 1) {
    const found = path.indexOf(parts[index], at);
    if (found < 0) return false;
    at = found + parts[index].length;
  }
  return anchored ? path.length - parts[last].length >= at && path.endsWith(parts[last]) : path.indexOf(parts[last], at) >= 0;
}

export function isAllowed(robots: Robots, crawler: string, path: string): boolean {
  const target = normalizePath(path);
  let best: Rule | null = null;
  for (const rules of robots.groups.get(crawler.toLowerCase()) ?? robots.groups.get("*") ?? []) for (const rule of rules) {
    if (!matchesPath(rule.path, target)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return best?.allow ?? true;
}
