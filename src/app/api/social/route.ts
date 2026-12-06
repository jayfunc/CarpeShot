import { NextResponse } from "next/server";
import { fetchImageDataUrl } from "@/lib/server/security";

export const maxDuration = 45;

const UA = { "user-agent": "CarpeShot/1.0" };

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&mdash;": "—",
  "&ndash;": "–",
  "&nbsp;": " ",
};

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;|&lt;|&gt;|&quot;|&#39;|&apos;|&mdash;|&ndash;|&nbsp;/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).trim();
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: UA });
  if (!response.ok) {
    throw new Error(`Upstream request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

interface ImportedPost {
  platform: "x" | "bluesky";
  displayName: string;
  handle: string;
  text: string;
  date: string;
  avatar?: string;
  image?: string;
  imageAspect?: number;
  quote?: { displayName: string; handle: string; text: string };
  reply?: { displayName: string; handle: string; text: string };
}

interface OEmbedResponse {
  author_name?: string;
  author_url?: string;
  html?: string;
}

async function fromX(url: string): Promise<ImportedPost> {
  const endpoint = `https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(url)}`;
  const data = await getJson<OEmbedResponse>(endpoint);
  const html = data.html ?? "";
  const paragraph = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "";
  const text = stripTags(paragraph);
  const handle = data.author_url?.match(/(?:x|twitter)\.com\/([^/?#]+)/i)?.[1];
  const dateMatch = html.match(/>([^<]*\b(?:19|20)\d{2}\b[^<]*)<\/a>\s*<\/blockquote>/i);
  return {
    platform: "x",
    displayName: data.author_name ?? (handle ? `@${handle}` : "X post"),
    handle: handle ? `@${handle}` : "",
    text: text || "Open this post on X to copy the text.",
    date: decodeEntities(dateMatch?.[1] ?? ""),
  };
}

interface BlueskyAuthor {
  did?: string;
  handle?: string;
  displayName?: string;
  avatar?: string;
}

interface BlueskyImage {
  fullsize?: string;
  thumb?: string;
  aspectRatio?: { width?: number; height?: number };
}

interface BlueskyQuoteRecord {
  author?: BlueskyAuthor;
  value?: { text?: string };
}

interface BlueskyEmbed {
  $type?: string;
  images?: BlueskyImage[];
  external?: { thumb?: string };
  thumbnail?: string;
  media?: BlueskyEmbed;
  record?: { record?: BlueskyQuoteRecord };
}

interface BlueskyPost {
  author?: BlueskyAuthor;
  record?: { text?: string; createdAt?: string };
  embed?: BlueskyEmbed;
}

interface BlueskyThread {
  thread?: {
    post?: BlueskyPost;
    replies?: Array<{ post?: BlueskyPost }>;
  };
}

interface BlueskyResolveHandle {
  did?: string;
}

function collectImages(embed: BlueskyEmbed | undefined): Array<{ url: string; aspect?: number }> {
  if (!embed || typeof embed !== "object") return [];
  const type = embed.$type ?? "";
  if (type.includes("images")) {
    const result: Array<{ url: string; aspect?: number }> = [];
    for (const image of embed.images ?? []) {
      const ratio = image.aspectRatio;
      const url = image.fullsize ?? image.thumb;
      if (!url) continue;
      result.push({
        url,
        aspect:
          ratio?.width && ratio?.height
            ? Number(ratio.width) / Number(ratio.height)
            : undefined,
      });
    }
    return result;
  }
  if (type.includes("external")) {
    const external = embed.external;
    return external?.thumb ? [{ url: external.thumb }] : [];
  }
  if (type.includes("video")) {
    const thumbnail = embed.thumbnail;
    return thumbnail ? [{ url: thumbnail }] : [];
  }
  if (type.includes("recordWithMedia")) {
    return collectImages(embed.media);
  }
  return [];
}

async function fromBluesky(url: string, includeReplies: boolean): Promise<ImportedPost> {
  const parsed = new URL(url);
  const match = parsed.pathname.match(/\/profile\/([^/]+)\/post\/([^/?#]+)/i);
  if (!match) throw new Error("Expected a bsky.app/profile/<handle>/post/<id> URL");
  const [, handle, rkey] = match;
  const resolved = await getJson<BlueskyResolveHandle>(
    `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`,
  );
  const uri = `at://${resolved.did}/app.bsky.feed.post/${rkey}`;
  const thread = await getJson<BlueskyThread>(
    `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(uri)}&depth=1&parentHeight=0`,
  );
  const post = thread.thread?.post;
  if (!post?.record) throw new Error("Post not found or unavailable");
  const author = post.author ?? {};
  const images = collectImages(post.embed);
  const firstImage = images[0];
  const embed = post.embed;
  const quoteRecord = embed?.record?.record;
  const isQuote = Boolean(embed?.$type?.includes("record")) && Boolean(quoteRecord?.value?.text);
  const avatar = author.avatar ? await fetchImageDataUrl(author.avatar, 2_000_000) : undefined;
  const image = firstImage
    ? await fetchImageDataUrl(firstImage.url, 6_000_000)
    : undefined;
  const replySource = includeReplies ? thread.thread?.replies?.[0]?.post : undefined;
  const reply = replySource?.record?.text
    ? {
        displayName: replySource.author?.displayName ?? replySource.author?.handle ?? "Reply",
        handle: replySource.author?.handle ? `@${replySource.author.handle}` : "",
        text: replySource.record.text,
      }
    : undefined;
  return {
    platform: "bluesky",
    displayName: author.displayName ?? author.handle ?? "Bluesky post",
    handle: author.handle ? `@${author.handle}` : "",
    avatar,
    text: post.record.text ?? "",
    date: post.record.createdAt
      ? new Date(post.record.createdAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "",
    image: image ?? undefined,
    imageAspect: firstImage?.aspect,
    quote:
      isQuote && quoteRecord?.value?.text
        ? {
            displayName: quoteRecord.author?.displayName ?? quoteRecord.author?.handle ?? "",
            handle: quoteRecord.author?.handle ? `@${quoteRecord.author.handle}` : "",
            text: quoteRecord.value.text,
          }
        : undefined,
    reply,
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | { url?: unknown; includeReplies?: unknown }
      | null;
    const raw = body && typeof body.url === "string" ? body.url.trim() : "";
    if (!raw) return NextResponse.json({ error: "Paste a post URL" }, { status: 400 });
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let post: ImportedPost;
    if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com") {
      post = await fromX(parsed.toString());
    } else if (host === "bsky.app") {
      post = await fromBluesky(parsed.toString(), Boolean(body?.includeReplies));
    } else {
      return NextResponse.json(
        { error: "Only x.com / twitter.com and bsky.app post URLs are supported" },
        { status: 400 },
      );
    }
    return NextResponse.json(post);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not import the post" },
      { status: 502 },
    );
  }
}
