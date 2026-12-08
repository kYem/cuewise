import { ALL_FOCUS_IMAGE_CATEGORIES, FOCUS_IMAGE_CATEGORIES } from '@cuewise/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HOSTED_ART, hostedThumbUrl, isHostedCategory } from '../../utils/hosted-art';
import { CURATED_PHOTOS } from '../../utils/unsplash-catalog';
import { ThumbPicker } from './ThumbPicker';

function tileStyle(category: (typeof ALL_FOCUS_IMAGE_CATEGORIES)[number]): string {
  render(<ThumbPicker value="nature" onChange={vi.fn()} />);
  const tile = screen.getByRole('button', { name: FOCUS_IMAGE_CATEGORIES[category] });
  return tile.getAttribute('style') ?? '';
}

describe('ThumbPicker', () => {
  const photoCategories = ALL_FOCUS_IMAGE_CATEGORIES.filter((category) => category !== 'drawn');

  it.each(photoCategories)('shows a %s photo from its own catalog', (category) => {
    const style = tileStyle(category);
    const sources = isHostedCategory(category)
      ? HOSTED_ART[category].map((slug) => hostedThumbUrl(category, slug))
      : CURATED_PHOTOS[category].map((photo) => `https://images.unsplash.com/${photo.id}?`);

    expect(sources.some((source) => style.includes(source))).toBe(true);
  });

  it('draws the Drawn tile instead of fetching it', () => {
    expect(tileStyle('drawn')).toContain('data:image/svg+xml,');
  });

  it('requests a thumbnail-sized image, not the full wallpaper', () => {
    expect(tileStyle('cars')).toContain('w=200&h=112&fit=crop&auto=format');
  });

  it('marks only the chosen theme as selected', () => {
    render(<ThumbPicker value="classical" onChange={vi.fn()} />);
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([
      screen.getByRole('button', { name: 'Classical' }),
    ]);
  });

  it('reports the picked theme', () => {
    const onChange = vi.fn();
    render(<ThumbPicker value="nature" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'AI' }));

    expect(onChange).toHaveBeenCalledWith('ai');
  });
});
