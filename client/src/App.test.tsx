import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('shows that the API is connected', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  render(<App />);

  expect(await screen.findByText('API: connected')).toBeTruthy();
});

test('shows that the API is unavailable when it returns an error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 502 })));
  render(<App />);

  expect(await screen.findByText('API: unavailable')).toBeTruthy();
});

test('shows that the API is unavailable when the request fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network error')));
  render(<App />);

  expect(await screen.findByText('API: unavailable')).toBeTruthy();
});
