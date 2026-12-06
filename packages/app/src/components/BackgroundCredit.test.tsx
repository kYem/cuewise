import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BackgroundCredit } from './BackgroundCredit';

const CURATED_URL = 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=1920';
const HOSTED_URL = 'https://assets.cuewise.app/backgrounds/anime/rainy-blue-hour.webp';
const UNKNOWN_URL = 'https://images.unsplash.com/photo-1000000000000-000000000000?w=1920';

describe('BackgroundCredit', () => {
  it('credits Unsplash for the current photo', () => {
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    const link = screen.getByRole('link', { name: /unsplash/i });
    expect(link).toHaveAttribute('href', expect.stringContaining('unsplash.com'));
  });

  it('says only that the photo is from Unsplash when the photographer is unknown', () => {
    // The credit spans a text node and the link, so assert on the rendered line as read.
    const { container } = render(<BackgroundCredit imageUrl={UNKNOWN_URL} onRefresh={vi.fn()} />);

    expect(container.textContent).toContain('Photo from Unsplash');
    expect(container.textContent).not.toContain('Photo by');
  });

  it('names the photographer for a credited catalog photo', () => {
    const { container } = render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    expect(container.textContent).toContain('Photo by Urban Vintage');
  });

  it('leads with the location when the catalog knows it', () => {
    const { container } = render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    expect(container.textContent).toContain('Ciucaș Peak, Romania');
  });

  it('keeps the photographer credit reachable when a location is shown', () => {
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    const link = screen.getByRole('link', { name: 'Urban Vintage' });
    expect(link).toHaveAttribute('href', expect.stringContaining('unsplash.com/@urban_vintage'));
  });

  it('shows just the photographer when the photo has no location tag', () => {
    render(
      <BackgroundCredit
        imageUrl="https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1920"
        onRefresh={vi.fn()}
      />
    );

    expect(screen.getByText('v2osk', { selector: 'p' })).toBeInTheDocument();
  });

  it('keeps the full byline in the popover when only the photographer is shown', () => {
    render(
      <BackgroundCredit
        imageUrl="https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1920"
        onRefresh={vi.fn()}
      />
    );

    const panel = screen.getByRole('link', { name: 'v2osk' }).closest('.absolute');
    expect(panel?.textContent).toContain('Photo by v2osk on Unsplash');
  });

  it('shows just Unsplash when neither the place nor the photographer is known', () => {
    render(<BackgroundCredit imageUrl={UNKNOWN_URL} onRefresh={vi.fn()} />);

    expect(screen.getByText('Unsplash', { selector: 'p' })).toBeInTheDocument();
  });

  it('floats the byline above the credit line so revealing it cannot move the refresh control', () => {
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    const panel = screen.getByRole('link', { name: 'Urban Vintage' }).closest('.absolute');
    expect(panel).not.toBeNull();
    expect(panel?.className).toContain('bottom-full');
  });

  it('bridges the gap to the credit line with padding so the pointer can reach the links', () => {
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    // A margin gap belongs to no element, so the pointer loses :hover crossing it and the
    // panel disappears before it can be clicked.
    const panel = screen.getByRole('link', { name: 'Urban Vintage' }).closest('.absolute');
    expect(panel?.className).toContain('pb-2');
    expect(panel?.className).not.toContain('mb-');
  });

  it('offers a control to change the background', () => {
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={vi.fn()} />);

    expect(screen.getByRole('button', { name: /new background/i })).toBeInTheDocument();
  });

  it('asks for a new background when the control is pressed', () => {
    const onRefresh = vi.fn();
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={onRefresh} />);

    fireEvent.click(screen.getByRole('button', { name: /new background/i }));

    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('blocks repeat presses while a refresh is in flight', () => {
    const onRefresh = vi.fn();
    render(<BackgroundCredit imageUrl={CURATED_URL} onRefresh={onRefresh} isRefreshing />);

    const button = screen.getByRole('button', { name: /new background/i });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('captions our own art by title, without an Unsplash credit', () => {
    const { container } = render(<BackgroundCredit imageUrl={HOSTED_URL} onRefresh={vi.fn()} />);

    expect(container.textContent).toBe('Rainy blue hour');
    expect(screen.queryByRole('link', { name: /unsplash/i })).not.toBeInTheDocument();
  });

  it('offers a fresh background over our own art', () => {
    render(<BackgroundCredit imageUrl={HOSTED_URL} onRefresh={vi.fn()} />);

    expect(screen.getByRole('button', { name: /new background/i })).toBeInTheDocument();
  });

  it('renders nothing without an image to credit', () => {
    const { container } = render(<BackgroundCredit imageUrl={null} onRefresh={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('credits nobody for an image the user supplied themselves', () => {
    const { container } = render(
      <BackgroundCredit imageUrl="data:image/jpeg;base64,abc123" onRefresh={vi.fn()} />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('offers no refresh control for a user-supplied image', () => {
    render(<BackgroundCredit imageUrl="data:image/jpeg;base64,abc123" onRefresh={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /new background/i })).not.toBeInTheDocument();
  });
});
