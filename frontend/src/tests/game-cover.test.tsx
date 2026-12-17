import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GameCover } from '../components/ui';

describe('GameCover', () => {
  it('uses a published ARATA photo when the API provides no image', () => {
    render(<GameCover game={{ id: 'the-chameleon', name: 'The Chameleon' }} />);

    expect(screen.getByRole('img', { name: 'Minh họa The Chameleon' })).toHaveAttribute(
      'src',
      expect.stringMatching(/\/published\/the-chameleon\.webp$/),
    );
  });

  it('keeps the existing cover URL for games without a local photo', () => {
    render(<GameCover game={{ id: 'dao-may', name: 'Đảo Mây', imageUrl: '/games/dao-may.svg' }} />);

    expect(screen.getByRole('img', { name: 'Minh họa Đảo Mây' })).toHaveAttribute(
      'src',
      '/games/dao-may.svg',
    );
  });

  it('shows the game name when its cover fails and retries when the cover changes', () => {
    const game = { id: 'dao-may', name: 'Đảo Mây', imageUrl: '/missing.svg' };
    const { rerender } = render(<GameCover game={game} />);
    fireEvent.error(screen.getByRole('img', { name: 'Minh họa Đảo Mây' }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Đảo Mây')).toBeVisible();

    rerender(<GameCover game={{ ...game, imageUrl: '/games/dao-may.svg' }} />);

    expect(screen.getByRole('img', { name: 'Minh họa Đảo Mây' })).toHaveAttribute(
      'src',
      '/games/dao-may.svg',
    );
  });
});
