import { z } from "zod";

export const TEXT_LIMIT = 20_000;
export const EXAMPLE =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";
export const ResultSchema = z
  .object({
    summary: z.string(),
    tasks: z.array(
      z
        .object({
          description: z.string(),
          assignee: z.string().nullable(),
          dueDate: z.string().nullable(),
        })
        .strict(),
    ),
  })
  .strict();
export type MeetingResult = z.infer<typeof ResultSchema>;

export function validResult(value: unknown): MeetingResult | null {
  const parsed = ResultSchema.safeParse(value);
  if (!parsed.success) return null;
  const result = parsed.data;
  if (
    !result.summary.trim() ||
    result.tasks.some(
      (task) =>
        !task.description.trim() ||
        task.assignee?.trim() === "" ||
        task.dueDate?.trim() === "",
    )
  )
    return null;
  return result;
}
