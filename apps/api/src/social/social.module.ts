import { Module } from "@nestjs/common";
import { RapidApiClient } from "./rapidapi.client";
import { SocialController } from "./social.controller";
import { SocialService } from "./social.service";

@Module({
  controllers: [SocialController],
  providers: [RapidApiClient, SocialService]
})
export class SocialModule {}
