import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  './utils/image-preload-cache',
  async () => (await import('./__fixtures__/app-module-stubs')).imagePreloadCacheStub
);
vi.mock(
  './utils/unsplash',
  async () => (await import('./__fixtures__/app-module-stubs')).unsplashStub
);

import { installAppRenderStubs } from './__fixtures__/app-render.fixtures';
import App from './App';
import { FakeSyncController } from './sync/__fixtures__/fake-sync-controller';

async function openWelcomeWidgetStep() {
  const welcome = await screen.findByRole('dialog', { name: 'Welcome to Cuewise' });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  return welcome;
}

describe('welcome sign-in', () => {
  beforeEach(() => {
    installAppRenderStubs();
    window.location.hash = '';
  });

  it('closes the welcome and opens Account & Sync', async () => {
    render(<App syncController={new FakeSyncController()} />);
    await openWelcomeWidgetStep();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in to sync' }));

    const settings = await screen.findByRole('dialog', { name: 'Settings' });
    expect(settings).toHaveTextContent('Sign in to Cuewise');
    expect(screen.queryByRole('dialog', { name: 'Welcome to Cuewise' })).not.toBeInTheDocument();
  });

  it('offers no sign-in on a build without sync', async () => {
    render(<App />);
    await openWelcomeWidgetStep();

    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in to sync' })).not.toBeInTheDocument();
  });
});
