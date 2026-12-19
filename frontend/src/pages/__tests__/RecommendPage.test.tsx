import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Recommend } from '../Recommend';

vi.mock('../../api/models', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/models')>()),
  isDemo: false,
}));

vi.mock('../../store/AppProvider', () => ({
  useApp: () => ({ records: [] }),
}));

describe('Recommend — live consent', () => {
  it('requires explicit consent before enabling a live recommendation request', async () => {
    const user = userEvent.setup();
    render(<Recommend />);

    await user.type(screen.getByRole('textbox', { name: 'Mô tả buổi chơi' }), 'Game hợp tác cho bốn người');

    const submit = screen.getByRole('button', { name: 'Tìm game phù hợp' });
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole('checkbox', {
      name: /đồng ý gửi mô tả buổi chơi/i,
    }));

    expect(submit).toBeEnabled();
  });
});
