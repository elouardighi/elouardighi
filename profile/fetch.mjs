// Reads public GitHub data (GraphQL API) into profile/data/github.json.
// With no GITHUB_TOKEN it prints a message and exits cleanly (render.mjs
// then falls back to clearly-labelled sample data).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(here, "data", "github.json");
const token = process.env.GITHUB_TOKEN || "";

if (!token) {
  console.log("No GITHUB_TOKEN set - skipping fetch (render.mjs will use sample data).");
  process.exit(0);
}

const config = JSON.parse(fs.readFileSync(path.join(here, "config.json"), "utf8"));
const QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    avatarUrl
    followers { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays { date contributionCount }
        }
      }
      commitContributionsByRepository {
        contributions { totalCount }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, orderBy: { field: STARGAZERS, direction: DESC }) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
  }
}`;

async function main() {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "elouardighi-profile-cards"
    },
    body: JSON.stringify({ query: QUERY, variables: { login: config.username } })
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 400)}`);
  }
  const json = await res.json();
  if (json.errors) {
    throw new Error("GitHub GraphQL errors: " + JSON.stringify(json.errors).slice(0, 400));
  }
  const v = json.data.user;
  const cc = v.contributionsCollection;
  const calendar = [];
  for (const week of cc.contributionCalendar.weeks) {
    for (const day of week.contributionDays) {
      calendar.push({ date: day.date, count: day.contributionCount });
    }
  }
  calendar.sort((a, b) => a.date.localeCompare(b.date));

  const commits = (cc.commitContributionsByRepository || []).reduce(
    (sum, r) => sum + (r.contributions ? r.contributions.totalCount : 0), 0);

  let stars = 0;
  const langBytes = new Map();
  for (const repo of v.repositories.nodes) {
    stars += repo.stargazerCount || 0;
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const prev = langBytes.get(name) || { name, color: edge.node.color || "#888888", bytes: 0 };
      prev.bytes += edge.size;
      if (edge.node.color) prev.color = edge.node.color;
      langBytes.set(name, prev);
    }
  }
  const totalBytes = Array.from(langBytes.values()).reduce((s, l) => s + l.bytes, 0);
  const languages = Array.from(langBytes.values())
    .map(l => ({ ...l, pct: totalBytes ? (l.bytes / totalBytes) * 100 : 0 }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8);

  const data = {
    fetchedAt: new Date().toISOString(),
    login: v.login,
    name: v.name,
    avatarUrl: v.avatarUrl,
    followers: v.followers.totalCount,
    stats: {
      commits,
      contributions: cc.contributionCalendar.totalContributions,
      pullRequests: v.pullRequests.totalCount,
      issues: v.issues.totalCount,
      stars,
      repositories: v.repositories.totalCount
    },
    languages,
    calendar
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2) + "\n");
  console.log(`Saved ${outPath} (${calendar.length} calendar days, ${languages.length} languages).`);
}

main().catch(err => {
  console.error("Fetch failed:", err.message);
  process.exit(1);
});
