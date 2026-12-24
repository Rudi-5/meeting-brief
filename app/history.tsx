"use client";

import { useRef, useState, useMemo, useSyncExternalStore } from "react";
import {
  HISTORY_EVENT,
  HISTORY_KEY,
  parseHistory,
  deleteMeeting,
} from "../lib/history";
import { MeetingReport, reportText } from "./meeting-report";

function subscribe(notify: () => void) {
  const changed = (event: StorageEvent) => {
    if (!event.key || event.key === HISTORY_KEY) notify();
  };
  window.addEventListener(HISTORY_EVENT, notify);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(HISTORY_EVENT, notify);
    window.removeEventListener("storage", changed);
  };
}
function snapshot() {
  try {
    return localStorage.getItem(HISTORY_KEY);
  } catch {
    return "unavailable";
  }
}
const serverSnapshot = () => null;
function dateLabel(date: string) {
  return new Date(date).toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function History() {
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const { entries, storageError } = useMemo(() => {
    try {
      return { entries: parseHistory(raw), storageError: "" };
    } catch {
      return {
        entries: [],
        storageError:
          "Не удалось прочитать историю. Проверьте, разрешено ли браузеру хранить данные сайта. Существующие записи не изменены.",
      };
    }
  }, [raw]);
  const [changing, setChanging] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const selected = entries.find((entry) => entry.id === selectedId);
  const filtered = entries.filter((entry) =>
    `${entry.title} ${entry.text} ${entry.result.summary}`
      .toLocaleLowerCase("ru-RU")
      .includes(query.trim().toLocaleLowerCase("ru-RU")),
  );

  function back() {
    setSelectedId(null);
    setNotice("");
    requestAnimationFrame(() => listHeading.current?.focus());
  }
  async function copy() {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(reportText(selected.result));
      setNotice("Скопировано");
    } catch {
      setNotice("Выделите отчёт и скопируйте вручную.");
    }
  }
  return (
    <>
      <button
        className="history-trigger"
        onClick={() => {
          setSelectedId(null);
          setQuery("");
          setNotice("");
          dialog.current?.showModal();
        }}
        aria-haspopup="dialog"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7M12 7v5l3 2" />
        </svg>
        История
        {entries.length > 0 && (
          <span className="history-count">{entries.length}</span>
        )}
      </button>
      <dialog
        ref={dialog}
        className="history-dialog"
        aria-labelledby={selected ? "meetingTitle" : "historyTitle"}
      >
        <div className="dialogHead history-head">
          <div>
            {selected ? (
              <button className="history-back" onClick={back}>
                ← К истории
              </button>
            ) : (
              <h2 id="historyTitle" ref={listHeading} tabIndex={-1}>
                История встреч
              </h2>
            )}
          </div>
          <button
            className="close"
            aria-label="Закрыть историю"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {selected ? (
          <article className="history-detail">
            <div className="history-detail-title">
              <h2 id="meetingTitle" ref={detailHeading} tabIndex={-1}>
                {selected.title}
              </h2>
              <time dateTime={selected.createdAt}>
                {dateLabel(selected.createdAt)}
              </time>
              <div className="history-actions">
                <button className="example" onClick={copy}>
                  Скопировать отчёт
                </button>
                <button
                  className="history-delete"
                  disabled={changing}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Удалить эту встречу из истории? Восстановить её не получится.",
                      )
                    )
                      return;
                    setChanging(true);
                    try {
                      deleteMeeting(selected.id);
                      back();
                    } catch {
                      setNotice(
                        "Не удалось удалить встречу. Запись сохранена.",
                      );
                    } finally {
                      setChanging(false);
                    }
                  }}
                >
                  Удалить встречу
                </button>
              </div>
            </div>
            {notice && (
              <p className="history-notice" role="status">
                {notice}
              </p>
            )}
            <MeetingReport result={selected.result} />
            <details className="history-source">
              <summary>Исходный текст встречи</summary>
              <p>{selected.text}</p>
            </details>
          </article>
        ) : (
          <>
            <p className="history-explanation">
              Успешные разборы сохраняются автоматически. Только в этом
              браузере; очистка данных сайта удалит историю.
            </p>
            {notice && (
              <p className="history-notice" role="status">
                {notice}
              </p>
            )}
            {storageError && (
              <p className="error" role="alert">
                {storageError}
              </p>
            )}
            {entries.length ? (
              <>
                <input
                  className="history-search"
                  type="search"
                  aria-label="Поиск по истории"
                  placeholder="Найти встречу…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <ul className="history-list">
                  {filtered.map((entry) => (
                    <li key={entry.id}>
                      <button
                        className="history-entry"
                        onClick={() => {
                          setSelectedId(entry.id);
                          setNotice("");
                          requestAnimationFrame(() =>
                            detailHeading.current?.focus(),
                          );
                        }}
                      >
                        <span className="history-entry-title">
                          {entry.title}
                        </span>
                        <time dateTime={entry.createdAt}>
                          {dateLabel(entry.createdAt)}
                        </time>
                        <span className="history-preview">
                          {entry.result.summary}
                        </span>
                        <span className="history-open" aria-hidden="true">
                          ›
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {!filtered.length && (
                  <div className="history-empty">
                    <h3>Ничего не найдено</h3>
                    <p>Попробуйте другие слова из встречи.</p>
                  </div>
                )}
              </>
            ) : !storageError ? (
              <div className="history-empty">
                <h3>Встреч пока нет</h3>
                <p>
                  Разберите первую встречу — здесь появятся её тема, дата и
                  готовый отчёт.
                </p>
                <button
                  className="example"
                  onClick={() => dialog.current?.close()}
                >
                  К новой встрече
                </button>
              </div>
            ) : null}
          </>
        )}
      </dialog>
    </>
  );
}
