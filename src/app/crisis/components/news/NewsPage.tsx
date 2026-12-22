'use client';
// Gavelling Crisis: the news page (/news, and the press home).
// Staff write news, save drafts and publish. Everyone reads the published history (RLS decides what they see).

import { useMemo, useState } from 'react';
import { FileText, Newspaper, Pencil, Radio, Send, X } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { UserFacingError } from '@/lib/friendlyError';
import { crisisError, publishNews, rejectPressRelease, saveNews } from '@/lib/crisis/api';
import type { News } from '@/lib/crisis/types';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { Btn, Card, CardTitle, CK } from '../../crisisKit';
import NewsComposer from './NewsComposer';
import PressRedirect from './PressRedirect';
import PressReleasesCard from './PressReleasesCard';
import { audienceLabel, newsTime, newsTimeTitle, NewsHistory } from './NewsList';
import { useCrisisNews } from './useCrisisNews';
import { ALL_ROOMS, useNewsDraft } from './useNewsDraft';
import { ZoomableImage } from './ImageLightbox';
import AttachmentView from './AttachmentView';
import { HoverHint } from '@/components/HoverHint';

function roomsText(rooms: number): string {
  if (rooms <= 0) return 'Published. No committee room was open to show it in.';
  return `Published to ${rooms} committee ${rooms === 1 ? 'room' : 'rooms'}`;
}

/** The crisis has no press desk of its own: a press member uses the conference Press Desk. */
export default function NewsPage() {
  const { role } = useCrisis();
  return role === 'press' ? <PressRedirect /> : <NewsPageBody />;
}

function NewsPageBody() {
  const v = useCrisis();
  const { items: allItems, error, reload } = useCrisisNews(v.ref);
  const cabinets = v.core.cabinets;
  // Staff see every room's news. A chair or the press sees what went to every room and to their own cabinet, never another cabinet's.
  const items = useMemo(
    () => (allItems && !v.staff ? allItems.filter((n) => !n.audience_cabinet_id || n.audience_cabinet_id === v.cabinetId) : allItems),
    [allItems, v.staff, v.cabinetId],
  );
  const canPublish = v.director || (!v.settings.newsNeedsApproval && v.settings.backroomPowers.news);
  const draft = useNewsDraft(v.ref.id);
  const { form } = draft;
  const [busy, setBusy] = useState<null | 'save' | 'publish'>(null);

  const drafts = (items ?? []).filter((n) => n.status === 'draft');
  const pressIds = useMemo(() => new Set(v.core.members.filter((m) => m.role === 'press').map((m) => m.id)), [v.core.members]);

  const edit = async (n: News) => {
    // Something else is being written: it is saved as a draft first, never replaced.
    if (draft.hasContent && form.editingId !== n.id) {
      try { await save(); await reload(); }
      catch (e) { notifyErr(crisisError(e, 'Save or discard what you are writing first.')); return; }
    }
    draft.replace({
      editingId: n.id, title: n.title, body: n.body, source: n.source_label ?? '', audience: n.audience_cabinet_id ?? ALL_ROOMS,
      bannerUrl: n.banner_url, fileUrl: n.attachment_url, fileName: n.attachment_name,
    });
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (): Promise<string> => {
    const id = await saveNews(v.ref, form.editingId, {
      title: form.title.trim(), body: form.body.trim(), source_label: form.source.trim() || null,
      audience_cabinet_id: form.audience === ALL_ROOMS ? null : form.audience,
      banner_url: form.bannerUrl, attachment_url: form.fileUrl, attachment_name: form.fileUrl ? form.fileName : null,
    });
    if (!id) {
      draft.setForm({ editingId: null });
      throw new UserFacingError('That draft was already published or removed. Press again to keep your text as a new one.');
    }
    draft.setForm({ editingId: id });
    return id;
  };

  const onSave = async () => {
    if (busy) return;
    setBusy('save');
    try {
      await save();
      notifyOk('Draft saved');
      draft.discard(); // it now lives in Drafts below; the working copy is no longer needed
      await reload();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save the draft. Your text is kept.'));
    } finally {
      setBusy(null);
    }
  };

  const onPublish = async () => {
    if (busy) return;
    setBusy('publish');
    try {
      const id = await save();
      const r = await publishNews(v.ref, id);
      notifyOk(roomsText(r.rooms));
      draft.discard();
      await reload();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not publish. Your text is kept.'));
      await reload();
    } finally {
      setBusy(null);
    }
  };

  const publishDraft = async (n: News) => {
    if (busy) return;
    setBusy('publish');
    try {
      const r = await publishNews(v.ref, n.id);
      notifyOk(roomsText(r.rooms));
      if (form.editingId === n.id) draft.discard();
      await reload();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not publish.'));
    } finally {
      setBusy(null);
    }
  };

  const rejectDraft = async (n: News) => {
    if (busy) return;
    setBusy('publish');
    try {
      await rejectPressRelease(v.ref, n.id);
      notifyOk('Rejected. The press member is told.');
      await reload();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not reject that.'));
    } finally {
      setBusy(null);
    }
  };

  const composer = (
    <NewsComposer
      form={form}
      setForm={draft.setForm}
      discard={draft.discard}
      savedAt={draft.savedAt}
      hasContent={draft.hasContent}
      canPublish={canPublish}
      busy={busy}
      onSave={() => { void onSave(); }}
      onPublish={() => { void onPublish(); }}
    />
  );

  const draftList = drafts.length > 0 && (
    <Card>
      <CardTitle icon={<FileText size={17} strokeWidth={1.5} />} sub="Not published yet. Only staff see these.">Drafts</CardTitle>
      <div className="grid gap-2">
        {drafts.map((n) => (
          <div key={n.id} style={{ background: CK.well, borderRadius: 14, padding: '10px 12px' }}>
            {n.banner_url && (
              <ZoomableImage src={n.banner_url} alt="Newsflash picture" style={{ width: '100%', maxWidth: 260, aspectRatio: '16 / 6', borderRadius: 10, marginBottom: 8 }} />
            )}
            <b style={{ display: 'block', fontSize: 14, color: CK.ink, overflowWrap: 'anywhere' }}>{n.author_member_id && pressIds.has(n.author_member_id) ? 'Press release: ' : ''}{n.title}</b>
            <span style={{ fontSize: 12, color: CK.muted }}>
              {n.source_label ? `${n.source_label} · ` : ''}{audienceLabel(n, cabinets)} · <HoverHint text={newsTimeTitle(n.created_at) ?? ''}><span>{newsTime(n.created_at)}</span></HoverHint>
            </span>
            <p style={{ margin: '4px 0 8px', fontSize: 13, color: CK.inkSoft, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 180, overflowY: 'auto' }}>{n.body}</p>
            {n.attachment_url && <div style={{ margin: '0 0 8px' }}><AttachmentView url={n.attachment_url} name={n.attachment_name} /></div>}
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" tone="ghost" icon={<Pencil size={13} strokeWidth={1.5} />} onClick={() => { void edit(n); }}>Edit</Btn>
              {canPublish && <Btn size="sm" tone="green" icon={<Send size={13} strokeWidth={1.5} />} disabled={!!busy} onClick={() => publishDraft(n)}>{n.author_member_id && pressIds.has(n.author_member_id) ? 'Approve and send' : 'Publish'}</Btn>}
              {v.director && n.author_member_id && pressIds.has(n.author_member_id) && <Btn size="sm" tone="danger" icon={<X size={13} strokeWidth={1.5} />} disabled={!!busy} onClick={() => rejectDraft(n)}>Reject</Btn>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );

  const history = (
    <section aria-label="Published news">
      <h2 className="flex items-center gap-2" style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800, color: CK.ink }}><Radio size={17} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />Published News</h2>
      {error && items === null
        ? <Card><p style={{ margin: 0, fontSize: 14, color: CK.danger }}>{error}</p></Card>
        : <NewsHistory items={items} cabinets={cabinets} columns={!v.staff} />}
    </section>
  );

  return (
    <div style={{ paddingTop: 8 }}>
      <h1 className="flex items-center gap-2" style={{ margin: '0 0 12px', fontSize: 24, fontWeight: 800, color: CK.ink }}><Newspaper size={24} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />News</h1>
      {v.staff ? (
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          <div className="grid gap-4"><PressReleasesCard />{composer}{draftList}</div>
          {history}
        </div>
      ) : (
        <div className="grid gap-4">
          {history}
        </div>
      )}
    </div>
  );
}
