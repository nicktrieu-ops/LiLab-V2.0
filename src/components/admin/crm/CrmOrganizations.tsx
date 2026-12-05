import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Globe, Mail, Phone, Plus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../../firebase';
import { biText } from '../../../i18n';
import type { CrmActivity, CrmContact, CrmDeal, CrmOrgStatus, CrmOrgType, CrmOrganization } from '../../../types';
import {
  DEAL_STAGES,
  DeleteConfirm,
  Drawer,
  Empty,
  Field,
  ORG_STATUSES,
  ORG_TYPES,
  PageHeader,
  SearchBox,
  btnPrimary,
  formatDate,
  formatVnd,
  formatVndShort,
  inputCls,
  selectInline,
  label,
  newId,
  softDelete,
  tdCls,
  thCls,
  writeAudit,
  type CrmShared,
} from './crmShared';

/* Schools & partners: KTDC's Companies page for an academy. B2B work with schools,
 * kindergartens, companies and residences, with every contact and deal tied to them. */

type Draft = Omit<CrmOrganization, 'id' | 'createdByEmail' | 'createdAt' | 'updatedAt'>;

const blank = (me: string): Draft => ({
  name: '',
  orgType: 'school',
  status: 'prospect',
  district: '',
  city: 'TP.HCM',
  website: '',
  phone: '',
  email: '',
  size: '',
  fitScore: undefined,
  whyFit: '',
  ownerEmail: me,
  tags: [],
  notes: '',
});

const statusTone: Record<CrmOrgStatus, string> = {
  prospect: 'bg-chalk text-ink',
  contacted: 'bg-mist text-ink-soft',
  meeting: 'bg-[#FFF3C4] text-ink',
  proposal: 'bg-[#FFE6D3] text-lantern-deep',
  partner: 'bg-[#E6F6F4] text-lagoon',
  paused: 'bg-chalk text-muted',
};

export const OrganizationsView: React.FC<
  CrmShared & {
    organizations: CrmOrganization[];
    contacts: CrmContact[];
    deals: CrmDeal[];
    activities: CrmActivity[];
    onOpenContact: (id: string) => void;
  }
> = ({ lang, me, owners, ownerName, onFlash, organizations, contacts, deals, activities, onOpenContact }) => {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const stats = useMemo(() => {
    const m = new Map<string, { contacts: number; openValue: number; won: number }>();
    organizations.forEach((o) => m.set(o.id, { contacts: 0, openValue: 0, won: 0 }));
    contacts.forEach((c) => {
      if (c.organizationId && m.has(c.organizationId)) m.get(c.organizationId)!.contacts++;
    });
    deals.forEach((d) => {
      const orgId = d.organizationId || contacts.find((c) => c.id === d.contactId)?.organizationId;
      if (!orgId || !m.has(orgId)) return;
      if (d.stage === 'won') m.get(orgId)!.won += d.amountVnd || 0;
      else if (d.stage !== 'lost') m.get(orgId)!.openValue += d.amountVnd || 0;
    });
    return m;
  }, [organizations, contacts, deals]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return organizations
      .filter((o) => (type === 'all' || o.orgType === type) && (status === 'all' || o.status === status))
      .filter((o) => !term || [o.name, o.district, o.city, o.email, o.phone, ...(o.tags || [])].join(' ').toLowerCase().includes(term))
      .sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0) || a.name.localeCompare(b.name));
  }, [organizations, q, type, status]);

  const withContact = organizations.filter((o) => (stats.get(o.id)?.contacts || 0) > 0).length;
  const partners = organizations.filter((o) => o.status === 'partner').length;

  const save = async (id: string | null, d: Draft) => {
    const docId = id || newId('org');
    try {
      await setDoc(
        doc(db, 'crm_organizations', docId),
        {
          ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)),
          name: d.name.trim(),
          tags: d.tags || [],
          ...(id ? {} : { createdByEmail: me, createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      void writeAudit(me, { action: id ? 'update' : 'create', collection: 'crm_organizations', docId, label: d.name });
      onFlash(biText(lang, `Saved ${d.name}.`, `Đã lưu ${d.name}.`));
      return docId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `crm_organizations/${docId}`);
      return null;
    }
  };

  const open = organizations.find((o) => o.id === openId) || null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Schools & partners', 'Trường học & đối tác')}
        lead={biText(
          lang,
          `${organizations.length} organisations · ${partners} partners · ${withContact} with a named contact`,
          `${organizations.length} tổ chức · ${partners} đối tác · ${withContact} đã có người liên hệ`
        )}
        actions={
          <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
            <Plus className="w-3.5 h-3.5" />
            {biText(lang, 'New organisation', 'Thêm tổ chức')}
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder={biText(lang, 'Search name, district, tag', 'Tìm tên, quận, nhãn')} />
        <select className={selectInline} value={type} onChange={(e) => setType(e.target.value)} aria-label={biText(lang, 'Type', 'Loại')}>
          <option value="all">{biText(lang, 'All types', 'Tất cả loại')}</option>
          {ORG_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {biText(lang, t.en, t.vi)}
            </option>
          ))}
        </select>
        <select className={selectInline} value={status} onChange={(e) => setStatus(e.target.value)} aria-label={biText(lang, 'Status', 'Trạng thái')}>
          <option value="all">{biText(lang, 'All statuses', 'Tất cả trạng thái')}</option>
          {ORG_STATUSES.map((t) => (
            <option key={t.id} value={t.id}>
              {biText(lang, t.en, t.vi)}
            </option>
          ))}
        </select>
      </div>

      {organizations.length === 0 ? (
        <Empty
          action={
            <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
              <Plus className="w-3.5 h-3.5" />
              {biText(lang, 'Add the first school', 'Thêm trường đầu tiên')}
            </button>
          }
        >
          {biText(
            lang,
            'Track the schools, kindergartens, companies and residences you run programmes with or want to. You can also import a list from the Data page.',
            'Theo dõi các trường, trường mầm non, doanh nghiệp và chung cư bạn đang hoặc muốn hợp tác. Bạn cũng có thể nhập danh sách ở trang Dữ liệu.'
          )}
        </Empty>
      ) : (
        <div className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-ink/10 bg-paper">
              <tr>
                <th className={thCls}>{biText(lang, 'Name', 'Tên')}</th>
                <th className={thCls}>{biText(lang, 'Type', 'Loại')}</th>
                <th className={thCls}>{biText(lang, 'District', 'Quận')}</th>
                <th className={thCls}>{biText(lang, 'Status', 'Trạng thái')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Fit', 'Phù hợp')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Contacts', 'Liên hệ')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Open deals', 'Đang mở')}</th>
                <th className={thCls}>{biText(lang, 'Owner', 'Phụ trách')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/6">
              {rows.map((o) => {
                const st = stats.get(o.id);
                return (
                  <tr key={o.id} className="hover:bg-paper">
                    <td className={tdCls}>
                      <button type="button" onClick={() => setOpenId(o.id)} className="font-bold text-ink hover:underline underline-offset-2 text-left cursor-pointer">
                        {o.name}
                      </button>
                    </td>
                    <td className={`${tdCls} text-muted`}>{label(ORG_TYPES, o.orgType, lang)}</td>
                    <td className={`${tdCls} text-muted`}>{o.district || '—'}</td>
                    <td className={tdCls}>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${statusTone[o.status]}`}>{label(ORG_STATUSES, o.status, lang)}</span>
                    </td>
                    <td className={`${tdCls} text-right tabular-nums`}>{typeof o.fitScore === 'number' ? `${o.fitScore}/10` : '—'}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{st?.contacts || 0}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{st?.openValue ? formatVndShort(st.openValue, lang) : '—'}</td>
                    <td className={`${tdCls} text-muted`}>{ownerName(o.ownerEmail)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="text-sm text-muted px-4 py-6 text-center">{biText(lang, 'No organisation matches these filters.', 'Không có tổ chức phù hợp bộ lọc.')}</p>}
        </div>
      )}

      {(creating || open) && (
        <OrgDrawer
          lang={lang}
          me={me}
          owners={owners}
          ownerName={ownerName}
          org={open}
          contacts={open ? contacts.filter((c) => c.organizationId === open.id) : []}
          deals={open ? deals.filter((d) => d.organizationId === open.id || contacts.some((c) => c.id === d.contactId && c.organizationId === open.id)) : []}
          activities={open ? activities.filter((a) => contacts.some((c) => c.id === a.contactId && c.organizationId === open.id)) : []}
          onClose={() => {
            setCreating(false);
            setOpenId(null);
          }}
          onSave={async (d) => {
            const id = await save(open?.id || null, d);
            if (id && creating) {
              setCreating(false);
              setOpenId(id);
            }
          }}
          onDelete={async () => {
            if (!open) return;
            try {
              await softDelete(me, 'crm_organizations', open.id, open.name, open as unknown as Record<string, unknown>);
              setOpenId(null);
              onFlash(biText(lang, `${open.name} is in the recycle bin.`, `${open.name} đã vào thùng rác.`));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, `crm_organizations/${open.id}`);
            }
          }}
          onOpenContact={onOpenContact}
        />
      )}
    </div>
  );
};

const OrgDrawer: React.FC<{
  lang: CrmShared['lang'];
  me: string;
  owners: CrmShared['owners'];
  ownerName: CrmShared['ownerName'];
  org: CrmOrganization | null;
  contacts: CrmContact[];
  deals: CrmDeal[];
  activities: CrmActivity[];
  onClose: () => void;
  onSave: (d: Draft) => Promise<void>;
  onDelete: () => void;
  onOpenContact: (id: string) => void;
}> = ({ lang, me, owners, ownerName, org, contacts, deals, activities, onClose, onSave, onDelete, onOpenContact }) => {
  const [d, setD] = useState<Draft>(() => (org ? { ...blank(me), ...org } : blank(me)));
  const [tagText, setTagText] = useState((org?.tags || []).join(', '));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const won = deals.filter((x) => x.stage === 'won').reduce((a, x) => a + (x.amountVnd || 0), 0);

  return (
    <Drawer
      title={org ? org.name : biText(lang, 'New organisation', 'Tổ chức mới')}
      subtitle={
        org ? (
          <>
            {label(ORG_TYPES, org.orgType, lang)} · {label(ORG_STATUSES, org.status, lang)} · {biText(lang, 'Owner', 'Phụ trách')}: {ownerName(org.ownerEmail)}
            {won > 0 && ` · ${biText(lang, 'Enrolled', 'Đã ghi danh')} ${formatVnd(won)}`}
          </>
        ) : undefined
      }
      closeLabel={biText(lang, 'Close', 'Đóng')}
      onClose={onClose}
    >
      {org && (org.phone || org.email || org.website) && (
        <div className="flex flex-wrap gap-2">
          {org.phone && (
            <a className="px-3 py-2 rounded-lg border border-ink/15 bg-white text-xs font-semibold text-ink inline-flex items-center gap-1.5" href={`tel:${org.phone}`}>
              <Phone className="w-3.5 h-3.5" />
              {org.phone}
            </a>
          )}
          {org.email && (
            <a className="px-3 py-2 rounded-lg border border-ink/15 bg-white text-xs font-semibold text-ink inline-flex items-center gap-1.5" href={`mailto:${org.email}`}>
              <Mail className="w-3.5 h-3.5" />
              {org.email}
            </a>
          )}
          {/^https?:\/\//.test(org.website || '') && (
            <a className="px-3 py-2 rounded-lg border border-ink/15 bg-white text-xs font-semibold text-ink inline-flex items-center gap-1.5" href={org.website} target="_blank" rel="noopener noreferrer">
              <Globe className="w-3.5 h-3.5" />
              {biText(lang, 'Website', 'Website')}
            </a>
          )}
        </div>
      )}

      {org && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">{biText(lang, `People (${contacts.length})`, `Người liên hệ (${contacts.length})`)}</h3>
          {contacts.length === 0 ? (
            <p className="text-sm text-muted">
              {biText(lang, 'No one linked yet. Open a contact and choose this organisation under Details.', 'Chưa có ai. Mở một liên hệ và chọn tổ chức này ở phần Thông tin.')}
            </p>
          ) : (
            <ul className="bg-white rounded-xl border border-ink/10 divide-y divide-ink/6">
              {contacts.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => onOpenContact(c.id)} className="w-full text-left px-3.5 py-2.5 hover:bg-paper cursor-pointer">
                    <span className="block text-sm font-bold text-ink">{c.fullName}</span>
                    <span className="block text-xs text-muted">{[c.email, c.phone].filter(Boolean).join(' · ') || '—'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {org && deals.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">{biText(lang, 'Deals', 'Cơ hội')}</h3>
          <ul className="bg-white rounded-xl border border-ink/10 divide-y divide-ink/6">
            {deals.map((x) => (
              <li key={x.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-bold text-ink truncate">{x.title}</span>
                  <span className="block text-xs text-muted">{label(DEAL_STAGES, x.stage, lang)}</span>
                </span>
                <span className="tabular-nums text-xs text-ink">{formatVnd(x.amountVnd)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {org && activities.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">{biText(lang, 'Latest activity', 'Hoạt động gần đây')}</h3>
          <ol className="space-y-2">
            {activities.slice(0, 6).map((a) => (
              <li key={a.id} className="bg-white rounded-xl border border-ink/10 px-3.5 py-2.5">
                <p className="text-xs text-muted">
                  {formatDate(a.occurredAt, lang)} · {a.authorEmail}
                </p>
                <p className="text-sm text-ink mt-0.5 line-clamp-3">{a.body}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <form
        className="bg-white border border-ink/10 rounded-2xl p-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!d.name.trim()) return;
          void onSave({
            ...d,
            tags: tagText
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 20),
          });
        }}
      >
        <h3 className="text-sm font-bold text-ink">{biText(lang, 'Details', 'Thông tin')}</h3>
        <Field label={biText(lang, 'Name', 'Tên')}>
          <input required className={inputCls} value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="Trường Tiểu học Bình Trưng Đông" />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={biText(lang, 'Type', 'Loại')}>
            <select className={inputCls} value={d.orgType} onChange={(e) => set('orgType', e.target.value as CrmOrgType)}>
              {ORG_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {biText(lang, t.en, t.vi)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'Status', 'Trạng thái')}>
            <select className={inputCls} value={d.status} onChange={(e) => set('status', e.target.value as CrmOrgStatus)}>
              {ORG_STATUSES.map((t) => (
                <option key={t.id} value={t.id}>
                  {biText(lang, t.en, t.vi)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'District', 'Quận / huyện')}>
            <input className={inputCls} value={d.district || ''} onChange={(e) => set('district', e.target.value)} />
          </Field>
          <Field label={biText(lang, 'City', 'Thành phố')}>
            <input className={inputCls} value={d.city || ''} onChange={(e) => set('city', e.target.value)} />
          </Field>
          <Field label={biText(lang, 'Phone', 'Điện thoại')}>
            <input className={inputCls} value={d.phone || ''} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="Email">
            <input type="email" className={inputCls} value={d.email || ''} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Website">
            <input type="url" className={inputCls} value={d.website || ''} onChange={(e) => set('website', e.target.value)} placeholder="https://" />
          </Field>
          <Field label={biText(lang, 'Size (children or staff)', 'Quy mô (học sinh / nhân sự)')}>
            <input className={inputCls} value={d.size || ''} onChange={(e) => set('size', e.target.value)} placeholder="≈ 800" />
          </Field>
          <Field label={biText(lang, 'Fit score (1 to 10)', 'Mức phù hợp (1 đến 10)')}>
            <input
              type="number"
              min={1}
              max={10}
              className={`${inputCls} tabular-nums`}
              value={d.fitScore ?? ''}
              onChange={(e) => set('fitScore', e.target.value === '' ? undefined : Math.min(10, Math.max(1, Number(e.target.value))))}
            />
          </Field>
          <Field label={biText(lang, 'Owner', 'Phụ trách')}>
            <select className={inputCls} value={d.ownerEmail || ''} onChange={(e) => set('ownerEmail', e.target.value)}>
              <option value="">{biText(lang, 'Unassigned', 'Chưa giao')}</option>
              {owners.map((o) => (
                <option key={o.email} value={o.email}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={biText(lang, 'Why LiLab fits them', 'Vì sao LiLab phù hợp')}>
          <textarea className={`${inputCls} min-h-[64px]`} value={d.whyFit || ''} onChange={(e) => set('whyFit', e.target.value)} />
        </Field>
        <Field label={biText(lang, 'Tags (comma-separated)', 'Nhãn (cách nhau bởi dấu phẩy)')}>
          <input className={inputCls} value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder={biText(lang, 'after-school, bilingual', 'ngoại khoá, song ngữ')} />
        </Field>
        <Field label={biText(lang, 'Notes', 'Ghi chú')}>
          <textarea className={`${inputCls} min-h-[72px]`} value={d.notes || ''} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {org ? <DeleteConfirm lang={lang} what={biText(lang, 'organisation', 'tổ chức')} onDelete={onDelete} /> : <span />}
          <button type="submit" className={btnPrimary} disabled={!d.name.trim()}>
            {org ? biText(lang, 'Save details', 'Lưu thông tin') : biText(lang, 'Create organisation', 'Tạo tổ chức')}
          </button>
        </div>
      </form>
    </Drawer>
  );
};
