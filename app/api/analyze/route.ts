import { handleAnalyze } from "../../../lib/analyze";
import { analyzeWithModel, checkConfiguration } from "../../../lib/provider";
import { reserveRequest } from "../../../lib/quota";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  return handleAnalyze(request, {
    checkConfiguration,
    reserveRequest,
    analyze: analyzeWithModel,
  });
}
