// Shared by serialized DOM readers. Never removes emoji from expected content.
export function renderedXText(element){
 if(!element)return '';
 if(![...element.querySelectorAll('img[alt]')].some(i=>i.src.includes('/emoji/')))return element.innerText;
 const read=n=>{
  if(n.nodeType===3)return n.textContent;
  if(n.nodeType!==1)return '';
  const css=getComputedStyle(n);if(css.display==='none'||css.visibility==='hidden')return '';
  if(n.tagName==='BR')return '\n';
  if(n.tagName==='IMG')return n.src.includes('/emoji/')?n.getAttribute('alt')||'':'';
  return [...n.childNodes].map(read).join('');
 };
 return read(element);
}
// Explicit lexical dependency: browser functions are serialized, so their module
// imports do not travel with fn.toString(). Do not install anything on window.
export function xPageExpression(fn,args=[]){return `(()=>{const renderedXText=${renderedXText.toString()};return (${fn.toString()})(...${JSON.stringify(args)});})()`;}
