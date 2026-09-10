import { BadGatewayException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { JsonValue } from "./json";

type RapidApiHost = "reddit34.p.rapidapi.com" | "twitter-x-api8.p.rapidapi.com";

@Injectable()
export class RapidApiClient {
  private readonly apiKey: string | undefined;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>("RAPIDAPI_KEY") || undefined;
  }

  async get(host: RapidApiHost, pathname: string, params: URLSearchParams): Promise<JsonValue> {
    if (!this.apiKey) {
      throw new ServiceUnavailableException("RAPIDAPI_KEY is not configured");
    }

    const url = new URL(`https://${host}${pathname}`);
    url.search = params.toString();

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "x-rapidapi-key": this.apiKey,
        "x-rapidapi-host": host,
        accept: "application/json",
        "content-type": "application/json"
      }
    });

    if (!response.ok) {
      throw new BadGatewayException(`RapidAPI returned ${response.status} for ${pathname}`);
    }

    return (await response.json()) as JsonValue;
  }
}
