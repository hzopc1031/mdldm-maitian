import { setTimeout as wait } from 'node:timers/promises';
import { chromeTargetScope } from './chrome-target-scope.mjs';

export const isReviewRejected = status => ['未通过', '审核未通过', 'review_rejected'].includes(status);

function reviewDialog(action, account, noteId, title) {
  const visible = node => node?.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
  const lines = text => (text ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  const rejected = text => lines(text).some(line => /^(?:审核)?未通过$/.test(line));
  if (location.origin !== 'https://creator.xiaohongshu.com' || location.pathname !== '/new/note-manager' ||
      document.querySelector('.d-topbar-default .user-info .name-box')?.innerText.trim() !== account) return null;
  const dialogs = [...document.querySelectorAll('.audit-modal')].filter(visible);
  if (action === 'open') {
    if (dialogs.length) return false;
    const cards = [...document.querySelectorAll('.note-card')].filter(card => {
      try { return JSON.parse(card.getAttribute('data-impression')).noteTarget.value.noteId === noteId; }
      catch { return false; }
    });
    if (cards.length !== 1 || !rejected(cards[0].innerText) ||
        cards[0].querySelector('.note-card__title')?.textContent.trim() !== title) return false;
    const buttons = [...cards[0].querySelectorAll('.note-card__audit-link, button, [role=button]')]
      .filter(el => visible(el) && /^(查看修改建议|审核详情)$/.test(el.innerText.trim()));
    if (buttons.length !== 1) return false;
    buttons[0].scrollIntoView({ block: 'center', behavior: 'instant' });
    buttons[0].click();
    return true;
  }
  if (action === 'hidden') return dialogs.length === 0;
  if (dialogs.length !== 1) return null;
  const modal = dialogs[0];
  const note = modal.querySelector('.audit-note');
  if (note?.querySelector('.title')?.innerText.trim() !== title || !rejected(note.innerText)) return null;
  if (action === 'close') {
    const close = modal.querySelector('.d-modal-close');
    if (!visible(close)) return false;
    close.click();
    return true;
  }
  const panes = [...modal.querySelectorAll('.evidence-display .tabs .tab-item')].filter(visible);
  const imagePane = panes.find(tab => tab.innerText.trim() === '图片违规');
  if (action === 'images') {
    if (!imagePane) return false;
    imagePane.click();
    return true;
  }
  const section = label => [...modal.querySelectorAll('.audit-content .card-title')].find(el =>
    visible(el) && el.innerText.trim() === label)?.parentElement;
  const texts = (node, selector, limit) => [...node?.querySelectorAll(selector) ?? []].filter(visible)
    .map(el => el.innerText.trim().slice(0, limit)).filter(Boolean);
  const reason = texts(section('存在问题'), '.tag-title', 800).join('\n').slice(0, 1600);
  if (!reason) return null;
  const evidence = section('违规内容');
  const positions = [...evidence?.querySelectorAll('.violation-item.text-item') ?? []].filter(visible).flatMap(item => {
    const excerpt = (item.querySelector('.text')?.innerText ?? item.innerText).trim().slice(0, 650);
    const label = [item.getAttribute('aria-label'), item.getAttribute('title'),
      panes.find(tab => tab.classList.contains('active'))?.innerText.trim()].filter(Boolean).join(' ');
    const type = /标题/.test(label) ? 'title' : /正文/.test(label) ? 'body' : 'text';
    return excerpt ? [{ type, excerpt, source: 'platform' }] : [];
  });
  const images = [...evidence?.querySelectorAll('.image-content .image-item') ?? []].filter(item =>
    visible(item) && visible(item.querySelector('img')));
  for (const item of images) {
    const image = item.querySelector('img');
    const label = [item.innerText, item.getAttribute('aria-label'), item.getAttribute('title'),
      image.getAttribute('alt'), image.getAttribute('title')].filter(Boolean).join(' ').trim();
    const rawIndex = label.match(/第\s*(\d{1,2})\s*张/)?.[1];
    positions.push({ type: 'image', imageIndex: Number(rawIndex) || null, source: 'platform' });
  }
  const suggestion = texts(section('平台建议'), '.card-content-text', 550).join('\n').slice(0, 2200);
  return { reason, suggestion: suggestion || null, locations: positions, imagePane: Boolean(imagePane),
    imagesSelected: imagePane?.classList.contains('active') ?? false };
}

export async function collectModerationDetail(cdp, tab, account, { noteId, title }) {
  if (!/^[a-f0-9]{24}$/i.test(noteId ?? '') || !title) return null;
  return chromeTargetScope.run({ ...chromeTargetScope.getStore(), commandTimeoutMs: 4500 }, async () => {
    const call = action => cdp.evaluate(tab, '(' + reviewDialog.toString() + ')(...' +
      JSON.stringify([action, account, noteId, title]) + ')');
    let opened = false;
    try {
      opened = await call('open');
      if (!opened) return null;
      let first;
      for (let i = 0; i < 15 && !first; i++) {
        first = await call('read');
        if (!first) await wait(170);
      }
      if (!first) return null;
      const { reason, suggestion, locations } = first;
      if (first.imagePane && !first.imagesSelected) {
        try {
          if (await call('images')) {
            for (let i = 0; i < 12; i++) {
              const images = await call('read');
              const items = images?.imagesSelected ? images.locations.filter(item => item.type === 'image') : [];
              if (items.length) { locations.push(...items); break; }
              await wait(150);
            }
          }
        } catch { /* The reason and any text excerpts have already been read. */ }
      }
      return { noteId, source: 'creator-review-dialog', capturedAt: new Date().toISOString(), reason, suggestion, locations };
    } catch {
      return null;
    } finally {
      if (opened && await call('close').catch(() => false)) {
        for (let i = 0; i < 6; i++) {
          if (await call('hidden').catch(() => true)) break;
          await wait(70);
        }
      }
    }
  });
}

export function locateModerationText(detail, draft) {
  if (!detail || !draft) return detail;
  const compact = value => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/gu, '') : '');
  const title = compact(draft.title), body = compact(draft.body);
  return { ...detail, locations: detail.locations.map(item => {
    if (item.type !== 'text') return item;
    const excerpt = compact(item.excerpt);
    if (!excerpt) return item;
    const inTitle = title.includes(excerpt), inBody = body.includes(excerpt);
    if (inTitle === inBody) return item;
    return { ...item, type: inTitle ? 'title' : 'body', source: 'draft_match' };
  }) };
}
