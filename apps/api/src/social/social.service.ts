import { BadRequestException, Injectable } from "@nestjs/common";
import { RapidApiClient } from "./rapidapi.client";
import {
  parseRedditComment,
  parseRedditListing,
  parseRedditPost,
  parseRedditPostDetails,
  parseRedditSubreddit,
  parseRedditUser,
  parseTwitterItems,
  parseTwitterPost,
  parseTwitterUserPayload
} from "./social.parsers";
import type {
  RedditCommentSummary,
  RedditListing,
  RedditPostSummary,
  RedditSubredditSummary,
  RedditUserSummary,
  TwitterListing,
  TwitterPostSummary,
  TwitterUserSummary
} from "./social.types";

@Injectable()
export class SocialService {
  constructor(private readonly rapidApi: RapidApiClient) {}

  async searchRedditUsers(query: string): Promise<RedditListing<RedditUserSummary>> {
    const payload = await this.rapidApi.get(
      "reddit34.p.rapidapi.com",
      "/getSearchUsers",
      this.params({ query })
    );

    return parseRedditListing(payload, "users", parseRedditUser);
  }

  async getRedditUserOverview(
    username: string,
    sort: string
  ): Promise<RedditListing<RedditPostSummary | RedditCommentSummary>> {
    const payload = await this.rapidApi.get(
      "reddit34.p.rapidapi.com",
      "/getUserOverview",
      this.params({ username, sort })
    );

    return parseRedditListing(payload, "items", (item) => {
      const kind = typeof item === "object" && item !== null && !Array.isArray(item) ? item.kind : null;
      return kind === "t1" ? parseRedditComment(item) : parseRedditPost(item);
    });
  }

  async searchRedditPosts(query: string): Promise<RedditListing<RedditPostSummary>> {
    const payload = await this.rapidApi.get(
      "reddit34.p.rapidapi.com",
      "/getSearchPosts",
      this.params({ query })
    );

    return parseRedditListing(payload, "posts", parseRedditPost);
  }

  async searchRedditSubreddits(query: string): Promise<RedditListing<RedditSubredditSummary>> {
    const payload = await this.rapidApi.get(
      "reddit34.p.rapidapi.com",
      "/getSearchSubreddits",
      this.params({ query })
    );

    return parseRedditListing(payload, "subreddits", parseRedditSubreddit);
  }

  async getRedditPostDetails(postUrl: string): Promise<RedditPostSummary> {
    const payload = await this.rapidApi.get(
      "reddit34.p.rapidapi.com",
      "/getPostDetails",
      this.params({ post_url: postUrl })
    );

    return parseRedditPostDetails(payload);
  }

  async searchTwitter(query: string): Promise<TwitterListing<TwitterUserSummary | TwitterPostSummary>> {
    const payload = await this.rapidApi.get(
      "twitter-x-api8.p.rapidapi.com",
      "/explore/search-twitter-v3",
      this.params({ q: query })
    );

    return parseTwitterItems(payload, "items", (item) => {
      const record = typeof item === "object" && item !== null && !Array.isArray(item) ? item : null;
      return record?.type === "user" ? parseTwitterUserPayload({ data: { user: item } }) : parseTwitterPost(item);
    });
  }

  async getTwitterUser(username: string): Promise<TwitterUserSummary> {
    const payload = await this.rapidApi.get(
      "twitter-x-api8.p.rapidapi.com",
      "/user/by-username",
      this.params({ username })
    );

    return parseTwitterUserPayload(payload);
  }

  async getTwitterUserTweets(userId: string): Promise<TwitterListing<TwitterPostSummary>> {
    const payload = await this.rapidApi.get(
      "twitter-x-api8.p.rapidapi.com",
      "/user/tweets",
      this.params({ user_id: userId })
    );

    return parseTwitterItems(payload, "items", parseTwitterPost);
  }

  async getTwitterPosts(tweetIds: string[]): Promise<TwitterListing<TwitterPostSummary>> {
    const payload = await this.rapidApi.get(
      "twitter-x-api8.p.rapidapi.com",
      "/posts/details-by-ids",
      this.params({ tweet_ids: tweetIds.join(",") })
    );

    return parseTwitterItems(payload, "tweets", parseTwitterPost);
  }

  private params(values: Record<string, string>): URLSearchParams {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(values)) {
      const trimmed = value.trim();

      if (!trimmed) {
        throw new BadRequestException(`${key} is required`);
      }

      params.set(key, trimmed);
    }

    return params;
  }
}
