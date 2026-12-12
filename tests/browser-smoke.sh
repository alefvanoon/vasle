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
</style><body><script>
window.onerror = message => dump('ERROR '+message+'\n');
const view={extend:x=>x},ui={},profile={},L={};
const _=label=>label;
let tick;
const poll={add:fn=>tick=fn},rpc={declare:()=>async()=>({provider:'direct'})};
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
  check(innerWidth<=400,'viewport');
  for(const dir of ['ltr','rtl']){
    document.documentElement.dir=dir;
    document.documentElement.lang=dir==='rtl'?'fa-IR':'en';
    const root=dashboard.render([{provider:'direct',selected:{name:'Settings'}},{subscriptions:[],servers:[]}]);
    document.body.replaceChildren(root);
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
    check(document.documentElement.scrollWidth<=innerWidth,'mobile overflow '+dir);
    key('End');
    check(dashboard.tab==='Logs & Diagnostics','end');
    key('Home');
    check(dashboard.tab==='Overview','home');
  }
  dump('VASLE_BROWSER_OK\n');
})().catch(error=>dump('ERROR '+error+' '+error.stack+'\n'));
</script>
HTML
} > "$work/view.html"
timeout 45 firefox --headless --no-remote --profile "$work/profile" --window-size 390,844 --screenshot "$work/page.png" "file://$work/view.html" > "$work/log" 2>&1 || { cat "$work/log"; exit 1; }
grep -q '^VASLE_BROWSER_OK' "$work/log" && ! grep -q '^ERROR' "$work/log" || { cat "$work/log"; exit 1; }
echo 'Firefox mobile navigation and draft checks passed'
