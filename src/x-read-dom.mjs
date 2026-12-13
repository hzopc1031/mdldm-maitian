// Serialized into an owned X tab. All content comes from rendered elements.
export function xReadView(account, homeTab, topicCards = false) {
  const visible = e => !!e && e.getClientRects().length > 0 &&
    getComputedStyle(e).visibility === 'visible' && !e.closest('[aria-hidden="true"]');
  const text = e => e?.innerText?.trim() ?? '';
  const column = document.querySelector('[data-testid="primaryColumn"]');
  const scope = column || document.querySelector('main') || document.body;
  const path = location.pathname;
  const alerts = [...document.querySelectorAll('[role="alert"],[data-testid="error-detail"],[data-testid="emptyState"],[role="dialog"]')]
    .filter(e => visible(e) && !e.closest('article')).map(text).join('\n');
  const outsidePosts = [...scope?.querySelectorAll('span') ?? []].filter(e =>
    visible(e) && !e.children.length && !e.closest('article')).map(text);
  const notice = alerts + '\n' + outsidePosts.join('\n');
  const attention = /(?:^|\/)(?:captcha|challenge|arkose)(?:\/|$)|^\/account\/access/i.test(path) ||
      /verify you are human|verify that you are human|prove (?:that )?you are human|complete the security check|人机验证|安全验证|验证你是真人|确认你是真人|验证您是真人/i.test(notice)
    ? 'X_CHALLENGE' : /rate limit exceeded|you are rate limited|too many requests|已超出速率限制|超出速率限制|请求次数过多|操作过于频繁/i.test(notice)
      ? 'X_RATE_LIMITED' : null;
  const unavailable = /something went wrong|this (?:post|page) (?:is unavailable|(?:isn’t|isn't) available)|this post was deleted|this account (?:is suspended|doesn.t exist)|these posts are protected|出了点问题|出错了|此帖文不可用|此帖子不可用|该帖子不存在|账号已被冻结|这些帖子受保护/i.test(notice) ||
    /^(?:Post unavailable|此帖子无法查看|此账号不存在)$/m.test(notice);
  const empty = /(?:^|\n)(?:No results for .+|No posts yet|No posts to show|There are no posts in this List yet|You’re all caught up|还没有帖子|暂无帖子|没有找到相关结果|无搜索结果)[.!。]?(?:\n|$)/i.test(notice);
  const tabs = [...column?.querySelectorAll('[role="tab"]') ?? []].filter(visible);
  const homeLabels = { home_for_you: /^(?:For you|为你推荐|为您推荐|为你|给你推荐)$/i,
    home_following: /^(?:Following|正在关注|关注|已关注)$/i };
  const selection = homeTab && path === '/home' && location.origin === 'https://x.com'
    ? tabs.find(el => homeLabels[homeTab]?.test(text(el))) : null;
  const selectedHome = Object.keys(homeLabels).find(key => tabs.some(el =>
    el.getAttribute('aria-selected') === 'true' && homeLabels[key].test(text(el)))) ?? null;
  if (homeTab) {
    if (selection && selection.getAttribute('aria-selected') !== 'true' && !attention && !unavailable) selection.click();
    return { attention, unavailable, found: !!selection, selected: selectedHome === homeTab };
  }

  const owned = (e, a) => visible(e) && e.closest('article') === a &&
    !e.closest('[data-testid="quoteTweet"],div[role="link"]');
  const blue = header => {
    const badges = [...header?.querySelectorAll('svg[data-testid="icon-verified"]') ?? []].filter(visible);
    if (!header) return null;
    if (!badges.length) return false;
    const colors = badges.flatMap(el => [getComputedStyle(el).color, getComputedStyle(el).fill]);
    if (colors.includes('rgb(29, 155, 240)')) return true;
    return colors.some(c => ['rgb(232, 200, 120)', 'rgb(237, 168, 46)', 'rgb(130, 154, 171)', 'rgb(130, 154, 172)'].includes(c)) ? false : null;
  };
  const cells = [...column?.querySelectorAll('[data-testid="cellInnerDiv"]') ?? []].filter(visible);
  const cellOrder = new Map(cells.map((cell, i) => [cell, i]));
  const gaps = cells.flatMap((cell, i) =>
    /^(?:Show more replies|Show probable spam|Show more|显示更多回复|显示更多|查看可能的垃圾内容)$/im.test(text(cell)) &&
    !cell.querySelector('article') ? [i] : []);
  const statusPattern = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,24})$/;
  const statusTimeUrl = time => {
    const anchor = time.closest('a[href]');
    const href = anchor?.href;
    const latest = /^This is the latest version of this post\. Last edited(?:\s|$)/i.test(anchor?.getAttribute('aria-label') ?? '');
    return latest ? href?.replace(/\/history$/, '') : href;
  };
  const cards = [...column?.querySelectorAll('article[data-testid="tweet"]') ?? []].filter(visible).flatMap(article => {
    const find = selector => [...article.querySelectorAll(selector)].find(e => owned(e, article));
    const header = find('[data-testid="User-Name"]');
    const timeline = article.closest('[aria-label^="Timeline:"], [aria-label^="时间线"]');
    const cell = article.closest('[data-testid="cellInnerDiv"]');
    const time = [...article.querySelectorAll('time')].find(e => owned(e, article) && statusPattern.test(statusTimeUrl(e) ?? ''));
    const match = time && statusPattern.exec(statusTimeUrl(time) ?? '');
    if (!match || !header) return [];
    const handle = match[1].toLowerCase(), id = match[2];
    const profileLinks = [...header.querySelectorAll('a[href]')].filter(e =>
      visible(e) && new URL(e.href).pathname.toLowerCase() === '/' + handle);
    if (!profileLinks.length) return [];
    const name = profileLinks.map(text).find(value => value && !value.startsWith('@')) ?? null;
    const content = find('[data-testid="tweetText"]');
    // Long posts live inside a nested article. Never take a quoted author's text.
    const longform = topicCards && !content && [...article.querySelectorAll('article[data-testid="twitterArticleReadView"]')]
      .find(el => visible(el) && el.closest('article[data-testid="tweet"]') === article &&
        !el.closest('[data-testid="quoteTweet"],div[role="link"]'));
    const part = testId => {
      const node = longform && longform.querySelector('[data-testid="' + testId + '"]');
      return node && visible(node) && node.closest('article') === longform ? text(node) : '';
    };
    const articleTitle = part('twitter-article-title');
    const excerpt = articleTitle && part('twitterArticleRichTextView');
    const context = text(find('[data-testid="socialContext"]'));
    const candidates = [...article.querySelectorAll('[data-testid="replyingTo"],span')].filter(e =>
      owned(e, article) && !e.closest('[data-testid="tweetText"]'));
    const isReply = candidates.some(el => el.getAttribute('data-testid') === 'replyingTo' ||
      /^(?:Replying to(?:\s|$)|回复\s*@|返信先[:：])/i.test(text(el)));
    const controls = {};
    for (const [key, selector] of Object.entries({
      likes: '[data-testid="like"],[data-testid="unlike"]',
      replies: '[data-testid="reply"]',
      reposts: '[data-testid="retweet"],[data-testid="unretweet"]',
      bookmarks: '[data-testid="bookmark"],[data-testid="removeBookmark"]',
      views: 'a[href$="/analytics"]',
      quotes: 'a[href$="/quotes"]',
    })) {
      const el = find(selector);
      if (el) controls[key] = [text(el), el.getAttribute('aria-label') ?? ''];
    }
    const group = find('[role="group"][aria-label]')?.getAttribute('aria-label') ?? null;
    const ad = Boolean(article.closest('[data-testid="placementTracking"]')) ||
      /^(?:Ad|Promoted|广告|推广)$/i.test(context);
    const language = content?.getAttribute('lang') ?? null;
    return [{ url: 'https://x.com/' + handle + '/status/' + id, id, authorHandle: handle, authorName: name,
      isBlueVerified: blue(header), createdAt: time.getAttribute('datetime'), content: articleTitle ?
        [articleTitle, excerpt.slice(0,1200)].filter(Boolean).join('\n') : text(content), language,
      ...(articleTitle ? {articleTitle} : {}),
      hasMedia: Boolean(find('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="audioSpace"]')),
      isRetweet: /(?:reposted|retweeted|转推|转帖|转发了|リポスト)/i.test(context), isReply, ad,
      controls, group, cell: cellOrder.get(cell) ?? null,
      conversation: /(?:Conversation|对话|会话)/i.test(timeline?.getAttribute('aria-label') ?? ''),
      isTruncated: !!articleTitle || Boolean(find('[data-testid="tweet-text-show-more-link"]')) }];
  });
  const header = path.toLowerCase() === '/' + account &&
    [...column?.querySelectorAll('[data-testid="UserName"]') ?? []].find(e => visible(e) && !e.closest('article') &&
    text(e).split(/\s+/).some(line => line.toLowerCase() === '@' + account));
  const profileCount = keys => {
    const links = [...column?.querySelectorAll('a[href]') ?? []].filter(e => visible(e) && !e.closest('article') &&
      keys.some(key => new URL(e.href).pathname.toLowerCase() === '/' + account + '/' + key));
    return links.map(text).find(Boolean) ?? null;
  };
  const title = header
    ? [...column.querySelectorAll('h2,[role="heading"]')].find(e => visible(e) && !e.closest('article')) : null;
  const posts = [...title?.parentElement?.children ?? []].filter(e => e !== title && visible(e)).map(text)
    .find(t => /^[\d,]+(?:\.\d+)?\s*[KMW万亿]?\s*(?:posts?|个帖子|条帖子|条推文|则贴文|則貼文)$/i.test(t));
  return { url: location.href, attention, unavailable, empty, hasColumn: !!column, selectedHome, cards, gaps,
    listOrSearchReady: tabs.some(el => el.getAttribute('aria-selected') === 'true' && /^(Latest|最新)$/i.test(text(el))),
    searchTopReady: path === '/search' && tabs.some(el =>
      el.getAttribute('aria-selected') === 'true' && /^(?:Top|热门|熱門)$/i.test(text(el))),
    profile: header ? { handle: account, followers: profileCount(['followers','verified_followers']),
      following: profileCount(['following']), postsCount: posts ?? null, isBlueVerified: blue(header),
      isProtected: [...header.querySelectorAll('svg[data-testid="icon-lock"]')].some(visible) } : null };
}

export function scrollXRead() {
  const page = document.scrollingElement;
  if (!page) return false;
  const old = page.scrollTop;
  page.scrollBy({ top: Math.max(480, innerHeight * 0.77), behavior: 'instant' });
  return page.scrollTop > old;
}
