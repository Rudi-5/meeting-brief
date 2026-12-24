"use client";

import { History } from "./history";
import { MeetingReport, reportText } from "./meeting-report";
import {
  makeMeeting,
  saveLocalMeeting,
  type SavedMeeting,
} from "../lib/history";
import { Dictation } from "./dictation";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  EXAMPLE,
  TEXT_LIMIT,
  validResult,
  type MeetingResult,
} from "../lib/contract";

function PaperIcon({ checks = false }: { checks?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={"paper-icon" + (checks ? " checks" : "")}
    >
      <i />
      <i />
      <i />
    </span>
  );
}
function EmptyPage({ busy }: { busy: boolean }) {
  return (
    <div className="empty">
      <div
        className={"sheets" + (busy ? " processing" : "")}
        aria-hidden="true"
      >
        <div className="backSheet" />
        <div className="frontSheet">
          <div className="sheetAccent" />
          <div className="sheetLine" />
          <div className="sheetLine short" />
          <div className="sheetRule" />
          <div className="sheetTask" />
          <div className="sheetTask" />
        </div>
      </div>
      <h3>{busy ? "Разбираем встречу…" : "Здесь появятся итоги"}</h3>
      <p>
        {busy
          ? "Выделяем решения и поручения из текста."
          : "После анализа вы увидите резюме, задачи и тех, кто за них отвечает."}
      </p>
    </div>
  );
}
export default function Home() {
  const [unsaved, setUnsaved] = useState<SavedMeeting | null>(null);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState(""),
    [result, setResult] = useState<MeetingResult | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [invalid, setInvalid] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [historyNotice, setHistoryNotice] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const input = useRef<HTMLTextAreaElement>(null),
    output = useRef<HTMLElement>(null),
    help = useRef<HTMLDialogElement>(null);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);
  useEffect(() => {
    if (result) {
      output.current?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 780px)").matches)
        output.current?.scrollIntoView({ block: "start" });
    }
  }, [result]);
  function update(value: string) {
    setText(value);
    setError("");
    setInvalid(false);
    setResult(null);
    setCopyStatus("");
    setHistoryNotice("");
    setUnsaved(null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || dictating) return;
    if (!text.trim()) {
      setInvalid(true);
      setError("Введите текст встречи или вставьте пример.");
      input.current?.focus();
      return;
    }
    const createdAt = new Date().toISOString();
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setError("");
    setResult(null);
    setCopyStatus("");
    setHistoryNotice("");
    const timeout = setTimeout(() => controller.abort(), 55_000);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim() }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          typeof data?.error === "string"
            ? data.error
            : "Сервис временно недоступен. Повторите попытку.",
        );
        return;
      }
      const parsed = validResult(data);
      if (!parsed) {
        setError("Ответ пришёл в неожиданном формате. Попробуйте ещё раз.");
        return;
      }
      setResult(parsed);
      const entry = makeMeeting(text.trim(), parsed, createdAt);
      setUnsaved(entry);
      try {
        saveLocalMeeting(entry);
        setUnsaved(null);
        setHistoryNotice("Сохранено в истории");
      } catch {
        setHistoryNotice(
          "Отчёт готов, но браузер не смог сохранить его в историю. Скопируйте отчёт, чтобы не потерять его.",
        );
      }
    } catch {
      setError(
        controller.signal.aborted
          ? "Время ожидания истекло. Попробуйте ещё раз."
          : "Нет соединения с сервером. Проверьте сеть и попробуйте ещё раз.",
      );
    } finally {
      clearTimeout(timeout);
      inFlight.current = null;
      setBusy(false);
    }
  }
  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(reportText(result));
      setCopyStatus("Скопировано");
    } catch {
      setCopyStatus("Выделите результат и скопируйте вручную.");
    }
  }
  return (
    <>
      <header className="bar">
        <div className="wrap barInner">
          <div className="brand">
            <span className="brandMark" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Протокол
          </div>
          <nav className="bar-actions" aria-label="Разделы приложения">
            <History />
            <button className="help" onClick={() => help.current?.showModal()}>
              <span aria-hidden="true">?</span>Как пользоваться
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <h1>Итоги встречи</h1>
          <p>
            Всё, о чём договорились. Резюме и задачи из текста вашей встречи.
          </p>
        </div>
        <div className="workspace">
          <section className="panel editor" aria-labelledby="inputHeading">
            <header className="panelHead">
              <div className="heading">
                <PaperIcon />
                <h2 id="inputHeading">Текст встречи</h2>
              </div>
              <button
                className="example"
                disabled={busy || dictating || saving || text === EXAMPLE}
                onClick={() => {
                  if (
                    text.trim() &&
                    !window.confirm("Заменить введённый текст примером?")
                  )
                    return;
                  update(EXAMPLE);
                  input.current?.focus();
                }}
              >
                Вставить пример
              </button>
            </header>
            <form onSubmit={submit} noValidate>
              <div className={"writing" + (invalid ? " invalid" : "")}>
                <textarea
                  ref={input}
                  aria-label="Текст встречи"
                  aria-invalid={invalid}
                  aria-describedby={error ? "error length" : "length"}
                  value={text}
                  onChange={(e) => update(e.target.value)}
                  maxLength={TEXT_LIMIT}
                  readOnly={busy || dictating || saving}
                  placeholder="Вставьте сюда текст разговора…"
                  spellCheck={false}
                />
                <Dictation
                  text={text}
                  disabled={busy}
                  onText={update}
                  onActive={setDictating}
                />
                <div className="counter" id="length">
                  {text.length.toLocaleString("ru-RU")} / 20 000
                </div>
              </div>
              {error && (
                <p id="error" role="alert" className="error">
                  {error}
                </p>
              )}
              <div className="submitRow">
                <button
                  className="primary"
                  disabled={busy || dictating || saving}
                  type="submit"
                >
                  {busy ? (
                    <>
                      <span className="spinner" />
                      Идёт анализ
                    </>
                  ) : (
                    <>
                      {error && !invalid
                        ? "Повторить анализ"
                        : "Разобрать встречу"}
                      <span aria-hidden="true">→</span>
                    </>
                  )}
                </button>
              </div>
              <p className="privacy">
                Текст будет отправлен AI-провайдеру для анализа. Готовый отчёт
                сохранится в истории этого браузера.
              </p>
            </form>
          </section>
          <section
            className="panel output"
            ref={output}
            aria-labelledby="outputHeading"
            tabIndex={-1}
            aria-busy={busy}
          >
            <header className="panelHead">
              <div className="heading">
                <PaperIcon checks />
                <h2 id="outputHeading">Протокол встречи</h2>
              </div>
              {result && (
                <button className="example" onClick={copy}>
                  Скопировать
                </button>
              )}
            </header>
            {result ? (
              <>
                {unsaved && (
                  <button
                    className="example retry-save"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        saveLocalMeeting(unsaved);
                        setUnsaved(null);
                        setHistoryNotice("Сохранено в истории");
                      } catch {
                        setHistoryNotice(
                          "Сохранение пока недоступно. Скопируйте отчёт и повторите попытку позже.",
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {saving ? "Сохраняем…" : "Повторить сохранение"}
                  </button>
                )}
                {historyNotice && (
                  <p className="save-notice" role="status">
                    {historyNotice}
                  </p>
                )}
                <MeetingReport result={result} copyStatus={copyStatus} />
              </>
            ) : (
              <EmptyPage busy={busy} />
            )}
          </section>
        </div>
        <div className="sr" role="status">
          {busy ? "Анализ начался" : result ? "Протокол готов" : ""}
        </div>
      </main>
      <dialog ref={help} aria-labelledby="helpTitle">
        <div className="dialogHead">
          <h2 id="helpTitle">Как пользоваться</h2>
          <button
            className="close"
            onClick={() => help.current?.close()}
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>
        <ol className="helpSteps">
          <li>Вставьте расшифровку или нажмите «Вставить пример».</li>
          <li>Нажмите «Разобрать встречу» и дождитесь результата.</li>
          <li>
            Чтобы открыть прошлый отчёт, нажмите «История» вверху. История
            хранится только в этом браузере.
          </li>
          <li>
            Сверьте поручения с исходным текстом. Имена и сроки отображаются,
            когда они указаны в разговоре.
          </li>
        </ol>
      </dialog>
    </>
  );
}
