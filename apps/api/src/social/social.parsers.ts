import {
  array,
  booleanProp,
  numberProp,
  object,
  prop,
  requiredStringProp,
  stringProp,
  timestampProp,
  type JsonObject,
  type JsonValue
} from "./json";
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

function redditData(payload: JsonValue): JsonObject | null {
  return object(prop(object(payload), "data"));
}

function redditChildData(value: JsonValue): JsonObject | null {
  return object(prop(object(value), "data"));
}

function twitterData(payload: JsonValue): JsonObject | null {
  return object(prop(object(payload), "data"));
}

function twitterMeta(payload: JsonValue): JsonObject | null {
  return object(prop(object(payload), "meta"));
}

export function parseRedditUser(value: JsonValue): RedditUserSummary {
  const data = redditChildData(value) ?? object(value);
  const username = requiredStringProp(data, "name", "");

  return {
    id: stringProp(data, "id"),
    username,
    iconUrl: stringProp(data, "icon_img"),
    createdAt: timestampProp(data, "created_utc"),
    commentKarma: numberProp(data, "comment_karma"),
    linkKarma: numberProp(data, "link_karma"),
    isEmployee: booleanProp(data, "is_employee"),
    isMod: booleanProp(data, "is_mod"),
    isGold: booleanProp(data, "is_gold"),
    verified: booleanProp(data, "verified")
  };
}

export function parseRedditPost(value: JsonValue): RedditPostSummary {
  const data = redditChildData(value) ?? object(value);

  return {
    id: stringProp(data, "id"),
    name: stringProp(data, "name"),
    title: requiredStringProp(data, "title", ""),
    author: stringProp(data, "author"),
    subreddit: stringProp(data, "subreddit"),
    subredditName: stringProp(data, "subreddit_name_prefixed"),
    permalink: stringProp(data, "permalink"),
    url: stringProp(data, "url"),
    selftext: stringProp(data, "selftext"),
    score: numberProp(data, "score"),
    upvoteRatio: numberProp(data, "upvote_ratio"),
    commentCount: numberProp(data, "num_comments"),
    createdAt: timestampProp(data, "created_utc"),
    over18: booleanProp(data, "over_18"),
    spoiler: booleanProp(data, "spoiler"),
    isVideo: booleanProp(data, "is_video")
  };
}

export function parseRedditComment(value: JsonValue): RedditCommentSummary {
  const data = redditChildData(value) ?? object(value);

  return {
    id: stringProp(data, "id"),
    author: stringProp(data, "author"),
    body: requiredStringProp(data, "body", ""),
    subreddit: stringProp(data, "subreddit_name_prefixed") ?? stringProp(data, "subreddit"),
    linkTitle: stringProp(data, "link_title"),
    linkPermalink: stringProp(data, "link_permalink"),
    permalink: stringProp(data, "permalink"),
    score: numberProp(data, "score"),
    createdAt: timestampProp(data, "created_utc"),
    isSubmitter: booleanProp(data, "is_submitter")
  };
}

export function parseRedditSubreddit(value: JsonValue): RedditSubredditSummary {
  const data = redditChildData(value) ?? object(value);
  const name = requiredStringProp(data, "display_name", "");

  return {
    id: stringProp(data, "id"),
    name,
    prefixedName: requiredStringProp(data, "display_name_prefixed", name ? `r/${name}` : ""),
    title: stringProp(data, "title"),
    publicDescription: stringProp(data, "public_description"),
    url: stringProp(data, "url"),
    iconUrl: stringProp(data, "community_icon") ?? stringProp(data, "icon_img"),
    subscribers: numberProp(data, "subscribers"),
    createdAt: timestampProp(data, "created_utc"),
    over18: booleanProp(data, "over18"),
    subredditType: stringProp(data, "subreddit_type")
  };
}

export function parseRedditListing<T>(
  payload: JsonValue,
  key: string,
  parseItem: (value: JsonValue) => T
): RedditListing<T> {
  const data = redditData(payload);

  return {
    items: array(prop(data, key)).map(parseItem),
    nextCursor: stringProp(data, "cursor")
  };
}

export function parseRedditPostDetails(payload: JsonValue): RedditPostSummary {
  return parseRedditPost(prop(object(payload), "data"));
}

export function parseTwitterUser(value: JsonValue): TwitterUserSummary {
  const data = object(value);
  const metrics = object(prop(data, "metrics"));

  return {
    id: requiredStringProp(data, "id", ""),
    username: requiredStringProp(data, "username", ""),
    name: requiredStringProp(data, "name", ""),
    description: stringProp(data, "description"),
    createdAt: stringProp(data, "created_at"),
    profileImageUrl: stringProp(data, "profile_image_url"),
    bannerUrl: stringProp(data, "banner_url"),
    verified: booleanProp(data, "verified"),
    protected: booleanProp(data, "protected"),
    followers: numberProp(metrics, "followers"),
    following: numberProp(metrics, "following"),
    tweets: numberProp(metrics, "tweets"),
    media: numberProp(metrics, "media"),
    listed: numberProp(metrics, "listed"),
    favourites: numberProp(metrics, "favourites")
  };
}

export function parseTwitterPost(value: JsonValue): TwitterPostSummary {
  const data = object(value);
  const metrics = object(prop(data, "metrics"));
  const author = object(prop(data, "author"));

  return {
    id: requiredStringProp(data, "id", ""),
    text: requiredStringProp(data, "text", ""),
    author: author ? parseTwitterUser(author) : null,
    createdAt: stringProp(data, "created_at"),
    conversationId: stringProp(data, "conversation_id"),
    language: stringProp(data, "language"),
    likes: numberProp(metrics, "likes"),
    replies: numberProp(metrics, "replies"),
    retweets: numberProp(metrics, "retweets"),
    quotes: numberProp(metrics, "quotes"),
    bookmarks: numberProp(metrics, "bookmarks"),
    possiblySensitive: booleanProp(data, "possibly_sensitive")
  };
}

export function parseTwitterItems<T>(
  payload: JsonValue,
  key: string,
  parseItem: (value: JsonValue) => T
): TwitterListing<T> {
  const data = twitterData(payload);
  const meta = twitterMeta(payload);

  return {
    items: array(prop(data, key)).map(parseItem),
    resultCount: numberProp(meta, "result_count")
  };
}

export function parseTwitterUserPayload(payload: JsonValue): TwitterUserSummary {
  return parseTwitterUser(prop(twitterData(payload), "user"));
}
