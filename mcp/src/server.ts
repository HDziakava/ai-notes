import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { createNotesApi, NotesApiError } from './notes-api.ts';

const MAX_SEARCH_RESULTS = 20;

export interface ServerOptions {
  apiUrl: string;
  /** How long to wait for a complete answer from the API. */
  timeoutMs: number;
}

export function createServer({ apiUrl, timeoutMs }: ServerOptions): McpServer {
  const api = createNotesApi(apiUrl, timeoutMs);
  const server = new McpServer({ name: 'ai-notes', version: '1.0.0' });

  server.registerTool(
    'search_notes',
    {
      description:
        "Search the user's notes. A note matches when every word of the query appears in its " +
        'title or body, in any order. Words also match inside longer words. Case is ignored, ' +
        'but accents count. ' +
        `Returns the ${MAX_SEARCH_RESULTS} most recently updated matches at most, and \`total\`, ` +
        'the number of all matches: if it is higher, narrow the query. Without a query, returns ' +
        'the most recently updated notes. ' +
        'The results have no note text: use get_note with an id to read a note.',
      inputSchema: z.object({
        query: z.string().optional().describe('Words to search for, 200 characters at most'),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ query = '' }, ctx) =>
      toResult(async () => {
        const notes = await api.search(query, ctx.mcpReq.signal);
        return { total: notes.length, notes: notes.slice(0, MAX_SEARCH_RESULTS) };
      }),
  );

  server.registerTool(
    'get_note',
    {
      description:
        'Read one note in full, including its body of up to 50,000 characters. ' +
        'Use search_notes to find its id.',
      inputSchema: z.object({
        id: z.int().positive().describe('The id of the note, from search_notes or create_note'),
      }),
      annotations: { readOnlyHint: true },
      // Claude Code saves longer results to a file, by default from 50,000 characters.
      _meta: { 'anthropic/maxResultSizeChars': 200_000 },
    },
    ({ id }, ctx) => toResult(() => api.get(id, ctx.mcpReq.signal)),
  );

  server.registerTool(
    'create_note',
    {
      description:
        'Create a new note. The title or the body can be blank, but not both. ' +
        'Each call creates another note, even with the same text. Existing notes are not changed.',
      inputSchema: z.object({
        title: z.string().describe('Plain text, 200 characters at most'),
        body: z.string().describe('Plain text, 50,000 characters at most'),
      }),
    },
    (note, ctx) =>
      toResult(
        () => api.create(note, ctx.mcpReq.signal),
        ' The note may have been saved. Search for it before trying again.',
      ),
  );

  return server;
}

/**
 * Turns the outcome of an API call into a tool result. The hint is added to the message of
 * a failed call that the API may have carried out anyway.
 */
async function toResult(call: () => Promise<unknown>, hint = ''): Promise<CallToolResult> {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(await call()) }] };
  } catch (error) {
    if (!(error instanceof NotesApiError)) throw error;
    const text = error.mayHaveSucceeded ? error.message + hint : error.message;
    return { content: [{ type: 'text', text }], isError: true };
  }
}
