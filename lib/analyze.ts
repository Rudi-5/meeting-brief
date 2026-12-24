import { z } from "zod";
import { PublicError } from "./errors";
import { TEXT_LIMIT, validResult } from "./contract";

const input = z
  .object({ text: z.string().trim().min(1).max(TEXT_LIMIT) })
  .strict();
const maxBodyBytes = 128 * 1024;

async function readInput(request: Request): Promise<string> {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim() !==
    "application/json"
  )
    throw new PublicError(415, "Нужен запрос в формате JSON.");
  const reader = request.body?.getReader();
  if (!reader) throw new PublicError(400, "Введите текст встречи.");
  const decoder = new TextDecoder();
  let body = "",
    size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBodyBytes) {
        await reader.cancel();
        throw new PublicError(
          413,
          "Текст слишком длинный. Разделите встречу на части.",
        );
      }
      body += decoder.decode(part.value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new PublicError(400, "Не удалось прочитать текст запроса.");
  }
  const parsed = input.safeParse(json);
  if (!parsed.success)
    throw new PublicError(
      400,
      "Введите текст встречи длиной до 20 000 символов.",
    );
  return parsed.data.text;
}

type Dependencies = {
  checkConfiguration: () => void;
  reserveRequest: () => Promise<void>;
  analyze: (text: string, signal: AbortSignal) => Promise<unknown>;
};
export async function handleAnalyze(
  request: Request,
  deps: Dependencies,
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host") || new URL(request.url).host;
    if (
      request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== `${new URL(request.url).protocol}//${host}`)
    )
      throw new PublicError(
        403,
        "Запрос разрешён только со страницы приложения.",
      );
    const text = await readInput(request);
    deps.checkConfiguration();
    await deps.reserveRequest();
    const result = validResult(await deps.analyze(text, request.signal));
    if (!result)
      throw new PublicError(
        502,
        "Не удалось получить полный протокол. Попробуйте ещё раз.",
      );
    return Response.json(result, { headers });
  } catch (err) {
    const safe =
      err instanceof PublicError
        ? err
        : new PublicError(
            503,
            "Сервис временно недоступен. Попробуйте ещё раз.",
          );
    return Response.json(
      { error: safe.message },
      { status: safe.status, headers },
    );
  }
}
