"use client";

import { useEffect, useRef, useState } from "react";
import { TEXT_LIMIT } from "../lib/contract";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function Dictation({
  text,
  disabled,
  onText,
  onActive,
}: {
  text: string;
  disabled: boolean;
  onText: (text: string) => void;
  onActive: (active: boolean) => void;
}) {
  const [state, setState] = useState<"idle" | "listening" | "stopping">("idle");
  const [message, setMessage] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  const textRef = useRef(text);
  useEffect(() => {
    onTextRef.current = onText;
    textRef.current = text;
  }, [onText, text]);
  useEffect(
    () => () => {
      const current = recognition.current;
      if (current) {
        current.onend = null;
        current.onerror = null;
        current.onresult = null;
        current.abort();
      }
    },
    [],
  );
  useEffect(() => {
    if (disabled) recognition.current?.stop();
  }, [disabled]);

  function toggle() {
    if (recognition.current) {
      setState("stopping");
      setMessage("Завершаем диктовку…");
      recognition.current.stop();
      return;
    }
    const speechWindow = window as SpeechWindow;
    const Constructor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Constructor) {
      setMessage(
        "Диктовка недоступна в этом браузере. Откройте приложение в Chrome или Safari.",
      );
      return;
    }
    if (textRef.current.length >= TEXT_LIMIT) {
      setMessage("Достигнут предел 20 000 символов.");
      return;
    }
    const current = new Constructor();
    current.lang = "ru-RU";
    current.continuous = true;
    current.interimResults = true;
    let committed = textRef.current;
    const separator = (value: string) =>
      value && !/\s$/.test(value) ? " " : "";
    current.onresult = (event) => {
      // Results include earlier segments again. Rebuild from this session's base.
      const final: string[] = [],
        interim: string[] = [];
      for (const result of Array.from(event.results)) {
        (result.isFinal ? final : interim).push(result[0].transcript.trim());
      }
      const base = textRef.current;
      // Only append newly confirmed segments; interim words stay in the status line.
      const finalText = final.filter(Boolean).join(" ");
      committed = (
        finalText
          ? sessionBase + separator(sessionBase) + finalText
          : sessionBase
      ).slice(0, TEXT_LIMIT);
      if (committed !== base) onTextRef.current(committed);
      setMessage(interim.join(" ") || "Слушаю…");
      if (committed.length >= TEXT_LIMIT) {
        setMessage("Достигнут предел 20 000 символов.");
        current.stop();
      }
    };
    const sessionBase = committed;
    let failed = false;
    current.onerror = (event) => {
      failed = true;
      const errors: Record<string, string> = {
        "not-allowed": "Разрешите доступ к микрофону в настройках браузера.",
        "service-not-allowed":
          "Браузер запретил распознавание речи. Попробуйте Chrome или Safari.",
        "audio-capture": "Микрофон недоступен. Проверьте его подключение.",
        "no-speech":
          "Речь не обнаружена. Нажмите микрофон и попробуйте ещё раз.",
        network: "Нет связи со службой распознавания. Проверьте интернет.",
        "language-not-supported":
          "Распознавание русского языка недоступно в этом браузере.",
        aborted: "Диктовка остановлена.",
      };
      setMessage(
        errors[event.error] ||
          "Не удалось распознать речь. Попробуйте ещё раз.",
      );
    };
    current.onend = () => {
      recognition.current = null;
      onActive(false);
      setState("idle");
      if (!failed)
        setMessage(
          committed !== sessionBase
            ? "Диктовка завершена. Текст можно редактировать."
            : "Речь не распознана. Попробуйте ещё раз.",
        );
    };
    recognition.current = current;
    onActive(true);
    setState("listening");
    setMessage("Слушаю…");
    try {
      current.start();
    } catch {
      recognition.current = null;
      onActive(false);
      setState("idle");
      setMessage("Не удалось включить микрофон. Попробуйте ещё раз.");
    }
  }
  const active = state !== "idle";
  return (
    <div className="voice">
      <div className="voice-controls">
        <span className="voice-status" role="status">
          {message}
        </span>
        <button
          type="button"
          className={"mic" + (active ? " recording" : "")}
          disabled={disabled || state === "stopping"}
          onClick={toggle}
          aria-label={active ? "Остановить диктовку" : "Надиктовать текст"}
          aria-pressed={active}
          title={active ? "Остановить диктовку" : "Надиктовать текст"}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {active ? (
              <rect
                x="7"
                y="7"
                width="10"
                height="10"
                rx="2"
                fill="currentColor"
                stroke="none"
              />
            ) : (
              <>
                <rect x="9" y="3" width="6" height="12" rx="3" />
                <path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3M9 21h6" />
              </>
            )}
          </svg>
        </button>
      </div>
      {active && (
        <p className="voice-disclosure">
          Браузер может передавать речь своей службе распознавания.
        </p>
      )}
    </div>
  );
}
