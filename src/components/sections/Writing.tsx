import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Ledger } from "./Ledger";
import { excerpt, postDate, readingMinutes } from "@/lib/blog";
import type { Blog } from "@/lib/types";

/**
 * Blog posts as a dense journal: title on the left, tag and date on the right.
 * The home page passes `limit` and only renders this when at least one post is
 * published; /blog shows everything with an h1 and adds the excerpt.
 */
export function Writing({ posts, limit, level }: { posts: Blog[]; limit?: number; level?: "h1" | "h2" }) {
  const shown = limit ? posts.slice(0, limit) : posts;
  const full = !limit;
  return (
    <Ledger
      id="writing"
      index={level === "h1" ? undefined : "06"}
      level={level}
      label="Writing"
      title="Notes from the bench"
      lede="Write-ups on robots, drones, apps and the backends behind them, with the dead ends left in."
      count={posts.length ? `${posts.length} ${posts.length === 1 ? "post" : "posts"} · RSS at /feed.xml` : undefined}
      className="band--writing"
      side={
        limit && posts.length > limit ? (
          <Link href="/blog" className="ledger__link">
            Full archive <ArrowUpRight aria-hidden="true" />
          </Link>
        ) : undefined
      }
    >
      {shown.length === 0 ? (
        <p className="writing__empty">The first posts are on the way. <span className="hand">(the drafts are in a notebook somewhere on this bench. <span className="ml" lang="ml">സീൻ ഇല്ല</span>, no worries)</span></p>
      ) : (
        <ol className="journal">
          {shown.map((post) => (
            <li key={post.id}>
              <Link href={`/blog/${post.slug}`} className="journal__row" data-track={`Post ${post.slug}`}>
                <span className="journal__title">{post.title}</span>
                <span className="journal__meta">
                  {post.tags[0] && <span>{post.tags[0]}</span>}
                  <span>{readingMinutes(post.content)} min</span>
                  <time dateTime={post.created_at}>{postDate(post.created_at)}</time>
                </span>
                {full && post.content && <span className="journal__text">{excerpt(post.content)}</span>}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Ledger>
  );
}
