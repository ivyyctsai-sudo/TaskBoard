import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/App';
import { TaskBoardStore } from '../../src/services/syncStore';

describe('PM TaskBoard UI end-to-end flows', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#today';
  });

  it('quick adds a self task and displays it immediately in Today Focus', async () => {
    const user = userEvent.setup();
    render(<App store={new TaskBoardStore()} />);

    const nav = screen.getByLabelText('桌面主導覽');
    await user.click(within(nav).getByText('⚡快點'));

    const titleInput = screen.getByLabelText('任務標題 *');
    await user.type(titleInput, '回覆主管 Q1 人力預算信');
    await user.click(screen.getByRole('button', { name: '立即儲存' }));

    expect(await screen.findByText('回覆主管 Q1 人力預算信')).toBeInTheDocument();
  });

  it('updates status on an existing delegated item via Quick Update Status tab', async () => {
    const user = userEvent.setup();
    const store = new TaskBoardStore();
    render(<App store={store} />);

    const nav = screen.getByLabelText('桌面主導覽');
    await user.click(within(nav).getByText('⚡快點'));
    await user.click(screen.getByRole('button', { name: /快更 Status/ }));

    await user.click(screen.getByText('提供壓測環境測試帳號清單'));
    await user.click(screen.getByRole('button', { name: /一鍵送出：已催辦，待回覆/ }));

    const updated = store.getSnapshot().data.tasks.find((t) => t.id === 'tsk_demo_del_1');
    expect(updated?.latest_status).toContain('已催辦，待回覆');
  });

  it('promotes comm residual_risk into Long-Term Thinking and displays it in Thinking tab', async () => {
    const user = userEvent.setup();
    const store = new TaskBoardStore();
    render(<App store={store} />);

    await user.click(screen.getByText('💬 溝通 / Issue'));
    await user.click(screen.getByText('確認退貨 API 逾時重試規格'));

    const promoteBtn = await screen.findByRole('button', { name: /一鍵將殘留問題轉入「長期思考」/ });
    await user.click(promoteBtn);

    expect(await screen.findByText('[殘留風險] 確認退貨 API 逾時重試規格')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '關閉視窗' }));
    await user.click(screen.getByText('🧠 長期思考'));
    expect(screen.getByText('[殘留風險] 確認退貨 API 逾時重試規格')).toBeInTheDocument();
  });

  it('copies person-grouped delegated chase list using Template 2', async () => {
    const user = userEvent.setup();
    const writeSpy = vi.spyOn(navigator.clipboard, 'writeText');
    render(<App store={new TaskBoardStore()} />);

    await user.click(screen.getByText('📣 交辦確認'));
    const copyBtns = await screen.findAllByRole('button', { name: /複製該員待催清單/ });
    await user.click(copyBtns[0]);

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const copied = writeSpy.mock.calls[0][0] as string;
    expect(copied).toContain('Hi Alex');
    expect(copied).toContain('提供壓測環境測試帳號清單');
  });

  it('logs incident on SystemLog and registers a linked Issue', async () => {
    const user = userEvent.setup();
    const store = new TaskBoardStore();
    render(<App store={store} />);

    await user.click(screen.getByText('🛠️ 系統日誌'));
    await user.click(screen.getByText('OMS 訂單系統日誌'));

    const issueInput = screen.getByPlaceholderText('輸入查無根因需跨部門討論的異常 Issue...');
    await user.type(issueInput, '查無結帳交易偶發鎖死主因');
    await user.click(screen.getByRole('button', { name: '登記系統 Issue' }));

    const createdIssue = store
      .getSnapshot()
      .data.tasks.find((t) => t.title === '查無結帳交易偶發鎖死主因');
    expect(createdIssue?.type).toBe('comm');
    expect(createdIssue?.system_log_id).toBe('sys_demo_1');
  });

  it('imports projects via CSV with Background/Objective/Scope&Plan/Progress in Projects tab', async () => {
    const user = userEvent.setup();
    render(<App store={new TaskBoardStore()} />);

    await user.click(screen.getByText('📁 進行中專案'));
    await user.click(screen.getByRole('button', { name: '匯入專案' }));

    const textarea = screen.getByLabelText('或直接貼上 JSON / CSV 內容');
    const csvPayload =
      'name,priority,background,objective,scope_and_plan,progress\nERP自動拋帳專案,high,人工拋帳易錯,100%自動化,Phase1介接,15%規格定案';
    await user.click(textarea);
    await user.paste(csvPayload);

    await user.click(screen.getByRole('button', { name: /確認匯入/ }));

    expect(await screen.findByText('ERP自動拋帳專案')).toBeInTheDocument();
    expect(screen.getByText('15%規格定案')).toBeInTheDocument();
  });
});
