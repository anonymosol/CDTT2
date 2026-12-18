import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import RulesAskPage from '../RulesAskPage';

vi.mock('../../api/models', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/models')>()),
  isDemo: false,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/games/:gameId/rules" element={<RulesAskPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RulesAskPage — hỏi đáp luật', () => {
  it('trả lời có nội dung và chip trích dẫn theo mục', async () => {
    const user = userEvent.setup();
    renderAt('/games/ti-len/rules');
    await user.click(await screen.findByRole('checkbox', { name: /đồng ý gửi câu hỏi/i }));
    await user.type(await screen.findByRole('textbox'), 'heo bị chặt bằng gì?');
    await user.click(screen.getByRole('button', { name: 'Hỏi' }));
    expect(await screen.findByText(/tứ quý/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Mục 4\.4/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /Mục 4\.4/ }));
    expect(await screen.findByRole('link', { name: /Nguồn: ti-len\.md/ })).toHaveAttribute(
      'href',
      'https://en.wikipedia.org/wiki/Ti%E1%BA%BFn_l%C3%AAn',
    );
  });

  it('hiện trạng thái không tìm thay khi hỏi ngoài tài liệu', async () => {
    const user = userEvent.setup();
    renderAt('/games/ti-len/rules');
    await user.click(await screen.findByRole('checkbox', { name: /đồng ý gửi câu hỏi/i }));
    await user.type(await screen.findByRole('textbox'), 'Catan?');
    await user.click(screen.getByRole('button', { name: 'Hỏi' }));
    expect(await screen.findByText('Chưa thể trả lời từ bộ luật')).toBeInTheDocument();
    expect(screen.getByText(/chưa tìm thấy đủ bằng chứng/i)).toBeInTheDocument();
  });

  it('yêu cầu đồng ý trước khi gửi câu hỏi và không gửi khi chưa đồng ý', async () => {
    const user = userEvent.setup();
    renderAt('/games/ti-len/rules');
    await user.type(await screen.findByRole('textbox'), 'heo bị chặt bằng gì?');
    expect(screen.getByRole('button', { name: 'Hỏi' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Làm sao để thắng?' })).toBeDisabled();
    expect(screen.queryByText(/Đang tra bộ luật/)).not.toBeInTheDocument();
  });

  it('ẩn feedback chưa được hỗ trợ khi chạy với backend live', async () => {
    const user = userEvent.setup();
    renderAt('/games/ti-len/rules');
    await user.click(await screen.findByRole('checkbox', { name: /đồng ý gửi câu hỏi/i }));
    await user.type(await screen.findByRole('textbox'), 'làm sao để thắng?');
    await user.click(screen.getByRole('button', { name: 'Hỏi' }));
    await screen.findAllByRole('button', { name: /Mục/ });
    expect(screen.queryByRole('button', { name: 'Báo sai' })).not.toBeInTheDocument();
  });
});
