import { z } from "zod";

export const NoteSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  content: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Note = z.infer<typeof NoteSchema>;

export const CreateNoteInputSchema = NoteSchema.pick({
  title: true,
  content: true,
});
export type CreateNoteInput = z.infer<typeof CreateNoteInputSchema>;
