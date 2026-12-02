export function normalizeXQuoteUrl(value) {
  if (value == null) return null;
  if (typeof value !== 'string' || !/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/[1-9]\d{0,24}$/.test(value)) {
    throw Error('quoteUrl 须为不带参数的 X 帖子链接');
  }
  return value;
}

// Serialized into the owned status tab. Open the menu only for the exact
// requested status and keep any nested quote separate from the source text.
export function openXQuoteMenu(url) {
  if (location.href.toLowerCase() !== url.toLowerCase()) return null;
  const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  const embedded = '[data-testid="quoteTweet"],div[role="link"]';
  const matches = [...document.querySelectorAll('[data-testid="primaryColumn"] article[data-testid="tweet"]')]
    .filter(article => visible(article) && [...article.querySelectorAll('time')].some(time =>
      visible(time) && time.closest('article') === article && !time.closest(embedded) &&
      time.closest('a[href]')?.href.toLowerCase() === url.toLowerCase()));
  if (matches.length !== 1) return null;
  const article = matches[0];
  const owned = el => visible(el) && el.closest('article') === article && !el.closest(embedded);
  const time = [...article.querySelectorAll('time')].find(el => owned(el) &&
    el.closest('a[href]')?.href.toLowerCase() === url.toLowerCase());
  const date = time?.getAttribute('datetime');
  const handle = new URL(url).pathname.split('/')[1].toLowerCase();
  const header = [...article.querySelectorAll('[data-testid="User-Name"]')].find(owned);
  if (!Number.isFinite(Date.parse(date)) || ![...header?.querySelectorAll('a[href]') ?? []].some(a =>
    owned(a) && a.href.toLowerCase() === 'https://x.com/' + handle)) return null;
  const controls = [...article.querySelectorAll('[data-testid="retweet"],[data-testid="unretweet"]')].filter(owned);
  if (controls.length !== 1 || controls[0].disabled || controls[0].getAttribute('aria-disabled') === 'true') return null;
  const text = [...article.querySelectorAll('[data-testid="tweetText"]')].find(owned)?.innerText ?? '';
  const embeddedHeaders = [...article.querySelectorAll('[data-testid="User-Name"]')].filter(header =>
    visible(header) && header.closest('article') === article && header.closest(embedded) &&
    [...header.querySelectorAll('time')].some(t => visible(t) && Number.isFinite(Date.parse(t.getAttribute('datetime')))));
  const handles = embeddedHeaders.length === 1
    ? embeddedHeaders[0].innerText.split(/\s+/).filter(token => /^@[a-z0-9_]{1,15}$/i.test(token))
    : [];
  const nestedHandle = handles.length === 1 ? handles[0].slice(1).toLowerCase() : null;
  controls[0].scrollIntoView({block:'center'});
  controls[0].click();
  return {handle,date,text,nestedHandle};
}

export function chooseXQuote(url) {
  if (location.href.toLowerCase() !== url.toLowerCase()) return false;
  const choices = [...document.querySelectorAll('a[role="menuitem"][href="/compose/post"]')].filter(el =>
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible' &&
    /^(?:Quote|引用|引用贴文|引用貼文|引用帖子|引用转发|引用轉發|引用リポスト)$/i.test(el.innerText.trim()));
  if (choices.length !== 1 || choices[0].getAttribute('aria-disabled') === 'true') return false;
  choices[0].click();
  return true;
}
