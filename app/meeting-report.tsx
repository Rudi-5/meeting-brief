import type { MeetingResult } from "../lib/contract";

export function reportText(result: MeetingResult) {
  const lines = result.tasks.map((task) =>
    [task.description, task.assignee, task.dueDate].filter(Boolean).join(" — "),
  );
  return [
    "Резюме встречи",
    result.summary,
    "",
    "Задачи",
    ...(lines.length ? lines : ["На этой встрече задач не зафиксировано."]),
  ].join("\n");
}

export function MeetingReport({
  result,
  copyStatus,
}: {
  result: MeetingResult;
  copyStatus?: string;
}) {
  return (
    <div className="results">
      <h3>Краткое резюме</h3>
      <p className="summary">{result.summary}</p>
      <div className="tasksTitle">
        <h3>Задачи</h3>
        <span>{result.tasks.length}</span>
      </div>
      {result.tasks.length ? (
        <ol>
          {result.tasks.map((task, i) => (
            <li key={i}>
              <span className="index" aria-hidden="true" />
              <div>
                <strong>{task.description}</strong>
                {(task.assignee || task.dueDate) && (
                  <div className="meta">
                    {task.assignee && (
                      <span>Ответственный · {task.assignee}</span>
                    )}
                    {task.dueDate && <span>Срок · {task.dueDate}</span>}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p>На этой встрече задач не зафиксировано.</p>
      )}
      {copyStatus && (
        <p className="copyStatus" role="status">
          {copyStatus}
        </p>
      )}
    </div>
  );
}
