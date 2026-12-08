import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { DataHealthView } from '../data-health-view';
import { adminService, type AdminDataHealth, type RestoreJob, type RestoreSnapshot } from '@/services/admin.service';

vi.mock('@/services/admin.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/admin.service')>('@/services/admin.service');
  return {
    ...actual,
    adminService: {
      ...actual.adminService,
      getDataHealth: vi.fn(),
      listRestoreSnapshots: vi.fn(),
      startRestore: vi.fn(),
      getRestoreJob: vi.fn(),
    },
  };
});

const MOCK_HEALTH: AdminDataHealth = {
  contentVersion: 'v1.0.0',
  lastSeededAt: '2026-12-08T00:00:00Z',
  ragMode: 'hybrid',
  embeddingsCount: 120,
  totalTables: 10,
  contentTableCount: 5,
  warningCount: 0,
  warnings: [],
  groups: [],
  tables: [],
};

const MOCK_SNAPSHOT: RestoreSnapshot = {
  snapshotId: '11111111-1111-4111-8111-111111111111',
  sha256: 'a'.repeat(64),
  createdAt: '2026-12-08T01:00:00Z',
  appCommit: '4a052d8',
  alembicRevision: '0032',
  postgresVersion: '16.4',
  extensions: { vector: '0.8.7' },
  assetCount: 12,
};

describe('DataHealthView - Admin Snapshot Restore Panel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminService.getDataHealth).mockResolvedValue(MOCK_HEALTH);
    vi.mocked(adminService.listRestoreSnapshots).mockResolvedValue({
      enabled: true,
      snapshots: [MOCK_SNAPSHOT],
    });
  });

  it('test_restore_panel_requires_typed_confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.startRestore).mockResolvedValue({
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'queued',
    });
    vi.mocked(adminService.getRestoreJob).mockResolvedValue({
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'completed',
      phase: 'completed',
      percent: 100,
      createdAt: '2026-12-08T01:05:00Z',
      updatedAt: '2026-12-08T01:06:00Z',
      startedAt: '2026-12-08T01:05:01Z',
      completedAt: '2026-12-08T01:06:00Z',
      backupReference: 'backups/neon-20261208',
      result: { restored: true },
      error: null,
    });

    renderWithProviders(<DataHealthView />);

    const submitBtn = await screen.findByTestId('restore-submit-button');
    expect(submitBtn).toBeDisabled();

    const input = screen.getByTestId('restore-confirmation-input');
    await user.type(input, 'WRONG PHRASE');
    expect(submitBtn).toBeDisabled();
    expect(adminService.startRestore).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'RESTORE LOCAL SNAPSHOT');
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);
    await waitFor(() => {
      expect(adminService.startRestore).toHaveBeenCalledWith(
        MOCK_SNAPSHOT.snapshotId,
        'RESTORE LOCAL SNAPSHOT',
      );
    });
  });

  it('test_restore_panel_displays_progress_and_backup', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.startRestore).mockResolvedValue({
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'queued',
    });
    vi.mocked(adminService.getRestoreJob).mockResolvedValue({
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'running',
      phase: 'restoring_database',
      percent: 65,
      createdAt: '2026-12-08T01:05:00Z',
      updatedAt: '2026-12-08T01:05:30Z',
      startedAt: '2026-12-08T01:05:01Z',
      completedAt: null,
      backupReference: 'backups/neon-before-restore-001',
      result: null,
      error: null,
    });

    renderWithProviders(<DataHealthView />);

    const input = await screen.findByTestId('restore-confirmation-input');
    await user.type(input, 'RESTORE LOCAL SNAPSHOT');
    await user.click(screen.getByTestId('restore-submit-button'));

    expect(await screen.findByText(/65%/)).toBeInTheDocument();
    expect(screen.getByText(/restoring_database/)).toBeInTheDocument();
    expect(screen.getByText(/backups\/neon-before-restore-001/)).toBeInTheDocument();
  });

  it('test_restore_panel_displays_failure_and_success', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.startRestore)
      .mockResolvedValueOnce({
        jobId: '22222222-2222-4222-8222-222222222222',
        status: 'queued',
      })
      .mockResolvedValueOnce({
        jobId: '33333333-3333-4333-8333-333333333333',
        status: 'queued',
      });
    const failedJob: RestoreJob = {
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'failed',
      phase: 'failed',
      percent: 40,
      createdAt: '2026-12-08T01:05:00Z',
      updatedAt: '2026-12-08T01:05:30Z',
      startedAt: '2026-12-08T01:05:01Z',
      completedAt: '2026-12-08T01:05:30Z',
      backupReference: 'backups/neon-before-fail',
      result: null,
      error: 'Checksum mismatch on staged archive.',
    };
    vi.mocked(adminService.getRestoreJob).mockResolvedValueOnce(failedJob);

    renderWithProviders(<DataHealthView />);

    const input = await screen.findByTestId('restore-confirmation-input');
    await user.type(input, 'RESTORE LOCAL SNAPSHOT');
    await user.click(screen.getByTestId('restore-submit-button'));

    expect(await screen.findByText(/Checksum mismatch on staged archive\./)).toBeInTheDocument();

    const succeededJob: RestoreJob = {
      ...failedJob,
      jobId: '33333333-3333-4333-8333-333333333333',
      status: 'completed',
      phase: 'completed',
      percent: 100,
      error: null,
      result: { restoredTables: 123 },
    };
    vi.mocked(adminService.getRestoreJob).mockResolvedValueOnce(succeededJob);

    await user.type(screen.getByTestId('restore-confirmation-input'), 'RESTORE LOCAL SNAPSHOT');
    await user.click(screen.getByTestId('restore-submit-button'));

    expect(await screen.findByTestId('restore-relogin-notice')).toBeInTheDocument();
  });

  it('test_restore_panel_disables_duplicate_job', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.startRestore).mockResolvedValue({
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'queued',
    });
    vi.mocked(adminService.getRestoreJob).mockResolvedValue({
      jobId: '22222222-2222-4222-8222-222222222222',
      status: 'running',
      phase: 'staging_assets',
      percent: 30,
      createdAt: '2026-12-08T01:05:00Z',
      updatedAt: '2026-12-08T01:05:10Z',
      startedAt: '2026-12-08T01:05:01Z',
      completedAt: null,
      backupReference: 'backups/neon-001',
      result: null,
      error: null,
    });

    renderWithProviders(<DataHealthView />);

    const input = await screen.findByTestId('restore-confirmation-input');
    await user.type(input, 'RESTORE LOCAL SNAPSHOT');
    const submitBtn = screen.getByTestId('restore-submit-button');
    await user.click(submitBtn);

    await screen.findByText(/staging_assets/);
    expect(submitBtn).toBeDisabled();
    expect(adminService.startRestore).toHaveBeenCalledTimes(1);
  });
});
