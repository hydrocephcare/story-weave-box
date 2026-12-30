// Tells Google that there are new pages. Google closed its sitemap "ping" address in 2023; what it still listens to without a key is its feed hub (WebSub):
// the hub is told that /feed.xml changed and Google reads the feed again. Runs after each news round and once a day.
import { FEED, HUB } from "../functions/_lib/siteFeed.js";

const feed = await fetch(FEED, { headers: { "user-agent": "OmpathNotify/1.0" } });
const xml = await feed.text();
const entries = (xml.match(/<entry>/g) || []).length;
if (!feed.ok || !xml.includes("http://www.w3.org/2005/Atom") || !entries) {
  console.error(`The feed is not ready (HTTP ${feed.status}, ${entries} pages); Google was not told.`);
  process.exit(1);
}
const r = await fetch(HUB, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ "hub.mode": "publish", "hub.url": FEED }) });
console.log(`Google's feed hub answered ${r.status} for ${entries} new pages.`);
if (!r.ok) process.exitCode = 1;
