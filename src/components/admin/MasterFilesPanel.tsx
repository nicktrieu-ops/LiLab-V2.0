import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { CloudDownload, FileText, FolderOpen, Search, Trash2, Upload } from 'lucide-react';
import { db } from '../../firebase';
import { biText } from '../../i18n';
import { authedFetch, postJson } from '../../services/apiFetch';
import { PanelCard, SectionHeader } from '../ui/Primitives';
import type { Branch, LangCode, MasterFile, MasterFileFolder } from '../../types';

export const FILE_FOLDERS: Array<{ id: MasterFileFolder; en: string; vi: string; emoji: string }> = [
  { id: 'curriculum', en: 'Curriculum', vi: 'Giáo trình', emoji: '📚' },
  { id: 'policies', en: 'Policies', vi: 'Quy định', emoji: '📜' },
  { id: 'forms', en: 'Forms', vi: 'Biểu mẫu', emoji: '📝' },
  { id: 'contracts', en: 'Contracts', vi: 'Hợp đồng', emoji: '🤝' },
  { id: 'hr', en: 'Staff & HR', vi: 'Nhân sự', emoji: '👥' },
  { id: 'finance', en: 'Finance', vi: 'Tài chính', emoji: '💰' },
  { id: 'marketing', en: 'Marketing', vi: 'Marketing', emoji: '📣' },
  { id: 'other', en: 'Other', vi: 'Khác', emoji: '📁' },
];

/** Vercel accepts request bodies up to 4.5 MB; base64 adds a third, so files stay under 3 MB. */
const MAX_BYTES = 3 * 1024 * 1024;

const fmtSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
    r.onerror = () => reject(new Error('read failed'));
    r.readAsDataURL(file);
  });
}

interface MasterFilesPanelProps {
  lang: LangCode;
  /** 'teacher' shows only files shared with teachers, read-only. */
  mode: 'admin' | 'teacher';
  scopedBranch?: string | null;
  branchFilter?: string;
  branches?: Branch[];
  onFlash: (msg: string) => void;
}

/** Master Files: the academy's shared documents (contracts, curriculum, policies, forms…). */
export const MasterFilesPanel: React.FC<MasterFilesPanelProps> = ({ lang, mode, scopedBranch = null, branchFilter = 'all', branches = [], onFlash }) => {
  const [files, setFiles] = useState<MasterFile[]>([]);
  const [folder, setFolder] = useState<'all' | MasterFileFolder>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ title: '', folder: 'curriculum' as MasterFileFolder, description: '', branchId: 'all', visibleToTeachers: false });
  const [picked, setPicked] = useState<File | null>(null);

  useEffect(() => {
    const ref =
      mode === 'teacher'
        ? query(collection(db, 'master_files'), where('visibleToTeachers', '==', true))
        : scopedBranch
          ? query(collection(db, 'master_files'), where('branchId', 'in', [scopedBranch, 'all']))
          : collection(db, 'master_files');
    return onSnapshot(
      ref,
      (snap) => setFiles(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as MasterFile)),
      () => setFiles([])
    );
  }, [mode, scopedBranch]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((f) => folder === 'all' || f.folder === folder)
      .filter((f) => mode === 'teacher' || branchFilter === 'all' || f.branchId === 'all' || f.branchId === branchFilter)
      .filter((f) => !q || f.title.toLowerCase().includes(q) || f.fileName.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [files, folder, search, branchFilter, mode]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: files.length };
    files.forEach((f) => (c[f.folder] = (c[f.folder] || 0) + 1));
    return c;
  }, [files]);

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked) return;
    if (picked.size > MAX_BYTES) {
      onFlash(biText(lang, 'Files up to 3 MB. For bigger files, share a Google Drive link in the description.', 'Tệp tối đa 3 MB. Tệp lớn hơn, vui lòng dán link Google Drive vào mô tả.'));
      return;
    }
    setBusy('upload');
    try {
      const contentBase64 = await readBase64(picked);
      await postJson('/api/files/upload', {
        title: form.title.trim() || picked.name,
        folder: form.folder,
        description: form.description.trim(),
        branchId: scopedBranch || form.branchId,
        visibleToTeachers: form.visibleToTeachers,
        fileName: picked.name,
        mimeType: picked.type || 'application/octet-stream',
        contentBase64,
      });
      onFlash(biText(lang, `“${form.title || picked.name}” uploaded.`, `Đã tải lên “${form.title || picked.name}”.`));
      setForm((f) => ({ ...f, title: '', description: '' }));
      setPicked(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(null);
    }
  };

  const download = async (f: MasterFile) => {
    setBusy(`dl_${f.id}`);
    try {
      const r = await authedFetch(`/api/files/${encodeURIComponent(f.id)}/download`);
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data.error || 'Download failed.');
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = f.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (f: MasterFile) => {
    if (confirmId !== f.id) {
      setConfirmId(f.id);
      return;
    }
    setConfirmId(null);
    setBusy(`rm_${f.id}`);
    try {
      const r = await authedFetch(`/api/files/${encodeURIComponent(f.id)}`, { method: 'DELETE' });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Delete failed.');
      onFlash(biText(lang, `Deleted “${f.title}”.`, `Đã xoá “${f.title}”.`));
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(null);
    }
  };

  const branchName = (id: string) => (id === 'all' ? biText(lang, 'All branches', 'Mọi chi nhánh') : branches.find((b) => b.id === id)?.name || id);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {mode === 'admin' && (
        <PanelCard padding="lg" className="xl:col-span-4 space-y-3 self-start">
          <SectionHeader
            meta={biText(lang, 'Master Files', 'Kho tài liệu')}
            title={biText(lang, 'Upload a document', 'Tải tài liệu lên')}
            subtitle={biText(lang, 'Stored privately in the academy’s cloud storage. Up to 3 MB per file.', 'Lưu riêng tư trên kho đám mây của học viện. Tối đa 3 MB mỗi tệp.')}
          />
          <form onSubmit={upload} className="space-y-2.5">
            <input
              ref={fileRef}
              type="file"
              required
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setPicked(f);
                if (f && !form.title) setForm((p) => ({ ...p, title: f.name.replace(/\.[^.]+$/, '') }));
              }}
              className="block w-full text-sm file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-ink file:text-white file:font-semibold file:cursor-pointer"
            />
            {picked && picked.size > MAX_BYTES && <p className="text-xs text-[#BE123C]">{biText(lang, `This file is ${fmtSize(picked.size)}. The limit is 3 MB.`, `Tệp này ${fmtSize(picked.size)}. Giới hạn 3 MB.`)}</p>}
            <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={200} placeholder={biText(lang, 'Title', 'Tiêu đề')} className="w-full px-3 py-2 rounded-lg border border-ink/15 text-sm" />
            <select value={form.folder} onChange={(e) => setForm((f) => ({ ...f, folder: e.target.value as MasterFileFolder }))} className="w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm" aria-label={biText(lang, 'Folder', 'Thư mục')}>
              {FILE_FOLDERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.emoji} {biText(lang, f.en, f.vi)}
                </option>
              ))}
            </select>
            <textarea rows={2} maxLength={1000} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder={biText(lang, 'Description (optional)', 'Mô tả (không bắt buộc)')} className="w-full p-3 rounded-lg border border-ink/15 text-sm" />
            {!scopedBranch && (
              <select value={form.branchId} onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm" aria-label={biText(lang, 'Branch', 'Chi nhánh')}>
                <option value="all">{biText(lang, 'All branches', 'Mọi chi nhánh')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold text-ink/75">
              <input type="checkbox" checked={form.visibleToTeachers} onChange={(e) => setForm((f) => ({ ...f, visibleToTeachers: e.target.checked }))} />
              {biText(lang, 'Teachers can see and download it', 'Giáo viên được xem và tải về')}
            </label>
            <button type="submit" disabled={busy === 'upload' || !picked || picked.size > MAX_BYTES} className="w-full py-2.5 rounded-lg bg-ink text-white text-sm font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
              <Upload className="w-4 h-4" />
              {busy === 'upload' ? biText(lang, 'Uploading…', 'Đang tải lên…') : biText(lang, 'Upload', 'Tải lên')}
            </button>
          </form>
        </PanelCard>
      )}

      <PanelCard padding="lg" className={`${mode === 'admin' ? 'xl:col-span-8' : 'xl:col-span-12'} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-ink flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-lantern" /> {mode === 'admin' ? biText(lang, 'All documents', 'Tất cả tài liệu') : biText(lang, 'Academy documents for teachers', 'Tài liệu học viện cho giáo viên')}
          </h3>
          <label className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink/40" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={biText(lang, 'Search files', 'Tìm tài liệu')} aria-label={biText(lang, 'Search files', 'Tìm tài liệu')} className="pl-8 pr-3 py-1.5 rounded-lg border border-ink/15 text-sm w-56" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[{ id: 'all' as const, en: 'All', vi: 'Tất cả', emoji: '🗂️' }, ...FILE_FOLDERS].map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={folder === f.id}
              onClick={() => setFolder(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${folder === f.id ? 'bg-ink text-white border-ink' : 'bg-white border-ink/12 text-ink/75 hover:bg-paper'}`}
            >
              {f.emoji} {biText(lang, f.en, f.vi)} <span className="opacity-60 font-mono-num">{counts[f.id] || 0}</span>
            </button>
          ))}
        </div>
        {visible.length === 0 ? (
          <div className="py-10 text-center text-sm text-ink/55">
            <FileText className="w-8 h-8 mx-auto mb-2 text-ink/25" />
            {files.length === 0
              ? mode === 'admin'
                ? biText(lang, 'No documents yet. Upload contracts, curriculum, policies and forms on the left.', 'Chưa có tài liệu. Tải hợp đồng, giáo trình, quy định và biểu mẫu ở bên trái.')
                : biText(lang, 'No documents shared with teachers yet.', 'Chưa có tài liệu chia sẻ cho giáo viên.')
              : biText(lang, 'No documents match.', 'Không có tài liệu phù hợp.')}
          </div>
        ) : (
          <ul className="divide-y divide-ink/8">
            {visible.map((f) => {
              const fol = FILE_FOLDERS.find((x) => x.id === f.folder);
              return (
                <li key={f.id} className="py-3 flex items-center gap-3">
                  <span className="text-2xl" aria-hidden="true">{fol?.emoji || '📄'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-ink truncate">{f.title}</div>
                    <div className="text-[11px] text-ink/55 truncate">
                      {f.fileName} · {fmtSize(f.sizeBytes)}
                      {mode === 'admin' && ` · ${branchName(f.branchId)}`}
                      {mode === 'admin' && f.visibleToTeachers && ` · ${biText(lang, 'teachers can see', 'giáo viên xem được')}`}
                    </div>
                    {f.description && <div className="text-xs text-ink/70 truncate">{f.description}</div>}
                  </div>
                  <button type="button" onClick={() => void download(f)} disabled={busy === `dl_${f.id}`} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-ink/5 cursor-pointer inline-flex items-center gap-1 disabled:opacity-50">
                    <CloudDownload className="w-4 h-4" /> {biText(lang, 'Download', 'Tải về')}
                  </button>
                  {mode === 'admin' && (!scopedBranch || f.branchId === scopedBranch) && (
                    <button type="button" onClick={() => void remove(f)} disabled={busy === `rm_${f.id}`} aria-label={biText(lang, `Delete ${f.title}`, `Xoá ${f.title}`)} className="p-1.5 rounded-lg text-lotus hover:bg-lotus/10 cursor-pointer text-xs font-semibold inline-flex items-center gap-1">
                      <Trash2 className="w-4 h-4" />
                      {confirmId === f.id && biText(lang, 'Tap again', 'Bấm lần nữa')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>
    </div>
  );
};
