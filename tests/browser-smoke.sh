#!/bin/sh
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/profile"
echo 'user_pref("browser.dom.window.dump.enabled", true);' > "$work/profile/user.js"
{
cat <<'HTML'
<!doctype html><meta charset="utf-8"><link data-vasle-style><style>
HTML
cat htdocs/luci-static/resources/view/vasle.css
cat <<'HTML'
/* LuCI themes can apply top-bar stacking to every header element. */
header { position: relative; z-index: 100; background: #222; }
</style><body><script>
window.onerror = message => dump('ERROR '+message+'\n');
const view={extend:x=>x},ui={},profile={},L={};
const _=label=>label;
let tick;
const poll={add:fn=>tick=fn},rpc={declare:()=>async()=>({provider:'direct',app_version:'1.0.0',app_release:{status:'available',version:'1.2.3'}})};
function E(tag,attrs,children){
  const el=document.createElement(tag);
  for(const [key,value] of Object.entries(attrs)){
    if(typeof value==='function') el.addEventListener(key,value);
    else if(value!==false && value!=null) el.setAttribute(key,value);
  }
  el.append(...children);
  return el;
}
const dashboard=(function(){
HTML
cat htdocs/luci-static/resources/view/vasle.js
cat <<'HTML'
})();
function check(ok,label){if(!ok)throw Error(label)}
(async()=>{
  const mobile=location.hash==='#mobile';
  check(mobile ? innerWidth<=400 : innerWidth>=800,'viewport');
  for(const dir of ['ltr','rtl']){
    document.documentElement.dir=dir;
    document.documentElement.lang=dir==='rtl'?'fa-IR':'en';
    const root=dashboard.render([{provider:'direct',selected:{name:'Settings'}},{subscriptions:[],servers:[]}]);
    const menu=E('header',{},[]);
    const item=E('button',{},['System']);
    menu.append(item);
    document.body.replaceChildren(menu,root);
    const heading=root.querySelector('.vpn-header').getBoundingClientRect();
    item.style.cssText='position:fixed;left:20px;top:'+(heading.top+4)+'px';
    const box=item.getBoundingClientRect();
    check(document.elementFromPoint(box.left+5,box.top+5)===item,'LuCI menu covered by Vasle '+dir);
    menu.remove();
    const current=()=>root.querySelector('[aria-current="page"]');
    check(root.querySelector('.vpn-hero-server').textContent==='Settings','user data');
    current().focus();
    const overview=root.querySelector('.vpn-content');
    await tick();
    check(!overview.isConnected,'overview refresh');
    check(document.activeElement===current(),'overview focus');
    const key=k=>current().dispatchEvent(new KeyboardEvent('keydown',{key:k}));
    key(dir==='rtl'?'ArrowLeft':'ArrowRight');
    check(dashboard.tab==='Subscriptions' && current()===document.activeElement,'navigation');
    check(current().textContent===(dir==='rtl'?'اشتراک‌ها':'Subscriptions'),'translation');
    const input=root.querySelector('input');
    check(input.placeholder===(dir==='rtl'?'نام اشتراک':'Subscription name'),'placeholder');
    input.focus();
    input.value='fixture draft';
    await tick();
    check(input===document.activeElement && input.value==='fixture draft','draft');
    if(mobile) check(document.documentElement.scrollWidth<=innerWidth,'mobile overflow '+dir);
    key('End');
    check(dashboard.tab==='Logs & Diagnostics','end');
    key(dir==='rtl'?'ArrowRight':'ArrowLeft');
    check(dashboard.tab==='Settings','settings');
    const schedule=root.querySelector('option[value="manual"]').parentElement;
    check(schedule.value==='manual' && schedule.options.length===3,'manual updates by default');
    schedule.value='check';
    await tick();
    check(schedule.isConnected && schedule.value==='check','preserve update choice');
    check(root.textContent.includes('1.2.3'),'release status');
    key('Home');
    check(dashboard.tab==='Overview','home');
  }
  dump('VASLE_BROWSER_OK\n');
})().catch(error=>dump('ERROR '+error+' '+error.stack+'\n'));
</script>
HTML
} > "$work/view.html"
for viewport in mobile desktop; do
  size=390,844
  if [ "$viewport" = desktop ]; then size=1280,800; fi
  timeout 45 firefox --headless --no-remote --profile "$work/profile" --window-size "$size" --screenshot "$work/page.png" "file://$work/view.html#$viewport" > "$work/log" 2>&1 || { cat "$work/log"; exit 1; }
  grep -q '^VASLE_BROWSER_OK' "$work/log" && ! grep -q '^ERROR' "$work/log" || { cat "$work/log"; exit 1; }
done
echo 'Firefox LuCI menu stacking, mobile navigation and draft checks passed'
