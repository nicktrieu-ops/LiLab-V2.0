import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { CloudDownload, DatabaseBackup, History, Play, RotateCcw, ShieldCheck } from 'lucide-react';
import { auth, db, getAppCheckHeader } from '../../firebase';
import { biText } from '../../i18n';
import { PanelCard, SectionHeader, StatusText } from '../ui/Primitives';
import type { BackupRun, LangCode } from '../../types';

interface BackupsPanelProps {
  lang: LangCode;
  onFlash: (msg: string) => void;
}

async function authedFetch(path: string, init: RequestInit = {}) {
  const me = auth.currentUser;
  if (!me) throw new Error('Sign in again to continue.');
  const token = await me.getIdToken();
  return fetch(path, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}`, ...(await getAppCheckHeader()) },
  });
}

const fmtSize = (n?: number) => (!n ? '—' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * Super Admin only. A server job copies the whole database to private cloud storage every night
 * and keeps 30 days. Only Super Admins can list, download, run or restore backups (database rules
 * and server checks both enforce this).
 */
export const BackupsPanel: React.FC<BackupsPanelProps> = ({ lang, onFlash }) => {
  const [runs, setRuns] = useState<BackupRun[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState('');

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'backup_runs'), orderBy('startedAt', 'desc'), limit(40)),
        (snap) => setRuns(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as BackupRun)),
        () => setRuns([])
      ),
    []
  );

  const runNow = async () => {
    setBusy('run');
    try {
      const r = await authedFetch('/api/admin/backups/run', { method: 'POST' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Backup failed.');
      onFlash(biText(lang, `Backup saved: ${data.docCount} records.`, `Đã sao lưu: ${data.docCount} bản ghi.`));
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusy(null);
    }
  };

  const download = async (run: BackupRun) => {
    setBusy(`dl_${run.id}`);
    try {
      const r = await authedFetch(`/api/admin/backups/${encodeURIComponent(run.id)}/download`);
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data.error || 'Download failed.');
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (run.objectKey || `${run.id}.json.gz`).split('/').pop() || 'lilab-backup.json.gz';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusy(null);
    }
  };

  const restore = async (run: BackupRun) => {
    setBusy(`rs_${run.id}`);
    try {
      const r = await authedFetch(`/api/admin/backups/${encodeURIComponent(run.id)}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText.trim() }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Restore failed.');
      onFlash(
        biText(
          lang,
          `Restored ${data.restored} records. A safety copy of the data before the restore was saved first.`,
          `Đã khôi phục ${data.restored} bản ghi. Một bản sao an toàn của dữ liệu trước khi khôi phục đã được lưu.`
        )
      );
      setRestoreId(null);
      setConfirmText('');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(null);
    }
  };

  const last = runs.find((r) => r.status === 'ok');

  return (
    <PanelCard padding="lg" className="space-y-5" id="backups">
      <SectionHeader
        meta={biText(lang, 'Automatic backups · Super Admin only', 'Sao lưu tự động · Chỉ Super Admin')}
        title={biText(lang, 'Daily database backups', 'Sao lưu cơ sở dữ liệu hằng ngày')}
        subtitle={biText(
          lang,
          'Every night at 2:00 the whole database is copied to private cloud storage. The last 30 days are kept. Only Super Admins can see, download or restore these copies.',
          'Mỗi đêm lúc 2:00, toàn bộ cơ sở dữ liệu được sao chép vào kho lưu trữ đám mây riêng. Giữ lại 30 ngày gần nhất. Chỉ Super Admin được xem, tải về hoặc khôi phục.'
        )}
        action={
          <button
            type="button"
            onClick={() => void runNow()}
            disabled={busy === 'run'}
            className="px-3 py-2 rounded-lg bg-ink text-white text-xs font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {busy === 'run' ? biText(lang, 'Backing up…', 'Đang sao lưu…') : biText(lang, 'Back up now', 'Sao lưu ngay')}
          </button>
        }
      />

      <div className="flex flex-wrap gap-3 text-xs">
        <div className="px-3 py-2 rounded-lg bg-paper border border-ink/8 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-lagoon" />
          {last
            ? biText(lang, `Last good backup: ${new Date(last.startedAt).toLocaleString('vi-VN')}`, `Bản sao lưu gần nhất: ${new Date(last.startedAt).toLocaleString('vi-VN')}`)
            : biText(lang, 'No backup yet. The first one runs tonight, or press “Back up now”.', 'Chưa có bản sao lưu. Bản đầu tiên chạy tối nay, hoặc bấm “Sao lưu ngay”.')}
        </div>
        <div className="px-3 py-2 rounded-lg bg-paper border border-ink/8 flex items-center gap-2">
          <History className="w-4 h-4 text-ink/60" />
          {runs.length} {biText(lang, 'copies kept', 'bản đang lưu')}
        </div>
      </div>

      {runs.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink/60 border-b border-ink/10">
                <th className="py-2 pr-3 font-semibold">{biText(lang, 'When', 'Thời gian')}</th>
                <th className="py-2 pr-3 font-semibold">{biText(lang, 'Type', 'Loại')}</th>
                <th className="py-2 pr-3 font-semibold">{biText(lang, 'Status', 'Trạng thái')}</th>
                <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Records', 'Bản ghi')}</th>
                <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Size', 'Dung lượng')}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <React.Fragment key={r.id}>
                  <tr className="border-b border-ink/6 align-middle">
                    <td className="py-2 pr-3 whitespace-nowrap">{new Date(r.startedAt).toLocaleString('vi-VN')}</td>
                    <td className="py-2 pr-3 text-xs text-ink/70">
                      {r.trigger === 'schedule' ? biText(lang, 'Nightly', 'Tự động') : `${biText(lang, 'Manual', 'Thủ công')}${r.byEmail ? ` · ${r.byEmail}` : ''}`}
                    </td>
                    <td className="py-2 pr-3">
                      <StatusText
                        tone={r.status === 'ok' ? 'success' : r.status === 'failed' ? 'danger' : 'neutral'}
                        label={r.status === 'ok' ? biText(lang, 'Saved', 'Đã lưu') : r.status === 'failed' ? biText(lang, 'Failed', 'Lỗi') : biText(lang, 'Running', 'Đang chạy')}
                      />
                    </td>
                    <td className="py-2 pr-3 text-right font-mono-num">{r.docCount ?? '—'}</td>
                    <td className="py-2 pr-3 text-right font-mono-num">{fmtSize(r.sizeBytes)}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {r.status === 'ok' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void download(r)}
                            disabled={busy === `dl_${r.id}`}
                            className="px-2 py-1 rounded-md text-xs font-semibold text-ink hover:bg-ink/5 cursor-pointer inline-flex items-center gap-1"
                          >
                            <CloudDownload className="w-3.5 h-3.5" />
                            {biText(lang, 'Download', 'Tải về')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRestoreId(restoreId === r.id ? null : r.id);
                              setConfirmText('');
                            }}
                            className="px-2 py-1 rounded-md text-xs font-semibold text-lotus hover:bg-lotus/5 cursor-pointer inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {biText(lang, 'Restore', 'Khôi phục')}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                  {restoreId === r.id && (
                    <tr>
                      <td colSpan={6} className="py-3">
                        <div className="p-3 rounded-lg bg-lotus/5 border border-lotus/25 space-y-2 text-xs">
                          <p className="text-ink/80">
                            {biText(
                              lang,
                              'Restoring puts every record back the way it was in this copy. Records changed since then are overwritten. A safety copy of today’s data is saved first. Type RESTORE to continue.',
                              'Khôi phục sẽ đưa mọi bản ghi về như trong bản sao này. Các thay đổi sau thời điểm đó sẽ bị ghi đè. Hệ thống sẽ lưu một bản sao an toàn của dữ liệu hôm nay trước. Gõ RESTORE để tiếp tục.'
                            )}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <input
                              value={confirmText}
                              onChange={(e) => setConfirmText(e.target.value)}
                              aria-label={biText(lang, 'Type RESTORE to confirm', 'Gõ RESTORE để xác nhận')}
                              className="px-3 py-1.5 rounded-md border border-ink/15 bg-white font-mono-num text-sm"
                              placeholder="RESTORE"
                            />
                            <button
                              type="button"
                              onClick={() => void restore(r)}
                              disabled={confirmText.trim() !== 'RESTORE' || busy === `rs_${r.id}`}
                              className="px-3 py-1.5 rounded-md bg-lotus text-white font-semibold cursor-pointer disabled:opacity-40"
                            >
                              {busy === `rs_${r.id}` ? biText(lang, 'Restoring…', 'Đang khôi phục…') : biText(lang, 'Restore this copy', 'Khôi phục bản này')}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-ink/55 flex items-center gap-1.5">
        <DatabaseBackup className="w-3.5 h-3.5" />
        {biText(
          lang,
          'Backups are stored in the academy’s Google Cloud Storage bucket, never in this browser.',
          'Bản sao lưu được lưu trong kho Google Cloud Storage của học viện, không lưu trên trình duyệt này.'
        )}
      </p>
    </PanelCard>
  );
};
