import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import RulesFinderPage from '../RulesFinderPage';

vi.mock('../../api/models', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/models')>()),
  isDemo: false,
}));

vi.mock('../../api/client', () => ({
  api: { recommend: vi.fn() },
  errorMessage: (cause: unknown) => String(cause),
}));

const recommendations = {
  items: [{
    game: { id: 'ti-len', name: 'Tiến Lên', genres: ['Bài'] },
    reason: 'Phù hợp với nhóm chơi.',
  }],
  mode: 'live' as const,
  interpretation: 'Bộ lọc nhận diện: 4 người chơi.',
};

function renderPage() {
  return render(
    <MemoryRouter>
      <RulesFinderPage />
    </MemoryRouter>,
  );
}

describe('RulesFinderPage', () => {
  beforeEach(() => {
    vi.mocked(api.recommend).mockReset();
    vi.mocked(api.recommend).mockResolvedValue(recommendations);
  });

  it('requires consent, recommends a game, then links to that game’s rules', async () => {
    const user = userEvent.setup();
    renderPage();

    const search = screen.getByRole('button', { name: 'Tìm game' });
    await user.type(screen.getByRole('textbox', { name: 'Mô tả game muốn tìm' }), 'Game bài cho bốn người');
    expect(search).toBeDisabled();
    expect(screen.queryByRole('heading', { name: /Tiến Lên/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /đồng ý gửi mô tả/i }));
    expect(search).toBeEnabled();
    await user.click(search);

    expect(api.recommend).toHaveBeenCalledWith(
      'Game bài cho bốn người',
      [],
      expect.any(AbortSignal),
      true,
    );
    const askRules = await screen.findByRole('link', { name: 'Hỏi luật game này' });
    expect(askRules).toHaveAttribute('href', '/games/ti-len/rules');
  });
});
