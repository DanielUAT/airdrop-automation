import Parser from "rss-parser";
import { insertFinding } from "../db/index.js";
import { logger } from "../logger.js";

const parser = new Parser();

export async function pollRSS(feeds) {
  for (const feedUrl of feeds) {
    try {
      const feed = await parser.parseURL(feedUrl);
      for (const item of (feed.items || []).slice(0, 30)) {
        insertFinding({
          source: "rss",
          title: item.title || "Untitled",
          url: item.link || "",
          summary: item.contentSnippet || "",
          published_at: item.isoDate || "",
          raw_json: JSON.stringify(item)
        });
      }
      logger.info(`RSS ok: ${feedUrl}`);
    } catch (e) {
      logger.info(`RSS failed: ${feedUrl} :: ${e.message}`);
    }
  }
}
