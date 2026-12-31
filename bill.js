/* Turns the text of a bill into items, tax, discount, total, shop and date. No page code in here, so it can be tested alone. */
function readBill(text,todayIso){
  const N=/\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?/g,cents=v=>Math.round(v*100)/100;
  const val=s=>/^\d+,\d{2}$/.test(s)?+s.replace(',','.'):+s.replace(/,/g,'');
  const SKIP=/gstin|fssai|\bph(one)?\b|\bmob(ile)?\b|\btel\b|invoice|\b(bill|token|table|order|kot|receipt)\s*(no|id|#|:)|\bdate\b|\btime\b|cashier|\bhsn\b|\bqty\b|\bcash\b|\bcard\b|\bupi\b|\bchange\b|tender|\bpaid\b|\bbalance\b|taxable|total\s*(qty|items?|quantity)|round/i;
  const SUB=/sub\s*-?\s*total/i,STRONG=/grand\s*total|net\s*(amount|amt|total|payable)|(amount|amt)\s*(payable|due)|bill\s*(total|amount)|to\s*pay/i,TOTAL=/\btotal\b/i,DISC=/discount|\bless\b|\boffer\b|coupon/i,TAX=/[csiu1l]?gst\b|\bvat\b|service\s*(charge|tax|chg)|\btax\b|\btip\b|\bpacking\b|\bdelivery\b|\bcess\b|surcharge/i;
  const letters=s=>(s.match(/\p{L}/gu)||[]).length;
  const items=[];let tax=0,disc=0,strong=0,plain=0,sub=0,closed=false,shop='',date='';
  const lines=String(text).split('\n').map(l=>l.replace(/[|_~—]+/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  lines.forEach((l,i)=>{
    const dm=!date&&(l.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/)||l.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\/.\- ]*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[\/.\-, ]*(\d{4}|\d{2})\b/i));
    if(dm){let [,d,m,y]=dm;m=isNaN(m)?'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m.slice(0,3).toLowerCase())/3+1:+m;d=+d;if(m>12&&d<=12)[d,m]=[m,d];y=+y<100?2000+ +y:+y;
      const x=new Date(Date.UTC(y,m-1,d));if(m>=1&&m<=12&&x.getUTCDate()===d){const s=x.toISOString().slice(0,10);if(!todayIso||(s<=todayIso&&s>=(+todayIso.slice(0,4)-1)+todayIso.slice(4)))date=s}}
    const T=[...l.matchAll(N)],speck=T.length>1&&/^\d$/.test(T.at(-1)[0])&&/\.\d\d$/.test(T.at(-2)[0]),t=speck?T.at(-2):T.at(-1),after=t&&!speck?l.slice(t.index+t[0].length):'',price=t&&/^\s*(\/-|[^\w%]*)\s*$/.test(after)?val(t[0]):0;
    if(!shop&&i<5&&letters(l)>=4&&!SKIP.test(l)&&!/tax invoice|receipt|welcome|cash memo/i.test(l)&&!(price&&items.length))if(!price||!/\.\d\d/.test(t[0]))shop=l.replace(/[^\p{L}\p{N}&'. ]/gu,'').trim().slice(0,60);
    if(dm||!price)return;
    if(SUB.test(l)){sub=price;closed=true;return}
    if(STRONG.test(l)&&!/total\s*(qty|items?)/i.test(l)){strong=price;closed=true;return}
    if(SKIP.test(l))return;
    if(DISC.test(l)){disc+=price;closed=true;return}
    if(TAX.test(l)){tax+=price;if(items.length)closed=true;return}
    if(TOTAL.test(l)){plain=price;closed=true;return}
    if(closed||price>=1e7)return;
    const name=l.slice(0,t.index).replace(/(\s+[x×@*₹$€£]*\s*\d[\d.,]*\s*(x|×|@|\*)?)+\s*[₹$€£]*\s*$/i,'').replace(/(rs\.?|inr|[₹$€£:.\-=]|\s)+$/i,'').replace(/^\d{1,3}\s*[.)x×]?\s+/i,'').trim();
    if(letters(name)>=3)items.push({name:name.slice(0,80),amount:cents(price)});
  });
  if(shop&&shop===shop.toUpperCase())shop=shop.toLowerCase().replace(/(^|\s)\p{L}/gu,c=>c.toUpperCase());
  tax=cents(tax);disc=cents(disc);
  const sum=cents(items.reduce((a,i)=>a+i.amount,0));let total=strong||plain,ok=true;
  if(items.length&&total){
    const d=cents(total-(sum+tax-disc));
    if(Math.abs(d)<=1){if(d>0)tax=cents(tax+d);if(d<0)disc=cents(disc-d)}      // rounding off
    else if(Math.abs(cents(total-(sum-disc)))<=1){tax=0;const r=cents(total-(sum-disc));if(r>0)tax=r;if(r<0)disc=cents(disc-r)}   // tax already inside the prices
    else ok=false;
  }else if(!total)total=items.length?cents(sum+tax-disc):sub;
  return {items,tax,disc,total,sum:cents(sum+tax-disc),ok,shop,date};
}
