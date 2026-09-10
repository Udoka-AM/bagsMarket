import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { SocialService } from "./social.service";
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

@Controller("social")
@UseGuards(AuthGuard)
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get("reddit/users/search")
  searchRedditUsers(@Query("query") query = ""): Promise<RedditListing<RedditUserSummary>> {
    return this.social.searchRedditUsers(query);
  }

  @Get("reddit/users/overview")
  redditUserOverview(
    @Query("username") username = "",
    @Query("sort") sort = "new"
  ): Promise<RedditListing<RedditPostSummary | RedditCommentSummary>> {
    return this.social.getRedditUserOverview(username, sort);
  }

  @Get("reddit/posts/search")
  searchRedditPosts(@Query("query") query = ""): Promise<RedditListing<RedditPostSummary>> {
    return this.social.searchRedditPosts(query);
  }

  @Get("reddit/subreddits/search")
  searchRedditSubreddits(@Query("query") query = ""): Promise<RedditListing<RedditSubredditSummary>> {
    return this.social.searchRedditSubreddits(query);
  }

  @Get("reddit/posts/details")
  redditPostDetails(@Query("postUrl") postUrl = ""): Promise<RedditPostSummary> {
    return this.social.getRedditPostDetails(postUrl);
  }

  @Get("twitter/search")
  searchTwitter(@Query("query") query = ""): Promise<TwitterListing<TwitterUserSummary | TwitterPostSummary>> {
    return this.social.searchTwitter(query);
  }

  @Get("twitter/users/by-username")
  twitterUser(@Query("username") username = ""): Promise<TwitterUserSummary> {
    return this.social.getTwitterUser(username);
  }

  @Get("twitter/users/tweets")
  twitterUserTweets(@Query("userId") userId = ""): Promise<TwitterListing<TwitterPostSummary>> {
    return this.social.getTwitterUserTweets(userId);
  }

  @Get("twitter/posts/details")
  twitterPosts(@Query("tweetIds") tweetIds = ""): Promise<TwitterListing<TwitterPostSummary>> {
    return this.social.getTwitterPosts(
      tweetIds
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    );
  }
}
