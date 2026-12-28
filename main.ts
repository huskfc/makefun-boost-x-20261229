// Boost X entry: check POSTS.json, then copy the checked list out.
//
// Rules enforced here:
//   - POSTS.json holds one JSON object with a `posts` array of 1..4 items
//   - every item is an https x.com / twitter.com status URL
//   - all items belong to a single handle, and no status id repeats
//   - blank entries are refused
// The checked list is written as POSTS.json into MAKEFUN_OUTPUT_DIR,
// falling back to /output. Node stdlib only, no network, and the bytes
// written depend only on the input file, so repeat runs agree exactly.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HOSTS = new Set([
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
]);

const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
const STATUS_ID_RE = /^[0-9]+$/;

function fail(reason: string): never {
  throw new Error(reason);
}

interface CheckedPost {
  url: string;
  handle: string;
  statusId: string;
}

function checkPost(entry: unknown, index: number): CheckedPost {
  const where = `posts[${index}]`;
  if (typeof entry !== "string") fail(`${where} is not a string`);
  if (entry.trim().length === 0) fail(`${where} is empty or whitespace`);
  // A padded entry is a data bug, not something to silently repair:
  // the URL written out must be byte-identical to the URL checked.
  if (entry !== entry.trim()) fail(`${where} has surrounding whitespace: ${JSON.stringify(entry)}`);

  let parsed: URL;
  try {
    parsed = new URL(entry);
  } catch {
    fail(`${where} is not a valid URL: ${entry}`);
  }
  if (parsed.protocol !== "https:") fail(`${where} must use https: ${entry}`);
  if (!HOSTS.has(parsed.hostname.toLowerCase())) {
    fail(`${where} host is not x.com/twitter.com: ${entry}`);
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    fail(`${where} must not carry a query string or fragment: ${entry}`);
  }

  // Path shape: /<handle>/status/<id> with one optional trailing slash.
  const segments = parsed.pathname.split("/").filter((part) => part !== "");
  if (segments.length !== 3 || segments[1] !== "status") {
    fail(`${where} is not a /<handle>/status/<id> path: ${entry}`);
  }
  const [handle, , statusId] = segments;
  if (!HANDLE_RE.test(handle)) fail(`${where} has a bad handle: ${entry}`);
  if (!STATUS_ID_RE.test(statusId)) fail(`${where} has a bad status id: ${entry}`);

  return { url: entry, handle: handle.toLowerCase(), statusId };
}

function loadPosts(sourcePath: string): CheckedPost[] {
  let raw: string;
  try {
    raw = readFileSync(sourcePath, "utf8");
  } catch {
    fail(`cannot read ${sourcePath}`);
  }

  let document: unknown;
  try {
    document = JSON.parse(raw);
  } catch {
    fail("POSTS.json is not valid JSON");
  }
  if (typeof document !== "object" || document === null || Array.isArray(document)) {
    fail("POSTS.json must contain a JSON object");
  }

  const posts = (document as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) fail("POSTS.json: posts must be an array");
  if (posts.length < 1 || posts.length > 4) {
    fail(`POSTS.json: posts must hold 1 to 4 URLs, found ${posts.length}`);
  }

  const checked = posts.map((entry, index) => checkPost(entry, index));

  const owner = checked[0].handle;
  for (const post of checked) {
    if (post.handle !== owner) {
      fail(`all posts must share one handle, saw @${owner} and @${post.handle}`);
    }
  }

  const seenIds = new Set<string>();
  for (const post of checked) {
    if (seenIds.has(post.statusId)) fail(`duplicate status id ${post.statusId}`);
    seenIds.add(post.statusId);
  }

  return checked;
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const checked = loadPosts(join(here, "POSTS.json"));

  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  const payload = JSON.stringify({ posts: checked.map((post) => post.url) }, null, 2) + "\n";
  writeFileSync(join(outDir, "POSTS.json"), payload, "utf8");

  console.log(`ok: ${checked.length} posts by @${checked[0].handle} -> ${join(outDir, "POSTS.json")}`);
}

try {
  main();
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
