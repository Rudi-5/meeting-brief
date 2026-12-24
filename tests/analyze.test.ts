import test from "node:test";
import assert from "node:assert/strict";
import { handleAnalyze } from "../lib/analyze";
import { EXAMPLE, validResult } from "../lib/contract";
import { PublicError } from "../lib/errors";
import { zodTextFormat } from "openai/helpers/zod";
import { ResultSchema } from "../lib/contract";

const result = {
  summary: "Релиз запланирован на пятницу.",
  tasks: [
    { description: "Подготовить макет", assignee: "Аня", dueDate: null },
    { description: "Проверить форму", assignee: "Борис", dueDate: null },
  ],
};
const req = (body: unknown) =>
  new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const deps = {
  checkConfiguration: () => {},
  reserveRequest: async () => {},
  analyze: async () => result,
};
test("пустой, длинный и неверно типизированный ввод не вызывают модель", async () => {
  for (const text of ["", "   ", "x".repeat(20_001), 42]) {
    const res = await handleAnalyze(req({ text }), {
      ...deps,
      analyze: async () => {
        assert.fail("model called");
      },
    });
    assert.equal(res.status, 400);
  }
});
test("сервер ограничивает объём входящего тела", async () => {
  assert.equal(
    (await handleAnalyze(req({ text: "x".repeat(150000) }), deps)).status,
    413,
  );
});
test("реальный контракт OpenAI SDK поддерживает нашу строгую схему", () => {
  const format = zodTextFormat(ResultSchema, "meeting_brief");
  assert.equal(format.strict, true);
  assert.equal(format.type, "json_schema");
});
test("маршрут передаёт очищенный текст и сохраняет отсутствие сроков", async () => {
  let seen = "";
  const res = await handleAnalyze(req({ text: "  " + EXAMPLE + " " }), {
    ...deps,
    analyze: async (text) => {
      seen = text;
      return result;
    },
  });
  assert.equal(seen, EXAMPLE);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), result);
});
test("нет поручений и необязательные поля", () => {
  assert.ok(validResult({ summary: "Обсудили продажи.", tasks: [] }));
  assert.ok(
    validResult({
      summary: "Распределили работу.",
      tasks: [
        { description: "Собрать отчёт", assignee: null, dueDate: "во вторник" },
        { description: "Проверить списки", assignee: "Игорь", dueDate: null },
        { description: "Пересмотреть план", assignee: null, dueDate: null },
      ],
    }),
  );
});
test("отказ, неполный и некорректный ответ не показываются как успех", async () => {
  for (const invalid of [
    null,
    {},
    { summary: "", tasks: [] },
    {
      summary: "Ок",
      tasks: [{ description: " ", assignee: null, dueDate: null }],
    },
  ]) {
    assert.equal(
      (
        await handleAnalyze(req({ text: EXAMPLE }), {
          ...deps,
          analyze: async () => invalid,
        })
      ).status,
      502,
    );
  }
});
test("лимит исключает вызов модели, внутренние ошибки не выдаются клиенту", async () => {
  const limited = await handleAnalyze(req({ text: EXAMPLE }), {
    ...deps,
    reserveRequest: async () => {
      throw new PublicError(429, "Лимит демо");
    },
    analyze: async () => assert.fail(),
  });
  assert.equal(limited.status, 429);
  const failed = await handleAnalyze(req({ text: EXAMPLE }), {
    ...deps,
    analyze: async () => {
      throw Error("PRIVATE");
    },
  });
  assert.equal(failed.status, 503);
  assert.ok(!(await failed.text()).includes("PRIVATE"));
});

test("чужие сайты не могут расходовать квоту через браузер", async () => {
  let called = false;
  const response = await handleAnalyze(
    new Request("https://brief.example/api/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://other.example",
        "Sec-Fetch-Site": "cross-site",
      },
      body: JSON.stringify({ text: "Разговор" }),
    }),
    {
      ...deps,
      reserveRequest: async () => {
        called = true;
      },
    },
  );
  assert.equal(response.status, 403);
  assert.equal(called, false);
});
