import { z } from "zod";

export const NoteIdSchema = z.string().min(1);
export type NoteId = z.infer<typeof NoteIdSchema>;

const TitleSchema = z.string().min(1).max(200);
const ContentSchema = z.string();

export const NoteSchema = z.object({
  id: NoteIdSchema,
  title: TitleSchema,
  content: ContentSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Note = z.infer<typeof NoteSchema>;

export const CreateNoteInputSchema = NoteSchema.pick({
  title: true,
  content: true,
});
export type CreateNoteInput = z.infer<typeof CreateNoteInputSchema>;

export const UpdateNoteInputSchema = z
  .object({
    title: TitleSchema.optional(),
    content: ContentSchema.optional(),
  })
  .refine((input) => input.title !== undefined || input.content !== undefined, {
    message: "At least one of title or content is required",
  });
export type UpdateNoteInput = z.infer<typeof UpdateNoteInputSchema>;

export const SearchQuerySchema = z.string().trim().min(1).max(200);
export type SearchQuery = z.infer<typeof SearchQuerySchema>;
