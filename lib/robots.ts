// robots.txt rules as search engines read them (RFC 9309): the group that names the crawler wins over "*", the longest
// matching path decides, and Allow wins a tie.

type Rule = { allow: boolean; path: string };
export type Robots = { groups: Map<string, Rule[]>; sitemaps: string[] };

export function parseRobots(text: string): Robots {
  const groups = new Map<string, Rule[]>();
  const sitemaps: string[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.split("#", 1)[0];
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      const agent = value.toLowerCase();
      agents.push(agent);
      if (!groups.has(agent)) groups.set(agent, []);
    } else if (key === "allow" || key === "disallow") {
      inRules = true;
      if (value !== "") for (const agent of new Set(agents)) groups.get(agent)?.push({ allow: key === "allow", path: value });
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
  const rules = robots.groups.get(crawler.toLowerCase()) ?? robots.groups.get("*") ?? [];
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!matchesPath(rule.path, path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return best?.allow ?? true;
}
