export type SocialCursor = string | null;

export type RedditUserSummary = {
  id: string | null;
  username: string;
  iconUrl: string | null;
  createdAt: string | null;
  commentKarma: number | null;
  linkKarma: number | null;
  isEmployee: boolean;
  isMod: boolean;
  isGold: boolean;
  verified: boolean;
};

export type RedditPostSummary = {
  id: string | null;
  name: string | null;
  title: string;
  author: string | null;
  subreddit: string | null;
  subredditName: string | null;
  permalink: string | null;
  url: string | null;
  selftext: string | null;
  score: number | null;
  upvoteRatio: number | null;
  commentCount: number | null;
  createdAt: string | null;
  over18: boolean;
  spoiler: boolean;
  isVideo: boolean;
};

export type RedditCommentSummary = {
  id: string | null;
  author: string | null;
  body: string;
  subreddit: string | null;
  linkTitle: string | null;
  linkPermalink: string | null;
  permalink: string | null;
  score: number | null;
  createdAt: string | null;
  isSubmitter: boolean;
};

export type RedditSubredditSummary = {
  id: string | null;
  name: string;
  prefixedName: string;
  title: string | null;
  publicDescription: string | null;
  url: string | null;
  iconUrl: string | null;
  subscribers: number | null;
  createdAt: string | null;
  over18: boolean;
  subredditType: string | null;
};

export type RedditListing<T> = {
  items: T[];
  nextCursor: SocialCursor;
};

export type TwitterUserSummary = {
  id: string;
  username: string;
  name: string;
  description: string | null;
  createdAt: string | null;
  profileImageUrl: string | null;
  bannerUrl: string | null;
  verified: boolean;
  protected: boolean;
  followers: number | null;
  following: number | null;
  tweets: number | null;
  media: number | null;
  listed: number | null;
  favourites: number | null;
};

export type TwitterPostSummary = {
  id: string;
  text: string;
  author: TwitterUserSummary | null;
  createdAt: string | null;
  conversationId: string | null;
  language: string | null;
  likes: number | null;
  replies: number | null;
  retweets: number | null;
  quotes: number | null;
  bookmarks: number | null;
  possiblySensitive: boolean;
};

export type TwitterListing<T> = {
  items: T[];
  resultCount: number | null;
};
