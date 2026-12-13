// The scheduler and the browser must agree on the representative post.
const hour=3600000;
const score=p=>Math.log10(1+(p.views??0))*12+Math.log10(1+(p.bookmarks??0))*16+
  Math.log10(1+(p.likes??0))*5+Math.log10(1+(p.speed?.rate??0))*12;
export const trim=s=>s.replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim();

export function rankTopic(t,now=Date.now()){
  const sampleAge=p=>p.createdAt?(now-Date.parse(p.createdAt))/hour:Infinity;
  const posts=[...t.posts].sort((a,b)=>score(b)-score(a));
  const p=posts[0],authors=new Set(posts.map(x=>x.author)).size;
  const age=Math.min(...posts.map(sampleAge)),quality=trim(p.content);
  const weak=p.reply || p.repost || (!p.articleTitle && quality.length<12) || /优惠码|加我微信|付费社群|link in bio|限时返佣/i.test(quality);
  const heat=(score(p)+Math.log2(authors)*9)*Math.pow(0.5,Math.max(0,Number.isFinite(age)?age:120)/48);
  return {posts,p,authors,age,weak,heat};
}
