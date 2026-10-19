import "server-only";

import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";

import type { SearchResults } from "@/lib/data/types";

const EMPTY_RESULTS: SearchResults = { series: [], people: [], movies: [] };

let client: LambdaClient | undefined;

function configured() {
  return process.env.AUTOMATION_TMDB_CONFIGURED === "true";
}

export async function importTmdbSearch(query: string): Promise<SearchResults> {
  if (!configured()) return EMPTY_RESULTS;
  const region = process.env.SES_REGION?.trim() || process.env.AWS_REGION?.trim() || "ap-south-1";
  const functionName = process.env.TMDB_SEARCH_FUNCTION_NAME?.trim() || "tvinfo-daily-tmdb-sync";
  client ??= new LambdaClient({ region });
  const response = await client.send(new InvokeCommand({
    FunctionName: functionName,
    InvocationType: "RequestResponse",
    Payload: new TextEncoder().encode(JSON.stringify({ action: "search", query })),
  }));
  const payload = response.Payload
    ? JSON.parse(new TextDecoder().decode(response.Payload)) as {
        errorMessage?: string;
        results?: SearchResults;
      }
    : undefined;
  if (response.FunctionError || payload?.errorMessage) {
    throw new Error(payload?.errorMessage || `TMDB search Lambda failed: ${response.FunctionError}`);
  }
  return payload?.results ?? EMPTY_RESULTS;
}
