// Generated from frontend/ by npm run build.
'use strict';
'require view';
'require rpc';
'require ui';
'require poll';
'require vasle.profile as profile';

{
const exports = {};
Object.defineProperty(exports, "__esModule", { value: true });
exports.translate = translate;
const persian = {
    '{0} of {1} latency tests failed': '{0} از {1} آزمایش تأخیر ناموفق بود',
    'Vasle package': 'بسته وصله',
    'Install staged update': 'نصب به‌روزرسانی آماده',
    'Roll back Vasle': 'بازگشت به نسخه پیشین وصله',
    'Package change running': 'در حال تغییر بسته',
    'Package change completed': 'تغییر بسته کامل شد',
    'Package change failed. Check the installed version.': 'تغییر بسته ناموفق بود. نسخه نصب‌شده را بررسی کنید.',
    'Install the staged Vasle update?': 'به‌روزرسانی آماده وصله نصب شود؟',
    'Install the staged older Vasle package?': 'بسته قدیمی‌تر وصله نصب شود؟',
    'Request accepted. Settings will show the result.': 'درخواست پذیرفته شد. نتیجه در تنظیمات نمایش داده می‌شود.',
    'Installed version: {0}': 'نسخه نصب‌شده: {0}',
    'Checking GitHub…': 'در حال بررسی گیت‌هاب…',
    'No newer compatible release.': 'نسخه سازگار جدیدتری وجود ندارد.',
    'No compatible release found for this channel.': 'در این کانال نسخه سازگاری یافت نشد.',
    'Vasle {0} is available.': 'وصله {0} در دسترس است.',
    'Vasle {0} is available. Installation deferred until idle.': 'وصله {0} در دسترس است. نصب به زمان آزاد بودن روتر موکول شد.',
    'Installing Vasle {0}…': 'در حال نصب وصله {0}…',
    'Installed Vasle {0}.': 'وصله {0} نصب شد.',
    'Update failed. Check dependencies, storage and the installed version.': 'به‌روزرسانی ناموفق بود. وابستگی‌ها، فضای ذخیره‌سازی و نسخه نصب‌شده را بررسی کنید.',
    'Could not check GitHub for updates.': 'بررسی به‌روزرسانی در گیت‌هاب ناموفق بود.',
    'Manual only': 'فقط دستی',
    'Check daily': 'بررسی روزانه',
    'Install daily when disconnected': 'نصب روزانه در صورت قطع اتصال',
    'Vasle updates': 'به‌روزرسانی وصله',
    'Include GitHub prereleases': 'شامل نسخه‌های آزمایشی گیت‌هاب',
    'Daily checks run at 04:37 router time. Installations require Direct mode and may reload LuCI. Xray and subscriptions are unchanged.': 'بررسی روزانه ساعت ۰۴:۳۷ به وقت روتر انجام می‌شود. نصب به حالت مستقیم نیاز دارد و ممکن است LuCI را دوباره بارگیری کند. Xray و اشتراک‌ها تغییری نمی‌کنند.',
    'Save update settings': 'ذخیره تنظیمات به‌روزرسانی',
    'Allow automatic installation of signed Vasle releases while disconnected?': 'نصب خودکار نسخه‌های امضاشده وصله هنگام قطع اتصال مجاز باشد؟',
    'Update settings saved': 'تنظیمات به‌روزرسانی ذخیره شد',
    'Check for updates': 'بررسی به‌روزرسانی',
    'Update from GitHub': 'به‌روزرسانی از گیت‌هاب',
    'Install the newest compatible signed Vasle release from GitHub? LuCI may reload.': 'جدیدترین نسخه سازگار امضاشده وصله از گیت‌هاب نصب شود؟ ممکن است LuCI دوباره بارگیری شود.',
    Overview: 'نمای کلی',
    Subscriptions: 'اشتراک‌ها',
    'Xray Servers': 'سرورهای Xray',
    'Firefox VPN': 'وی‌پی‌ان فایرفاکس',
    Settings: 'تنظیمات',
    'Logs & Diagnostics': 'گزارش‌ها و عیب‌یابی',
    'Vasle sections': 'بخش‌های وصله',
    'Select value': 'انتخاب مقدار',
    'Manage the router’s VPN providers and Xray servers': 'مدیریت سرویس‌های وی‌پی‌ان روتر و سرورهای Xray',
    'Connect Xray': 'اتصال به Xray',
    Disconnect: 'قطع اتصال',
    'Restart Xray': 'راه‌اندازی مجدد Xray',
    Provider: 'سرویس‌دهنده',
    'Selected server': 'سرور انتخاب‌شده',
    'Public IP': 'آی‌پی عمومی',
    'Server latency': 'تأخیر سرور',
    'Xray service': 'سرویس Xray',
    'Transparent proxy': 'پراکسی شفاف',
    'LAN protection': 'محافظت شبکه محلی',
    'Tunnel health': 'سلامت تونل',
    'WAN download': 'دریافت از WAN',
    'WAN upload': 'ارسال به WAN',
    'Tunnel download since Xray start': 'دریافت تونل از شروع Xray',
    'Tunnel upload since Xray start': 'ارسال تونل از شروع Xray',
    'Quick controls': 'کنترل‌های سریع',
    'Connect automatically on router startup': 'اتصال خودکار هنگام راه‌اندازی روتر',
    'Router status': 'وضعیت روتر',
    'Subscription name': 'نام اشتراک',
    'HTTPS subscription URL (optional for pasted feeds)': 'نشانی HTTPS اشتراک (برای محتوای چسبانده‌شده اختیاری است)',
    Edit: 'ویرایش',
    Update: 'به‌روزرسانی',
    Delete: 'حذف',
    'Add or edit a subscription': 'افزودن یا ویرایش اشتراک',
    Name: 'نام',
    'Subscription URL': 'نشانی اشتراک',
    'Feed contents': 'محتوای اشتراک',
    'Cancel editing': 'لغو ویرایش',
    'Saved subscriptions': 'اشتراک‌های ذخیره‌شده',
    'Update all online subscriptions': 'به‌روزرسانی همه اشتراک‌های آنلاین',
    'Name, protocol, address or transport': 'نام، پروتکل، نشانی یا روش انتقال',
    Test: 'آزمایش',
    'Ping visible servers': 'پینگ سرورهای نمایان',
    'Connect lowest ping in view': 'اتصال به کمترین پینگ در فهرست',
    'Xray servers': 'سرورهای Xray',
    Search: 'جستجو',
    Subscription: 'اشتراک',
    Favorites: 'علاقه‌مندی‌ها',
    'Sort by': 'مرتب‌سازی بر اساس',
    'Server address': 'نشانی سرور',
    Port: 'درگاه',
    'UUID / ID': 'شناسه یا UUID',
    'TLS server name / SNI': 'نام سرور TLS یا SNI',
    'REALITY public key (if used)': 'کلید عمومی REALITY (در صورت استفاده)',
    'VLESS flow (optional)': 'جریان VLESS (اختیاری)',
    'WebSocket host / authority (optional)': 'میزبان WebSocket (اختیاری)',
    'Path (optional)': 'مسیر (اختیاری)',
    'gRPC service name (optional)': 'نام سرویس gRPC (اختیاری)',
    'Add a manual server or import a link': 'افزودن دستی سرور یا وارد کردن پیوند',
    Protocol: 'پروتکل',
    Address: 'نشانی',
    Transport: 'روش انتقال',
    Security: 'امنیت',
    'TLS server name': 'نام سرور TLS',
    'REALITY public key': 'کلید عمومی REALITY',
    'VLESS flow': 'جریان VLESS',
    'WebSocket host': 'میزبان WebSocket',
    Path: 'مسیر',
    'gRPC service name': 'نام سرویس gRPC',
    'Add manual server': 'افزودن دستی سرور',
    'Firefox Account email': 'ایمیل حساب فایرفاکس',
    'Firefox Account password': 'گذرواژه حساب فایرفاکس',
    'Connect Firefox VPN': 'اتصال به وی‌پی‌ان فایرفاکس',
    'Disconnect Firefox VPN': 'قطع وی‌پی‌ان فایرفاکس',
    'Country / location': 'کشور یا مکان',
    'Select location': 'انتخاب مکان',
    Password: 'گذرواژه',
    'Sign in': 'ورود',
    'Sign-in verification': 'تأیید ورود',
    'Verification response': 'پاسخ تأیید',
    'Submit response': 'ارسال پاسخ',
    'Provider and startup': 'سرویس‌دهنده و راه‌اندازی',
    'Active provider': 'سرویس‌دهنده فعال',
    'Apply provider': 'اعمال سرویس‌دهنده',
    'Connect provider on router startup': 'اتصال سرویس هنگام راه‌اندازی روتر',
    'Save startup setting': 'ذخیره تنظیم راه‌اندازی',
    'LAN protection and recovery': 'محافظت و بازیابی شبکه محلی',
    'LAN kill switch': 'مسدودسازی شبکه محلی هنگام قطع تونل',
    'Strict LAN DNS': 'الزام DNS شبکه محلی',
    'Monitor Xray and recover': 'پایش و بازیابی Xray',
    'Fallback server': 'سرور جایگزین',
    'Save protection settings': 'ذخیره تنظیمات محافظت',
    'Tunnel traffic': 'ترافیک تونل',
    'Count Xray proxy traffic': 'شمارش ترافیک پراکسی Xray',
    'Save tunnel counters': 'ذخیره شمارنده‌های تونل',
    'Router traffic': 'ترافیک روتر',
    'Route router traffic through Xray': 'هدایت ترافیک روتر از Xray',
    'Save & apply router traffic': 'ذخیره و اعمال ترافیک روتر',
    'Public IP lookup': 'بررسی آی‌پی عمومی',
    'Display public IP': 'نمایش آی‌پی عمومی',
    'Save public IP setting': 'ذخیره تنظیم آی‌پی عمومی',
    'Subscription update schedule': 'زمان‌بندی به‌روزرسانی اشتراک‌ها',
    'Refresh subscriptions automatically': 'به‌روزرسانی خودکار اشتراک‌ها',
    'Subscription refresh interval': 'فاصله به‌روزرسانی اشتراک‌ها',
    'Save subscription schedule': 'ذخیره زمان‌بندی اشتراک‌ها',
    'Domains (comma-separated)': 'دامنه‌ها (جداشده با کامای انگلیسی)',
    'IPs / CIDRs (comma-separated)': 'آی‌پی‌ها یا CIDRها (جداشده با کامای انگلیسی)',
    'Ports / ranges': 'درگاه‌ها یا بازه‌ها',
    Network: 'شبکه',
    'Send matching traffic to': 'ارسال ترافیک مطابق قانون به',
    Remove: 'حذف',
    'Apply DNS and routing settings': 'اعمال تنظیمات DNS و مسیریابی',
    'Restore existing Xray DNS and routing': 'بازیابی DNS و مسیریابی فعلی Xray',
    'Xray DNS and routing': 'DNS و مسیریابی Xray',
    'DNS transport': 'روش انتقال DNS',
    'DNS servers': 'سرورهای DNS',
    'Address query strategy': 'روش جستجوی نشانی',
    'Domain matching strategy': 'روش تطبیق دامنه',
    'Add routing rule': 'افزودن قانون مسیریابی',
    'Protocols (comma-separated)': 'پروتکل‌ها (جداشده با کامای انگلیسی)',
    'Inbound tags (comma-separated)': 'برچسب‌های ورودی (جداشده با کامای انگلیسی)',
    'Save rule': 'ذخیره قانون',
    Cancel: 'لغو',
    'Service health and connectivity': 'سلامت سرویس و اتصال',
    'Run DNS and service checks': 'بررسی DNS و سرویس‌ها',
    'Test internet connection': 'آزمایش اتصال اینترنت',
    'Traffic interception': 'هدایت ترافیک',
    'Firefox VPN core': 'هسته وی‌پی‌ان فایرفاکس',
    'Redacted service logs': 'گزارش‌های پالایش‌شده سرویس',
    'Load logs': 'بارگیری گزارش‌ها',
    'Hide displayed logs': 'پنهان کردن گزارش‌ها',
    'Support information': 'اطلاعات پشتیبانی',
    'Add subscription and import feed': 'افزودن اشتراک و وارد کردن محتوا',
    'Save changes and import feed': 'ذخیره تغییرات و وارد کردن محتوا',
    'Paste a Base64 subscription or vless:// / vmess:// links': 'اشتراک Base64 یا پیوندهای VLESS و VMess را بچسبانید',
    Enabled: 'فعال',
    Disabled: 'غیرفعال',
    Running: 'در حال اجرا',
    Stopped: 'متوقف',
    'Direct Internet': 'اینترنت مستقیم',
    'No server selected': 'سروری انتخاب نشده است',
    'Opt in from Settings': 'از تنظیمات فعال کنید',
    'Not tested': 'آزمایش نشده',
    Unavailable: 'در دسترس نیست',
    'Check tunnel health': 'سلامت تونل را بررسی کنید',
    'Firefox VPN running': 'وی‌پی‌ان فایرفاکس در حال اجراست',
    'Tunnel verified': 'تونل تأیید شد',
    'Routing active': 'مسیریابی فعال است',
    'LAN protection armed': 'محافظت شبکه محلی آماده است',
    'Not connected': 'قطع است',
    Armed: 'آماده',
    Off: 'خاموش',
    Unknown: 'نامشخص',
    Idle: 'بی‌کار',
    'Check overdue': 'زمان بررسی گذشته است',
    'Waiting for first check': 'در انتظار اولین بررسی',
    'All subscriptions': 'همه اشتراک‌ها',
    'All servers': 'همه سرورها',
    'Favorites only': 'فقط علاقه‌مندی‌ها',
    Latency: 'تأخیر',
    'Sort servers': 'مرتب‌سازی سرورها',
    'Restart only': 'فقط راه‌اندازی مجدد',
    Active: 'فعال',
    Inactive: 'غیرفعال',
    'Stopped or unavailable': 'متوقف یا در دسترس نیست',
    'No logs loaded.': 'گزارشی بارگیری نشده است.',
    'Status unavailable': 'وضعیت در دسترس نیست',
    'Update cancelled': 'به‌روزرسانی لغو شد',
    'Last update': 'آخرین به‌روزرسانی',
    'Optional Arman VPN core not installed': 'هسته اختیاری Arman VPN نصب نیست',
    'Core running': 'هسته در حال اجراست',
    'Core stopped': 'هسته متوقف است',
    'Could not resume subscription progress': 'ادامه نمایش پیشرفت اشتراک ممکن نشد',
    'Missing provider': 'سرویس‌دهنده مشخص نیست',
    'Status unavailable. Last update ': 'وضعیت در دسترس نیست. آخرین به‌روزرسانی ',
    'Xray restarted': 'Xray دوباره راه‌اندازی شد',
    'LAN protection is still armed while routing is unavailable. Disconnect to release the rules and allow direct traffic.': 'محافظت شبکه محلی همچنان فعال است و مسیریابی در دسترس نیست. برای برداشتن قوانین و اجازه اتصال مستقیم، اتصال را قطع کنید.',
    'Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.': 'وصله نتوانست وضعیت دیواره آتش و مسیریابی را تأیید کند. به دلیل نامشخص بودن وضعیت پاک‌سازی، قطع اتصال یا راه‌اندازی مجدد انجام نشد. پیش از تغییر سرویس‌دهنده گزارش‌ها و عیب‌یابی را بررسی کنید.',
    'A Vasle networking operation is still in progress.': 'عملیات شبکه وصله همچنان در حال اجراست.',
    'Startup connection setting saved': 'تنظیم اتصال هنگام راه‌اندازی ذخیره شد',
    'Enter a subscription name': 'نام اشتراک را وارد کنید',
    'Enter a subscription URL or paste a feed': 'نشانی اشتراک را وارد کنید یا محتوای آن را بچسبانید',
    'Invalid subscription ID': 'شناسه اشتراک نامعتبر است',
    'The router could not save this subscription': 'روتر نتوانست اشتراک را ذخیره کند',
    'The router returned an invalid subscription ID': 'روتر شناسه اشتراک نامعتبر برگرداند',
    'Imported ': 'وارد شد ',
    'Subscription import failed': 'وارد کردن اشتراک ناموفق بود',
    'URL saved': 'نشانی ذخیره شد',
    'Delete this subscription and its servers?': 'این اشتراک و سرورهای آن حذف شوند؟',
    'Subscription deleted': 'اشتراک حذف شد',
    'Editing: ': 'در حال ویرایش ',
    'No subscriptions yet. Add a URL or paste a feed above.': 'هنوز اشتراکی وجود ندارد. نشانی را اضافه کنید یا محتوای اشتراک را در بالا بچسبانید.',
    'Updated ': 'به‌روزرسانی شد ',
    'Subscription update failed': 'به‌روزرسانی اشتراک ناموفق بود',
    'Favorite updated': 'علاقه‌مندی به‌روزرسانی شد',
    'Favorite ': 'افزودن به علاقه‌مندی‌ها ',
    'Latency test finished': 'آزمایش تأخیر پایان یافت',
    'Transport / security': 'روش انتقال و امنیت',
    'No servers to test': 'سروری برای آزمایش وجود ندارد',
    'Tested ': 'آزمایش شد ',
    'Could not refresh server results': 'به‌روزرسانی نتایج سرورها ممکن نشد',
    'No server responded to ping': 'هیچ سروری به پینگ پاسخ نداد',
    'Manual server saved': 'سرور دستی ذخیره شد',
    'Manual profiles stay on the router. Import subscription links from the Subscriptions page.': 'پروفایل‌های دستی روی روتر می‌مانند. پیوندهای اشتراک را از صفحه اشتراک‌ها وارد کنید.',
    'Fastest location': 'سریع‌ترین مکان',
    'The Arman core provides the Firefox VPN proxy and account session.': 'هسته آرمان پراکسی و نشست حساب وی‌پی‌ان فایرفاکس را فراهم می‌کند.',
    'Install and configure the optional Arman VPN core separately before using Firefox VPN.': 'پیش از استفاده از وی‌پی‌ان فایرفاکس، هسته اختیاری Arman VPN را جداگانه نصب و پیکربندی کنید.',
    'Firefox VPN disconnected': 'وی‌پی‌ان فایرفاکس قطع شد',
    'Firefox VPN location updated': 'مکان وی‌پی‌ان فایرفاکس به‌روزرسانی شد',
    'Firefox VPN integration is optional. The core runs a local SOCKS5 proxy on port 10810; this panel does not install it or expose it to WAN.': 'وی‌پی‌ان فایرفاکس اختیاری است. هسته آن یک پراکسی محلی SOCKS5 روی درگاه 10810 اجرا می‌کند. این پنل آن را نصب نمی‌کند و در دسترس WAN قرار نمی‌دهد.',
    'Sign-in request submitted': 'درخواست ورود ارسال شد',
    'Sign-in failed': 'ورود ناموفق بود',
    'Verification code': 'کد تأیید',
    'Complete the requested verification.': 'تأیید درخواست‌شده را کامل کنید.',
    'Verification response submitted': 'پاسخ تأیید ارسال شد',
    'Every hour': 'هر ساعت',
    'Every 3 hours': 'هر ۳ ساعت',
    'Every 6 hours': 'هر ۶ ساعت',
    'Every 12 hours': 'هر ۱۲ ساعت',
    'Startup setting saved': 'تنظیم راه‌اندازی ذخیره شد',
    'Only one provider is active at a time. Selecting a provider changes the router’s LAN routing.': 'در هر زمان فقط یک سرویس‌دهنده فعال است. انتخاب سرویس‌دهنده مسیریابی شبکه محلی روتر را تغییر می‌دهد.',
    'Disconnect before changing these settings. Protection starts when Vasle activates routing and ends on explicit disconnect.': 'پیش از تغییر این تنظیمات اتصال را قطع کنید. محافظت با فعال شدن مسیریابی وصله آغاز می‌شود و با قطع دستی اتصال پایان می‌یابد.',
    'Blocks direct forwarding to public addresses from the configured LAN, including during Xray failures. Router traffic, private destinations and traffic before activation are outside its scope.': 'ارسال مستقیم از شبکه محلی تعیین‌شده به نشانی‌های عمومی را حتی هنگام خرابی Xray مسدود می‌کند. ترافیک خود روتر، مقصدهای خصوصی و ترافیک پیش از فعال‌سازی مشمول این محدودیت نیستند.',
    'Off: public DNS follows normal routing. Private DNS destinations, including most routers, use 1.1.1.1 through the proxy. On: Xray uses 1.1.1.1 through the proxy for all LAN DNS on port 53 and blocks fallback. Local names may stop resolving in either mode.': 'خاموش: درخواست‌های DNS عمومی از مسیریابی عادی پیروی می‌کنند. درخواست‌های DNS به مقصد خصوصی، از جمله بیشتر روترها، از طریق پراکسی به 1.1.1.1 می‌روند. روشن: Xray همه درخواست‌های DNS شبکه محلی روی درگاه ۵۳ را از طریق پراکسی به 1.1.1.1 می‌فرستد و مسیر مستقیم را می‌بندد. در هر دو حالت ممکن است نام‌های محلی پیدا نشوند.',
    'Checks up to two HTTPS destinations through the proxy every minute. After three failed rounds Vasle tries the fallback or restarts Xray. Recovery attempts are five minutes apart.': 'هر دقیقه حداکثر دو مقصد HTTPS از طریق پراکسی بررسی می‌شوند. پس از سه دور ناموفق، وصله سرور جایگزین را امتحان می‌کند یا Xray را دوباره راه می‌اندازد. فاصله تلاش‌های بازیابی پنج دقیقه است.',
    'Protection settings saved': 'تنظیمات محافظت ذخیره شد',
    'Change while disconnected. On the next connection, local processes can read Xray statistics on 127.0.0.1:19095. Counters reset when Xray restarts.': 'هنگام قطع اتصال تغییر دهید. در اتصال بعدی فرایندهای محلی می‌توانند آمار Xray را از 127.0.0.1:19095 بخوانند. با راه‌اندازی مجدد Xray شمارنده‌ها صفر می‌شوند.',
    'Tunnel counter setting saved': 'تنظیم شمارنده تونل ذخیره شد',
    'Router traffic setting saved.': 'تنظیم ترافیک روتر ذخیره شد.',
    'Applies immediately when connected or at the next connection. Proxies outbound TCP and UDP from the router. Local traffic, DNS on port 53, and replies to incoming connections stay direct.': 'در صورت اتصال بلافاصله و در غیر این صورت در اتصال بعدی اعمال می‌شود. ترافیک خروجی TCP و UDP روتر از پراکسی می‌گذرد. ترافیک محلی، DNS درگاه ۵۳ و پاسخ اتصال‌های ورودی مستقیم می‌مانند.',
    'This sends a request to checkip.amazonaws.com to read the router’s public IP. Continue?': 'برای دریافت آی‌پی عمومی روتر درخواستی به checkip.amazonaws.com ارسال می‌شود. ادامه می‌دهید؟',
    'Public IP setting saved': 'تنظیم آی‌پی عمومی ذخیره شد',
    'The lookup stays disabled until you enable it here.': 'تا زمانی که این گزینه را فعال نکنید جستجو غیرفعال می‌ماند.',
    'Subscription schedule saved': 'زمان‌بندی اشتراک ذخیره شد',
    'When enabled, the router periodically downloads saved HTTPS subscription URLs. Local pasted feeds are not refreshed.': 'در صورت فعال بودن، روتر محتوای اشتراک‌های HTTPS ذخیره‌شده را دوره‌ای دریافت می‌کند. محتوای محلی به‌روزرسانی نمی‌شود.',
    'Keep current Xray DNS servers': 'حفظ سرورهای DNS فعلی Xray',
    'UDP DNS': 'DNS روی UDP',
    'TCP DNS': 'DNS روی TCP',
    'TCP DNS (direct/local)': 'DNS روی TCP (مستقیم یا محلی)',
    'DNS over HTTPS (DoH)': 'DNS روی HTTPS (DoH)',
    'DoH (direct/local)': 'DoH (مستقیم یا محلی)',
    'DNS over QUIC (direct/local)': 'DNS روی QUIC (مستقیم یا محلی)',
    'Keep current strategy': 'حفظ روش فعلی',
    'IPv4 and IPv6': 'IPv4 و IPv6',
    'IPv4 only': 'فقط IPv4',
    'IPv6 only': 'فقط IPv6',
    'Follow system gateways': 'پیروی از دروازه‌های سیستم',
    'Match domain names only': 'فقط تطبیق نام دامنه',
    'Resolve if no domain rule matches': 'در صورت نبود قانون مطابق دامنه، نشانی را پیدا کن',
    'Resolve when an IP rule is reached': 'هنگام رسیدن به قانون آی‌پی، نشانی را پیدا کن',
    'No Xray outbounds found': 'خروجی Xray پیدا نشد',
    'Any network': 'همه شبکه‌ها',
    'TCP and UDP': 'TCP و UDP',
    'Rule ': 'قانون ',
    'Move rule up': 'انتقال قانون به بالا',
    'Move rule down': 'انتقال قانون به پایین',
    'Applying these settings restarts Xray. VPN connections may briefly drop. Continue?': 'اعمال این تنظیمات Xray را دوباره راه‌اندازی می‌کند. اتصال وی‌پی‌ان ممکن است موقتاً قطع شود. ادامه می‌دهید؟',
    'DNS and routing saved; Xray restarted': 'DNS و مسیریابی ذخیره شد و Xray دوباره راه‌اندازی شد',
    'DNS and routing saved': 'DNS و مسیریابی ذخیره شد',
    'Could not save Xray settings': 'ذخیره تنظیمات Xray ممکن نشد',
    'Restoring the original Xray DNS and routing restarts Xray. Continue?': 'بازیابی DNS و مسیریابی اصلی Xray باعث راه‌اندازی مجدد آن می‌شود. ادامه می‌دهید؟',
    'Existing Xray DNS and routing restored': 'DNS و مسیریابی Xray بازیابی شد',
    'Enter one DNS server per line. UDP/TCP and DoQ accept an IP or hostname with an optional port; DoH requires an HTTPS URL. The direct/local modes bypass Xray routing and use the router’s WAN path.': 'در هر خط یک سرور DNS وارد کنید. UDP و TCP و DoQ نشانی آی‌پی یا نام میزبان با درگاه اختیاری را می‌پذیرند. DoH به نشانی HTTPS نیاز دارد. حالت مستقیم یا محلی از مسیر WAN روتر و خارج از مسیریابی Xray استفاده می‌کند.',
    'Vasle rules are checked from top to bottom. Keep one or more match fields empty to match only the fields you enter. For domain-based IP matching, use IPIfNonMatch or IPOnDemand. DNS interception and private-network bypass rules remain protected.': 'قوانین وصله از بالا به پایین بررسی می‌شوند. فقط فیلدهای پرشده در تطبیق دخیل‌اند. برای تطبیق آی‌پی بر اساس دامنه از IPIfNonMatch یا IPOnDemand استفاده کنید. قوانین هدایت DNS و عبور مستقیم شبکه خصوصی محافظت می‌شوند.',
    'No additional Vasle rules.': 'قانون اضافه‌ای برای وصله وجود ندارد.',
    'Active Xray rules': 'قوانین فعال Xray',
    'Rules are checked in order. Edit changes the selected existing rule and restarts Xray after validation. DNS interception and private-network bypass rules are protected.': 'قوانین به ترتیب بررسی می‌شوند. ویرایش، قانون انتخاب‌شده را تغییر می‌دهد و پس از اعتبارسنجی Xray را دوباره راه‌اندازی می‌کند. قوانین هدایت DNS و عبور مستقیم شبکه خصوصی محافظت می‌شوند.',
    'Domain strategy: ': 'روش دامنه ',
    'No active Xray routing rules.': 'قانون مسیریابی فعالی برای Xray وجود ندارد.',
    'Supported DNS transports: UDP, TCP, DoH, and local DoQ. DNS-over-TLS is not exposed by this Xray DNS configuration. Use the installed Xray outbounds as routing targets.': 'روش‌های پشتیبانی‌شده DNS شامل UDP و TCP و DoH و DoQ محلی هستند. این پیکربندی Xray گزینه DNS روی TLS ندارد. از خروجی‌های نصب‌شده Xray برای مقصد مسیریابی استفاده کنید.',
    'Edit this existing rule. Other Xray fields are kept as they are.': 'قانون فعلی را ویرایش کنید. سایر فیلدهای Xray حفظ می‌شوند.',
    'Saving this rule restarts Xray. VPN connections may briefly drop. Continue?': 'ذخیره این قانون Xray را دوباره راه‌اندازی می‌کند. اتصال وی‌پی‌ان ممکن است موقتاً قطع شود. ادامه می‌دهید؟',
    'Xray rule saved; Xray restarted': 'قانون Xray ذخیره شد و Xray دوباره راه‌اندازی شد',
    'Xray rule saved': 'قانون Xray ذخیره شد',
    'Could not save Xray rule': 'ذخیره قانون Xray ممکن نشد',
    'DNS: ': 'وضعیت DNS ',
    'Run checks to inspect DNS, Xray, transparent proxy, and optional Firefox VPN.': 'برای بررسی DNS، سرویس Xray، پراکسی شفاف و وی‌پی‌ان اختیاری فایرفاکس، بررسی‌ها را اجرا کنید.',
    'Could not load service logs': 'بارگیری گزارش‌های سرویس ممکن نشد',
    'Xray, transparent proxy, and Arman VPN log entries are redacted before display. Authentication tokens, subscription URLs, and UUIDs are hidden.': 'اطلاعات حساس گزارش‌های Xray، پراکسی شفاف و Arman VPN پیش از نمایش حذف می‌شود. توکن‌های ورود، نشانی اشتراک‌ها و شناسه‌های UUID پنهان می‌شوند.',
    'Operation failed': 'عملیات ناموفق بود',
    'Subscription update did not start': 'به‌روزرسانی اشتراک شروع نشد',
    'Updating subscriptions… ': 'در حال به‌روزرسانی اشتراک‌ها… ',
    'Could not cancel update': 'لغو به‌روزرسانی ممکن نشد',
    'Update status unavailable': 'وضعیت به‌روزرسانی در دسترس نیست',
    'No servers imported': 'سروری وارد نشد',
    'Switch the router’s LAN traffic to ': 'تغییر مسیر ترافیک شبکه محلی روتر به ',
    'Direct Internet selected': 'اینترنت مستقیم انتخاب شد',
    'Connected to ': 'متصل شد به ',
    'Could not connect to server': 'اتصال به سرور ممکن نشد',
    'Connect the router’s LAN traffic to ': 'اتصال ترافیک شبکه محلی روتر به ',
    'IP ranges': 'بازه‌های آی‌پی',
    'Matches all traffic': 'همه ترافیک را شامل می‌شود',
    '? Current connections may briefly reset.': '؟ ممکن است اتصالات فعلی موقتاً قطع شوند.',
    ' provider selected': ' انتخاب شد',
    Done: 'انجام شد',
    Daily: 'روزانه',
    Selected: 'انتخاب‌شده',
    Connect: 'اتصال',
    Server: 'سرور',
    Availability: 'دسترسی',
    Actions: 'عملیات',
    'No matching servers': 'سرور مطابقی پیدا نشد',
    'local feed': 'اشتراک محلی',
    ' servers · ': ' سرور · ',
    ' servers': ' سرور',
    'Updating subscriptions': 'در حال به‌روزرسانی اشتراک‌ها',
    updated: 'به‌روزرسانی‌شده',
    failed: 'ناموفق',
    'Updated {0} of {1} subscriptions ': 'به‌روزرسانی {0} از {1} اشتراک ',
    'Updated {0}: {1} servers, {2} duplicates skipped': 'به‌روزرسانی {0}، تعداد سرورها {1}، تکراری‌های حذف‌شده {2}',
    'Imported {0} servers; skipped {1} duplicates and {2} invalid entries': '{0} سرور وارد شد. {1} مورد تکراری و {2} مورد نامعتبر کنار گذاشته شد.',
    'Updated {0} subscriptions; {1} failed': '{0} اشتراک به‌روزرسانی شد. {1} مورد ناموفق بود.',
};
function translate(label, ...values) {
    const local = typeof _ === 'function' ? _(label) : label;
    const lang = typeof document === 'undefined' ? '' : document.documentElement?.lang || '';
    const message = local === label &&
        /^fa(?:[-_]|$)/i.test(lang) &&
        Object.prototype.hasOwnProperty.call(persian, label)
        ? persian[label]
        : local;
    return values.length
        ? message.replace(/\{(\d+)\}/g, (token, index) => String(values[Number(index)] ?? token))
        : message;
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createComponents = createComponents;
function createComponents(element, translate) {
    function node(tag, attrs, children) {
        return element(tag, attrs || {}, children || []);
    }
    function text(tag, value, cls) {
        return node(tag, cls ? { class: cls } : {}, [
            value == null ? '' : String(value),
        ]);
    }
    function button(label, fn, cls, attrs) {
        return node('button', Object.assign({ class: 'cbi-button ' + (cls || ''), click: fn, type: 'button' }, attrs || {}), [translate(label)]);
    }
    function input(placeholder, value, type, attrs) {
        return node('input', Object.assign({
            class: 'vpn-input',
            placeholder: translate(placeholder),
            value: value || '',
            type: type || 'text',
        }, attrs || {}));
    }
    function select(options, value, attrs) {
        return node('select', Object.assign({ class: 'vpn-input', 'aria-label': translate('Select value') }, attrs || {}), options.map((option) => {
            const optionAttrs = {
                value: option[0],
            };
            if (option[0] === value) {
                optionAttrs.selected = true;
            }
            return node('option', optionAttrs, [option[1]]);
        }));
    }
    function field(label, control) {
        return node('label', { class: 'vpn-field' }, [
            text('span', translate(label)),
            control,
        ]);
    }
    function card(title, body, extra) {
        return node('section', { class: 'vpn-card' }, [
            node('div', { class: 'vpn-card-head' }, [
                text('h3', translate(title)),
                extra || '',
            ]),
            node('div', { class: 'vpn-card-body' }, body || []),
        ]);
    }
    function routingValue(value) {
        if (Array.isArray(value)) {
            return value
                .map((item) => {
                return typeof item === 'string' ? item : JSON.stringify(item);
            })
                .join(', ');
        }
        return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
    }
    function activeRoutingRule(rule, index, action, editor) {
        const target = rule.outboundTag ||
            (rule.balancerTag
                ? 'balancer: ' + rule.balancerTag
                : 'no outbound target');
        const fields = [
            ['Domains', rule.domain],
            [translate('IP ranges'), rule.ip],
            ['Ports', rule.port],
            ['Network', rule.network],
            ['Protocols', rule.protocol],
            ['Inbound', rule.inboundTag],
            ['Source', rule.source],
            ['Users', rule.user],
            ['Attributes', rule.attrs],
        ].filter((entry) => {
            return entry[1] != null && routingValue(entry[1]) !== '';
        });
        return node('section', { class: 'vpn-active-rule' }, [
            node('div', { class: 'vpn-active-rule-head' }, [
                node('strong', {}, [
                    translate('Rule ') + (index + 1),
                    rule.protected ? ' · Protected' : '',
                ]),
                node('div', { class: 'vpn-active-rule-tools' }, [
                    text('span', '→ ' + target, 'vpn-active-rule-target'),
                    action || '',
                ]),
            ]),
            fields.length
                ? node('div', { class: 'vpn-active-rule-matches' }, fields.map((entry) => {
                    return text('span', entry[0] + ': ' + routingValue(entry[1]), 'vpn-active-rule-match');
                }))
                : text('p', translate('Matches all traffic'), 'vpn-muted'),
            editor || '',
        ]);
    }
    function navigation(names, active, selectTab) {
        return node('nav', { class: 'vpn-tabs', 'aria-label': translate('Vasle sections') }, names.map((name, index) => button(name, () => selectTab(name), active === name ? 'vpn-tab-active' : '', {
            'aria-current': active === name ? 'page' : 'false',
            keydown(event) {
                if (event.altKey ||
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey)
                    return;
                const direction = getComputedStyle(event.currentTarget)
                    .direction === 'rtl'
                    ? -1
                    : 1;
                let next;
                switch (event.key) {
                    case 'Home':
                        next = 0;
                        break;
                    case 'End':
                        next = names.length - 1;
                        break;
                    case 'ArrowLeft':
                        next = index - direction;
                        break;
                    case 'ArrowRight':
                        next = index + direction;
                        break;
                    default:
                        return;
                }
                event.preventDefault();
                selectTab(names[(next + names.length) % names.length]);
            },
        })));
    }
    return {
        navigation,
        node,
        text,
        button,
        input,
        select,
        field,
        card,
        routingValue,
        activeRoutingRule,
    };
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.visibleServers = visibleServers;
function visibleServers(servers, filters) {
    const query = filters.search.trim().toLowerCase();
    return servers
        .filter((server) => {
        if (filters.subscription &&
            filters.subscription !== server.subscription_id)
            return false;
        if (filters.favorites === 'only' && !server.favorite)
            return false;
        return [server.name, server.address, server.protocol, server.network]
            .join(' ')
            .toLowerCase()
            .includes(query);
    })
        .sort((a, b) => {
        if (filters.sort === 'latency')
            return ((a.latency ?? Infinity) - (b.latency ?? Infinity) ||
                a.name.localeCompare(b.name));
        if (filters.sort === 'protocol')
            return (a.protocol.localeCompare(b.protocol) || a.name.localeCompare(b.name));
        return a.name.localeCompare(b.name);
    });
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApi = createApi;
/** Binds LuCI RPC calls using the Vasle method contracts. */
function createApi(rpc) {
    function call(method, ...params) {
        const invoke = rpc.declare({
            object: 'luci.vasle',
            method,
            params,
            expect: {},
        });
        return async (...args) => {
            const response = await invoke(...args);
            if (!response ||
                typeof response !== 'object' ||
                Array.isArray(response)) {
                throw new Error('Invalid RPC response for ' + method);
            }
            return response;
        };
    }
    return {
        status: call('status'),
        data: call('getData'),
        diagnostics: call('diagnostics'),
        logs: call('logs'),
        saveSubscription: call('saveSubscription', 'id', 'name', 'url', 'enabled'),
        deleteSubscription: call('deleteSubscription', 'id'),
        refreshSubscription: call('refreshSubscription', 'id'),
        refreshAll: call('refreshAll'),
        refreshProgress: call('refreshProgress', 'token'),
        cancelRefresh: call('cancelRefresh', 'token'),
        replaceServers: call('replaceServers', 'subscription_id', 'servers'),
        addManualServer: call('addManualServer', 'server'),
        setFavorite: call('setFavorite', 'id', 'favorite'),
        selectServer: call('selectServer', 'id'),
        saveXrayOptions: call('saveXrayOptions', 'options'),
        saveXrayRoutingRule: call('saveXrayRoutingRule', 'index', 'rule'),
        setProvider: call('setProvider', 'provider'),
        serviceAction: call('serviceAction', 'action'),
        setAutostart: call('setAutostart', 'enabled'),
        setProtection: call('setProtection', 'strict_dns', 'kill_switch', 'monitor', 'fallback'),
        setRouterProxy: call('setRouterProxy', 'enabled'),
        setPublicIp: call('setPublicIp', 'enabled'),
        setTunnelStats: call('setTunnelStats', 'enabled'),
        setPackageUpdates: call('setPackageUpdates', 'mode', 'prereleases'),
        packageChange: call('packageChange', 'action'),
        setAutoUpdate: call('setAutoUpdate', 'enabled', 'hours'),
        internetTest: call('internetTest'),
        testLatency: call('testLatency', 'id'),
        firefoxStatus: call('firefoxStatus'),
        firefoxLocations: call('firefoxLocations'),
        firefoxPower: call('firefoxPower', 'on'),
        firefoxSignIn: call('firefoxSignIn', 'email', 'password'),
        firefoxSignInStatus: call('firefoxSignInStatus', 'id'),
        firefoxSignInAnswer: call('firefoxSignInAnswer', 'id', 'value'),
        firefoxSelectLocation: call('firefoxSelectLocation', 'country'),
    };
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createActions = createActions;
function createActions(api, ui, { text, button, node }, notify, translate, profile) {
    function assertRpcSuccess(result) {
        if (result &&
            typeof result === 'object' &&
            'result' in result &&
            result.result === false &&
            !('error' in result && result.error))
            throw new Error(translate('Operation failed'));
        if (result &&
            typeof result === 'object' &&
            'error' in result &&
            result.error) {
            throw new Error(String(result.error));
        }
    }
    async function waitForRefresh(job) {
        assertRpcSuccess(job);
        const token = job.token;
        if (!token)
            throw new Error(translate('Subscription update did not start'));
        let progress = await api.refreshProgress(token);
        assertRpcSuccess(progress);
        if (progress.running) {
            const label = text('span', translate('Updating subscriptions… '));
            const cancel = button('Cancel', async () => {
                try {
                    assertRpcSuccess(await api.cancelRefresh(token));
                    label.textContent = translate('Update cancelled');
                }
                catch {
                    notify(translate('Could not cancel update'), 'error');
                }
            });
            const notice = node('div', {}, [label, cancel]);
            ui.addNotification(null, notice, 'info');
            try {
                while (progress.running) {
                    label.textContent = translate('Updated {0} of {1} subscriptions ', progress.results.length, progress.total);
                    await new Promise((resolve) => window.setTimeout(resolve, 1500));
                    progress = await api.refreshProgress(token);
                    assertRpcSuccess(progress);
                }
            }
            finally {
                notice.remove();
            }
        }
        if (!Array.isArray(progress.results))
            throw new Error(translate('Update status unavailable'));
        return progress;
    }
    async function refreshOne(id) {
        const progress = await waitForRefresh(await api.refreshSubscription(id));
        if (progress.cancelled)
            return null;
        const result = progress.results[0];
        assertRpcSuccess(result);
        if (!result?.count)
            throw new Error(translate('No servers imported'));
        return {
            count: result.count,
            duplicates: result.duplicates || 0,
            errors: result.invalid || 0,
        };
    }
    function validSubscriptionId(id) {
        return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
    }
    function newSubscriptionId() {
        return ('sub-' +
            Date.now().toString(36) +
            '-' +
            Math.random().toString(36).slice(2, 10));
    }
    function changePackage(action) {
        const prompt = action === 'update-online'
            ? 'Install the newest compatible signed Vasle release from GitHub? LuCI may reload.'
            : action === 'update'
                ? 'Install the staged Vasle update?'
                : 'Install the staged older Vasle package?';
        if (action !== 'check-update' && !confirm(translate(prompt)))
            return;
        return api
            .packageChange(action)
            .then((result) => {
            assertRpcSuccess(result);
            notify(translate('Request accepted. Settings will show the result.'));
        })
            .catch((error) => notify(error.message || translate('Operation failed'), 'error'));
    }
    async function saveFeed(self, id, name, url, raw) {
        const requestedId = id || newSubscriptionId();
        if (!name)
            return notify(translate('Enter a subscription name'), 'error');
        if (!id && !url && !raw)
            return notify(translate('Enter a subscription URL or paste a feed'), 'error');
        if (!validSubscriptionId(requestedId))
            return notify(translate('Invalid subscription ID'), 'error');
        try {
            const parsed = raw ? profile.parseSubscription(raw) : null;
            if (parsed && !parsed.servers.length)
                throw new Error(translate('No servers imported'));
            const saved = await api.saveSubscription(requestedId, name, url, true);
            assertRpcSuccess(saved);
            if (saved.result !== true)
                throw new Error(translate('The router could not save this subscription'));
            const savedId = saved.id ?? requestedId;
            if (!validSubscriptionId(savedId) || savedId !== requestedId)
                throw new Error(translate('The router returned an invalid subscription ID'));
            let result;
            if (parsed) {
                const updated = await api.replaceServers(savedId, parsed.servers);
                assertRpcSuccess(updated);
                if (updated.result !== true)
                    throw new Error(translate('Subscription import failed'));
                result = {
                    count: parsed.servers.length,
                    duplicates: parsed.duplicates,
                    errors: parsed.errors.length,
                };
            }
            else {
                result = await refreshOne(savedId);
            }
            if (result) {
                self.editSubscription = null;
                self.subscriptionDraft = { name: '', url: '', feed: '' };
                notify(translate('Imported {0} servers; skipped {1} duplicates and {2} invalid entries', result.count, result.duplicates, result.errors), 'info');
            }
            await self.refreshAll();
        }
        catch (error) {
            notify(error instanceof Error
                ? error.message
                : translate('Subscription import failed'), 'error');
        }
    }
    function failure(error, fallback = 'Operation failed') {
        notify(error instanceof Error && error.message
            ? error.message
            : translate(fallback), 'error');
    }
    async function diagnose(self, kind) {
        try {
            if (kind === 'internet') {
                const result = await api.internetTest();
                assertRpcSuccess(result);
                notify(result.detail +
                    ' (' +
                    result.http_status +
                    ', ' +
                    result.seconds +
                    ' s)', result.ok ? 'info' : 'error');
                return;
            }
            if (kind === 'logs') {
                const logs = await api.logs();
                assertRpcSuccess(logs);
                self.logResult = logs;
            }
            else {
                const checks = await api.diagnostics();
                assertRpcSuccess(checks);
                self.diagnosticResult = checks;
            }
            self.draw();
        }
        catch (error) {
            failure(error, kind === 'logs' ? 'Could not load service logs' : 'Operation failed');
        }
    }
    async function updateFeeds(self) {
        try {
            const result = await waitForRefresh(await api.refreshAll());
            if (!result.cancelled) {
                const failures = result.results.filter((item) => item.error || item.result === false).length;
                notify(translate('Updated {0} subscriptions; {1} failed', result.results.length - failures, failures), failures ? 'error' : 'info');
            }
            await self.refreshAll();
        }
        catch (error) {
            failure(error, 'Subscription update failed');
        }
    }
    async function signIn(self, email, password) {
        try {
            const result = await api.firefoxSignIn(email, password);
            assertRpcSuccess(result);
            self.signInId = result.id || result.signin_id || '';
            self.signInStatus = result;
            if (!self.signInId)
                notify(result.message || translate('Sign-in request submitted'), 'info');
            await self.refreshAll();
        }
        catch (error) {
            failure(error, 'Sign-in failed');
        }
    }
    async function saveRouting(self, change) {
        const rule = 'rule' in change;
        try {
            const result = await (rule
                ? api.saveXrayRoutingRule(change.index, change.rule)
                : api.saveXrayOptions(change));
            assertRpcSuccess(result);
            if (rule)
                self.xrayRoutingRuleDraft = null;
            else
                self.xrayOptionsDraft = null;
            const message = rule
                ? result.restarted
                    ? 'Xray rule saved; Xray restarted'
                    : 'Xray rule saved'
                : result.restarted
                    ? 'DNS and routing saved; Xray restarted'
                    : 'DNS and routing saved';
            notify(translate(message), 'info');
            await self.refreshAll();
        }
        catch (error) {
            failure(error, rule ? 'Could not save Xray rule' : 'Could not save Xray settings');
        }
    }
    async function testServers(self, servers, connect) {
        if (!servers.length)
            return notify(translate('No servers to test'), 'info');
        let next = 0, failed = 0;
        const replies = [];
        async function worker() {
            while (next < servers.length) {
                const server = servers[next++];
                try {
                    const result = await api.testLatency(server.id);
                    assertRpcSuccess(result);
                    if (typeof result.latency === 'number' &&
                        Number.isFinite(result.latency) &&
                        result.latency >= 0)
                        replies.push({ server, latency: result.latency });
                    else if (result.latency !== null)
                        failed++;
                }
                catch {
                    failed++;
                }
            }
        }
        await Promise.all(Array.from({ length: Math.min(3, servers.length) }, worker));
        if (failed)
            notify(translate('{0} of {1} latency tests failed', failed, servers.length), 'error');
        if (connect) {
            replies.sort((a, b) => a.latency - b.latency);
            if (replies.length)
                self.connectServer(replies[0].server);
            else if (!failed)
                notify(translate('No server responded to ping'), 'error');
            return;
        }
        try {
            await self.refreshAll();
            if (!failed)
                notify(translate('Tested ') + servers.length + translate(' servers'), 'info');
        }
        catch (error) {
            failure(error, 'Could not refresh server results');
        }
    }
    const handlers = {
        load() {
            return Promise.all([
                api.status().catch(() => {
                    return {};
                }),
                api.data().catch(() => {
                    return { subscriptions: [], servers: [] };
                }),
                api.firefoxStatus().catch(() => {
                    return { available: false };
                }),
                api.firefoxLocations().catch(() => {
                    return { locations: [] };
                }),
            ]);
        },
        refreshAll() {
            const self = this;
            return Promise.all([
                api.status(),
                api.data(),
                api.firefoxStatus(),
                api.firefoxLocations(),
            ]).then((v) => {
                self.status = v[0] || {};
                if (self.status.provider) {
                    self.statusWarning = undefined;
                    self.lastRefresh = new Date().toLocaleTimeString();
                }
                self.data = v[1] || self.data;
                self.firefox = v[2] || {};
                self.locations = v[3] || self.locations;
                return self.signInId
                    ? api
                        .firefoxSignInStatus(self.signInId)
                        .then((signin) => {
                        self.signInStatus = signin;
                        self.draw();
                    })
                        .catch(() => {
                        self.draw();
                    })
                    : self.draw();
            });
        },
        perform(promise, message) {
            const self = this;
            return promise
                .then((result) => {
                assertRpcSuccess(result);
                notify(message || translate('Done'), 'info');
                return self.refreshAll();
            })
                .catch((error) => {
                notify(error.message || translate('Operation failed'), 'error');
            });
        },
        switchProvider(provider) {
            if (provider !== 'direct' &&
                !confirm(translate('Switch the router’s LAN traffic to ') +
                    provider +
                    translate('? Current connections may briefly reset.'))) {
                return;
            }
            void this.perform(api.setProvider(provider), provider === 'direct'
                ? translate('Direct Internet selected')
                : provider + translate(' provider selected'));
        },
        updateSubscription(sub) {
            const self = this;
            void refreshOne(sub.id)
                .then((result) => {
                if (!result)
                    return self.refreshAll();
                notify(translate('Updated {0}: {1} servers, {2} duplicates skipped', sub.name, result.count, result.duplicates), 'info');
                return self.refreshAll();
            })
                .catch((error) => notify(error.message || translate('Subscription update failed'), 'error'));
        },
        connectServer(server) {
            const self = this;
            function connect() {
                return api
                    .selectServer(server.id)
                    .then((result) => {
                    assertRpcSuccess(result);
                    return (self.status.provider || 'direct') === 'xray'
                        ? { result: true }
                        : api.setProvider('xray');
                })
                    .then((result) => {
                    assertRpcSuccess(result);
                    notify(translate('Connected to ') + server.name, 'info');
                    return self.refreshAll();
                })
                    .catch((error) => {
                    notify(error.message || translate('Could not connect to server'), 'error');
                });
            }
            if ((this.status.provider || 'direct') !== 'xray' &&
                !confirm(translate('Connect the router’s LAN traffic to ') + server.name + '?')) {
                return;
            }
            void connect();
        },
    };
    return {
        handlers,
        waitForRefresh,
        testServers,
        signIn,
        saveRouting,
        updateFeeds,
        diagnose,
        saveFeed,
        changePackage,
        assertRpcSuccess,
    };
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createView = createView;
/** Builds the Vasle LuCI view with its loader-supplied dependencies. */
function createView({ translate, actions, visibleServers, view, ui, poll, profile, element, components, resource, api, }) {
    function firefoxLabel(fx) {
        if (!fx.available)
            return translate('Optional Arman VPN core not installed');
        return fx.running ? translate('Core running') : translate('Core stopped');
    }
    function providerLabel(status) {
        const job = status.refresh;
        const provider = status.provider || translate('Status unavailable');
        if (job)
            return `${provider} · ${translate('Updating subscriptions')} ${job.completed}/${job.total}`;
        const last = status.last_refresh;
        if (!last)
            return provider;
        const label = last.cancelled
            ? translate('Update cancelled')
            : translate('Last update');
        return `${provider} · ${label} · ${last.completed - last.failed}/${last.total} ${translate('updated')} · ${last.failed} ${translate('failed')}`;
    }
    const { navigation, node, text, button, input, select, field, card, routingValue, activeRoutingRule, } = components(element, translate);
    function packageSummary(s) {
        const info = s.app_release;
        const version = info?.version || '';
        const messages = {
            checking: translate('Checking GitHub…'),
            current: translate('No newer compatible release.'),
            unavailable: translate('No compatible release found for this channel.'),
            available: translate('Vasle {0} is available.', version),
            deferred: translate('Vasle {0} is available. Installation deferred until idle.', version),
            installing: translate('Installing Vasle {0}…', version),
            installed: translate('Installed Vasle {0}.', version),
            install_failed: translate('Update failed. Check dependencies, storage and the installed version.'),
            check_failed: translate('Could not check GitHub for updates.'),
        };
        const summary = [translate('Installed version: {0}', s.app_version || '—')];
        if (info?.status && messages[info.status])
            summary.push(messages[info.status]);
        if (info?.checked)
            summary.push(new Date(info.checked * 1000).toLocaleString());
        if (s.package_state === 'running' && !info?.status)
            summary.push(translate('Package change running'));
        if (s.package_state === 'failed' && !info?.status)
            summary.push(translate('Package change failed. Check the installed version.'));
        if (s.package_state === 'complete' && !info?.status)
            summary.push(translate('Package change completed'));
        return summary.join(' · ');
    }
    function notify(message, type) {
        ui.addNotification(null, text('p', message), type || 'info');
    }
    const { handlers, waitForRefresh, saveFeed, changePackage, assertRpcSuccess, testServers, signIn, saveRouting, updateFeeds, diagnose, } = actions(api, ui, components(element, translate), notify, translate, profile);
    const methods = {
        ...handlers,
        render(values) {
            if (!document.querySelector('link[data-vasle-style]')) {
                const style = node('link', {
                    rel: 'stylesheet',
                    href: resource('view/vasle.css'),
                    'data-vasle-style': '1',
                });
                document.head.appendChild(style);
            }
            if (values[0]?.provider)
                this.lastRefresh = new Date().toLocaleTimeString();
            else
                this.statusWarning = translate('Status unavailable');
            this.status = values[0] || {};
            this.data = values[1] || { subscriptions: [], servers: [] };
            this.firefox = values[2] || {};
            this.locations = values[3] || { locations: [] };
            this.tab = 'Overview';
            this.editSubscription = null;
            this.root = node('div', { class: 'vasle' });
            this.draw();
            const self = this;
            if (this.status.refresh) {
                void api
                    .refreshProgress('')
                    .then(async (job) => {
                    assertRpcSuccess(job);
                    if (job.token)
                        await waitForRefresh(job);
                    await self.refreshAll();
                })
                    .catch(() => notify(translate('Could not resume subscription progress'), 'error'));
            }
            poll.add(() => {
                return self.refreshStatus();
            }, 8);
            return this.root;
        },
        refreshStatus() {
            const self = this;
            return api
                .status()
                .then((status) => {
                if (!status?.provider)
                    throw new Error(translate('Missing provider'));
                self.statusWarning = undefined;
                self.status = status;
                if (status.selected?.id)
                    self.data.selected_server = status.selected.id;
                self.lastRefresh = new Date().toLocaleTimeString();
                if (self.statusBadge)
                    self.statusBadge.textContent = providerLabel(status);
                if (self.tab === 'Settings' && self.packageProgress)
                    self.packageProgress.textContent = packageSummary(status);
                if (self.tab === 'Firefox VPN') {
                    const requestId = self.signInId;
                    return Promise.all([
                        api.firefoxStatus(),
                        api.firefoxLocations(),
                        self.signInId
                            ? api.firefoxSignInStatus(self.signInId)
                            : Promise.resolve(null),
                    ]).then((fx) => {
                        if (self.tab !== 'Firefox VPN' || self.signInId !== requestId)
                            return;
                        const changed = self.firefox?.available !== fx[0]?.available ||
                            self.firefox?.signed_in !== fx[0]?.signed_in ||
                            self.signInStatus?.step !== fx[2]?.step;
                        self.firefox = fx[0] || {};
                        self.locations = fx[1] || { locations: [] };
                        if (fx[2]) {
                            self.signInStatus = fx[2];
                        }
                        if (changed)
                            self.draw();
                        else if (self.firefoxStatusLine)
                            self.firefoxStatusLine.textContent = firefoxLabel(self.firefox);
                    });
                }
                if (self.tab === 'Overview') {
                    const panel = self.root?.querySelector?.('.vpn-content');
                    if (!panel)
                        self.draw();
                    else if (!panel.contains(document.activeElement))
                        panel.replaceWith(self.renderOverview());
                }
                return;
            })
                .catch(() => {
                self.statusWarning = self.lastRefresh
                    ? translate('Status unavailable. Last update ') + self.lastRefresh
                    : translate('Status unavailable');
                if (self.statusBadge)
                    self.statusBadge.textContent = self.statusWarning;
            });
        },
        draw() {
            const self = this;
            const nav = [
                'Overview',
                'Subscriptions',
                'Xray Servers',
                'Firefox VPN',
                'Settings',
                'Logs & Diagnostics',
            ];
            this.statusBadge = text('span', this.statusWarning || providerLabel(this.status), 'vpn-provider-pill');
            // LuCI themes apply navigation bar styles to every header element.
            const heading = node('div', { class: 'vpn-header' }, [
                node('div', {}, [
                    text('h2', 'Vasle'),
                    text('p', translate('Manage the router’s VPN providers and Xray servers'), 'vpn-muted'),
                ]),
                this.statusBadge,
            ]);
            const tabs = navigation(nav, self.tab, (name) => {
                self.tab = name;
                self.draw();
                self.root.querySelector('.vpn-tab-active')?.focus();
            });
            const panel = this.renderTab();
            while (this.root.firstChild) {
                this.root.removeChild(this.root.firstChild);
            }
            this.root.appendChild(heading);
            this.root.appendChild(tabs);
            this.root.appendChild(panel);
        },
        renderTab() {
            switch (this.tab) {
                case 'Subscriptions':
                    return this.renderSubscriptions();
                case 'Xray Servers':
                    return this.renderServers();
                case 'Firefox VPN':
                    return this.renderFirefox();
                case 'Settings':
                    return this.renderSettings();
                case 'Logs & Diagnostics':
                    return this.renderDiagnostics();
                default:
                    return this.renderOverview();
            }
        },
        renderOverview() {
            const self = this;
            const s = this.status || {};
            const selected = s.selected || {};
            const online = s.provider !== 'direct' &&
                (s.provider === 'xray'
                    ? !!(s.xray &&
                        s.xray.running &&
                        s.transparent_proxy &&
                        s.transparent_proxy.running)
                    : !!(s.firefox && s.firefox.running));
            const proxyState = s.transparent_proxy?.state ||
                (s.transparent_proxy?.running ? 'active' : 'inactive');
            const uptime = s.uptime_seconds
                ? Math.floor(s.uptime_seconds / 60) + ' min'
                : '—';
            const stats = s.traffic || {};
            const server = selected.name || translate('No server selected');
            const recent = s.health?.checked &&
                Math.abs(Date.now() / 1000 - s.health.checked) <= 150;
            const verified = recent && s.health?.verified;
            const degraded = online &&
                s.provider === 'xray' &&
                s.monitor &&
                recent &&
                s.health?.verified === false;
            const connection = node('div', { class: 'vpn-hero ' + (online && !degraded ? 'is-online' : '') }, [
                node('div', {}, [
                    text('div', degraded
                        ? translate('Check tunnel health')
                        : online
                            ? s.provider === 'firefox'
                                ? translate('Firefox VPN running')
                                : s.monitor && verified
                                    ? translate('Tunnel verified')
                                    : translate('Routing active')
                            : s.guard === 'armed'
                                ? translate('LAN protection armed')
                                : s.provider === 'direct'
                                    ? translate('Direct Internet')
                                    : translate('Not connected'), 'vpn-hero-status'),
                    text('div', s.provider === 'firefox'
                        ? s.firefox?.country || 'Firefox VPN'
                        : server, 'vpn-hero-server'),
                ]),
                text('span', uptime, 'vpn-uptime'),
            ]);
            const actions = node('div', { class: 'vpn-actions' }, [
                button('Connect Xray', () => {
                    self.switchProvider('xray');
                }, 'cbi-button-action'),
                button('Disconnect', () => {
                    self.switchProvider('direct');
                }, 'cbi-button-negative'),
                button('Restart Xray', () => {
                    void self.perform(api.serviceAction('restart'), translate('Xray restarted'));
                }),
            ]);
            const statusGrid = node('div', { class: 'vpn-stat-grid' }, [
                this.statCard('Provider', s.provider || 'direct'),
                this.statCard('Selected server', server),
                this.statCard('Public IP', s.public_ip || translate('Opt in from Settings')),
                this.statCard('Server latency', selected.latency != null
                    ? selected.latency + ' ms'
                    : translate('Not tested')),
                this.statCard('Xray service', s.xray?.running ? translate('Running') : translate('Stopped')),
                this.statCard('Transparent proxy', s.transparent_proxy?.running
                    ? translate('Running')
                    : translate('Stopped')),
                this.statCard('LAN protection', s.guard === 'armed'
                    ? translate('Armed')
                    : s.guard === 'inactive'
                        ? translate('Off')
                        : translate('Unknown')),
                this.statCard('Tunnel health', !s.monitor
                    ? translate('Disabled')
                    : s.provider !== 'xray'
                        ? translate('Idle')
                        : s.health?.checked
                            ? !recent
                                ? translate('Check overdue')
                                : s.health.status || translate('Unknown')
                            : translate('Waiting for first check')),
                this.statCard('WAN download', this.formatBytes(stats.download)),
                this.statCard('WAN upload', this.formatBytes(stats.upload)),
                ...(s.tunnel_stats
                    ? [
                        this.statCard('Tunnel download since Xray start', s.tunnel_traffic
                            ? this.formatBytes(s.tunnel_traffic.download)
                            : translate('Unavailable')),
                        this.statCard('Tunnel upload since Xray start', s.tunnel_traffic
                            ? this.formatBytes(s.tunnel_traffic.upload)
                            : translate('Unavailable')),
                    ]
                    : []),
            ]);
            const quick = card('Quick controls', [
                connection,
                actions,
                s.guard === 'armed' && proxyState !== 'active'
                    ? text('p', translate('LAN protection is still armed while routing is unavailable. Disconnect to release the rules and allow direct traffic.'), 'alert-message')
                    : '',
                proxyState === 'unhealthy'
                    ? text('p', translate('Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.'), 'alert-message')
                    : proxyState === 'transitioning'
                        ? text('p', translate('A Vasle networking operation is still in progress.'), 'alert-message')
                        : '',
                field('Connect automatically on router startup', select([
                    ['0', translate('Disabled')],
                    ['1', translate('Enabled')],
                ], s.autoconnect ? '1' : '0', {
                    change: (ev) => {
                        void self.perform(api.setAutostart(ev.target.value === '1'), translate('Startup connection setting saved'));
                    },
                })),
            ]);
            return node('main', { class: 'vpn-content' }, [
                quick,
                card('Router status', [statusGrid]),
            ]);
        },
        statCard(label, value) {
            return node('div', { class: 'vpn-stat' }, [
                text('span', translate(label), 'vpn-muted'),
                text('strong', value),
            ]);
        },
        formatBytes(value) {
            let n = Number(value || 0);
            const units = ['B', 'KB', 'MB', 'GB', 'TB'];
            let i = 0;
            while (n >= 1024 && i < units.length - 1) {
                n /= 1024;
                i++;
            }
            return n.toFixed(i ? 1 : 0) + ' ' + units[i];
        },
        renderSubscriptions() {
            const self = this;
            const subs = this.data.subscriptions || [];
            const draft = this.subscriptionDraft ||
                (this.subscriptionDraft = { name: '', url: '', feed: '' });
            const name = input('Subscription name', draft.name || (this.editSubscription ? this.editSubscription.name : ''), 'text', {
                input(ev) {
                    draft.name = ev.target.value;
                },
            });
            const url = input('HTTPS subscription URL (optional for pasted feeds)', draft.url ||
                (this.editSubscription ? this.editSubscription.url || '' : ''), 'text', {
                input(ev) {
                    draft.url = ev.target.value;
                },
            });
            const feed = node('textarea', {
                class: 'vpn-input vpn-textarea',
                placeholder: translate('Paste a Base64 subscription or vless:// / vmess:// links'),
                input(ev) {
                    draft.feed = ev.target.value;
                },
            });
            feed.value = draft.feed || '';
            const id = this.editSubscription ? this.editSubscription.id : '';
            const save = button(this.editSubscription
                ? 'Save changes and import feed'
                : 'Add subscription and import feed', () => saveFeed(self, id, name.value.trim(), url.value.trim(), feed.value.trim()), 'cbi-button-action');
            const list = subs.map((sub) => {
                return node('div', { class: 'vpn-list-row' }, [
                    node('div', {}, [
                        text('strong', sub.name),
                        text('small', (sub.server_count || 0) +
                            translate(' servers · ') +
                            (sub.has_url
                                ? translate('URL saved')
                                : translate('local feed')), 'vpn-muted'),
                    ]),
                    button('Edit', () => {
                        self.editSubscription = sub;
                        self.subscriptionDraft = {
                            name: sub.name,
                            url: sub.url || '',
                            feed: '',
                        };
                        self.draw();
                    }),
                    button('Update', () => {
                        self.updateSubscription(sub);
                    }),
                    button('Delete', () => {
                        if (confirm(translate('Delete this subscription and its servers?'))) {
                            void self.perform(api.deleteSubscription(sub.id), translate('Subscription deleted'));
                        }
                    }, 'cbi-button-negative'),
                ]);
            });
            return node('main', { class: 'vpn-content' }, [
                card('Add or edit a subscription', [
                    this.editSubscription
                        ? text('p', translate('Editing: ') + this.editSubscription.name, 'vpn-muted')
                        : '',
                    field('Name', name),
                    field('Subscription URL', url),
                    field('Feed contents', feed),
                    save,
                    this.editSubscription
                        ? button('Cancel editing', () => {
                            self.editSubscription = null;
                            self.subscriptionDraft = { name: '', url: '', feed: '' };
                            self.draw();
                        })
                        : '',
                ]),
                card('Saved subscriptions', list.length
                    ? list
                    : [
                        text('p', translate('No subscriptions yet. Add a URL or paste a feed above.'), 'vpn-muted'),
                    ], button('Update all online subscriptions', () => {
                    return updateFeeds(self);
                })),
            ]);
        },
        renderServers() {
            const self = this;
            const servers = (this.data.servers || []).slice();
            const filters = (this.serverFilters ?? (this.serverFilters = {
                search: '',
                sort: 'name',
                subscription: '',
                favorites: '',
            }));
            const subscriptions = this.data.subscriptions || [];
            if (!subscriptions.some((s) => s.id === filters.subscription))
                filters.subscription = '';
            const search = input('Name, protocol, address or transport', filters.search, 'search');
            const subscription = select([
                ['', translate('All subscriptions')],
                ...subscriptions.map((s) => [s.id, s.name]),
            ], filters.subscription, { 'aria-label': translate('Subscription') });
            const favorites = select([
                ['', translate('All servers')],
                ['only', translate('Favorites only')],
            ], filters.favorites, { 'aria-label': translate('Favorites') });
            const sort = select([
                ['name', translate('Name')],
                ['latency', translate('Latency')],
                ['protocol', translate('Protocol')],
            ], filters.sort, { 'aria-label': translate('Sort servers') });
            const visible = () => visibleServers(servers, filters);
            function filterRows() {
                const rows = visible();
                if (!rows.length)
                    return [
                        node('tr', {}, [
                            node('td', { colspan: 7 }, [translate('No matching servers')]),
                        ]),
                    ];
                return rows.map((server) => {
                    const selected = self.data.selected_server === server.id;
                    const sub = (self.data.subscriptions || []).find((item) => {
                        return item.id === server.subscription_id;
                    });
                    return node('tr', {}, [
                        node('td', {}, [
                            text('strong', server.name),
                            text('small', server.address + ':' + server.port, 'vpn-muted'),
                        ]),
                        text('td', (server.protocol || '').toUpperCase()),
                        text('td', sub ? sub.name : '—'),
                        text('td', server.network + ' · ' + server.security),
                        text('td', server.latency != null ? server.latency + ' ms' : '—'),
                        text('td', server.availability || translate('Unknown')),
                        node('td', { class: 'vpn-row-actions' }, [
                            button(selected ? 'Selected' : 'Connect', () => {
                                self.connectServer(server);
                            }, selected ? '' : 'cbi-button-action'),
                            button(server.favorite ? '★' : '☆', () => {
                                void self.perform(api.setFavorite(server.id, !server.favorite), translate('Favorite updated'));
                            }, '', {
                                'aria-label': translate('Favorite ') + server.name,
                                'aria-pressed': String(!!server.favorite),
                            }),
                            button('Test', () => {
                                void self.perform(api.testLatency(server.id), translate('Latency test finished'));
                            }),
                        ]),
                    ]);
                });
            }
            const table = node('div', { class: 'vpn-table-wrap' }, [
                node('table', { class: 'table vpn-table' }, [
                    node('thead', {}, [
                        node('tr', {}, [
                            'Server',
                            'Protocol',
                            'Subscription',
                            translate('Transport / security'),
                            translate('Latency'),
                            'Availability',
                            'Actions',
                        ].map((h) => {
                            return text('th', translate(h));
                        })),
                    ]),
                    node('tbody', {}, filterRows()),
                ]),
            ]);
            function update() {
                Object.assign(filters, {
                    search: search.value,
                    sort: sort.value,
                    subscription: subscription.value,
                    favorites: favorites.value,
                });
                const tbody = table.querySelector('tbody');
                if (!tbody) {
                    return;
                }
                while (tbody.firstChild) {
                    tbody.removeChild(tbody.firstChild);
                }
                filterRows().forEach((row) => {
                    tbody.appendChild(row);
                });
            }
            search.addEventListener('input', update);
            sort.addEventListener('change', update);
            subscription.addEventListener('change', update);
            favorites.addEventListener('change', update);
            const testAll = button('Ping visible servers', () => testServers(self, visible(), false));
            const fastest = button('Connect lowest ping in view', () => testServers(self, visible(), true));
            return node('main', { class: 'vpn-content' }, [
                card('Xray servers', [
                    node('div', { class: 'vpn-filters' }, [
                        field('Search', search),
                        field('Subscription', subscription),
                        field('Favorites', favorites),
                        field('Sort by', sort),
                    ]),
                    node('div', { class: 'vpn-actions' }, [testAll, fastest]),
                    table,
                ]),
                this.renderManualServerCard(),
            ]);
        },
        renderManualServerCard() {
            const self = this;
            const protocol = select([
                ['vless', 'VLESS'],
                ['vmess', 'VMess'],
            ], 'vless');
            const name = input('Name');
            const address = input('Server address');
            const port = input('Port', '443', 'number');
            const userId = input('UUID / ID');
            const network = select([
                ['tcp', 'TCP'],
                ['ws', 'WebSocket'],
                ['grpc', 'gRPC'],
                ['httpupgrade', 'HTTPUpgrade'],
                ['http', 'HTTP/2'],
            ], 'tcp');
            const security = select([
                ['tls', 'TLS'],
                ['reality', 'REALITY'],
                ['none', 'None'],
            ], 'tls');
            const serverName = input('TLS server name / SNI');
            const publicKey = input('REALITY public key (if used)');
            const flow = input('VLESS flow (optional)');
            const host = input('WebSocket host / authority (optional)');
            const path = input('Path (optional)', '/');
            const serviceName = input('gRPC service name (optional)');
            return card('Add a manual server or import a link', [
                field('Protocol', protocol),
                field('Name', name),
                field('Address', address),
                field('Port', port),
                field('UUID / ID', userId),
                field('Transport', network),
                field('Security', security),
                field('TLS server name', serverName),
                field('REALITY public key', publicKey),
                field('VLESS flow', flow),
                field('WebSocket host', host),
                field('Path', path),
                field('gRPC service name', serviceName),
                button('Add manual server', () => {
                    try {
                        const server = profile.normalizeManual({
                            protocol: protocol.value,
                            name: name.value,
                            address: address.value,
                            port: port.value,
                            userId: userId.value,
                            network: network.value,
                            security: security.value,
                            serverName: serverName.value,
                            publicKey: publicKey.value,
                            flow: flow.value,
                            host: host.value,
                            path: path.value,
                            serviceName: serviceName.value,
                        });
                        void self.perform(api.addManualServer(server), translate('Manual server saved'));
                    }
                    catch (error) {
                        notify(error instanceof Error ? error.message : String(error), 'error');
                    }
                }, 'cbi-button-action'),
                text('p', translate('Manual profiles stay on the router. Import subscription links from the Subscriptions page.'), 'vpn-muted'),
            ]);
        },
        renderFirefox() {
            const self = this;
            const fx = this.firefox || {};
            const locations = Array.isArray(this.locations.locations)
                ? this.locations.locations
                : [];
            const locationOptions = [
                ['fastest', translate('Fastest location')],
            ].concat(locations
                .map((x) => {
                return [
                    x.country_code || x.code || '',
                    (x.country_name || x.name || x.country_code || x.code || '') +
                        (x.city_name ? ' · ' + x.city_name : ''),
                ];
            })
                .filter((x) => {
                return x[0];
            }));
            const location = select(locationOptions, 'fastest');
            const email = input('Firefox Account email', '', 'email');
            const password = input('Firefox Account password', '', 'password', {
                autocomplete: 'new-password',
            });
            this.firefoxStatusLine = text('p', firefoxLabel(fx), 'vpn-status-line');
            const body = [
                this.firefoxStatusLine,
                text('p', fx.message ||
                    fx.error ||
                    translate('The Arman core provides the Firefox VPN proxy and account session.'), 'vpn-muted'),
            ];
            if (!fx.available) {
                body.push(text('p', translate('Install and configure the optional Arman VPN core separately before using Firefox VPN.'), 'vpn-muted'));
            }
            (fx.accounts || []).forEach((account) => {
                body.push(text('p', account.email + (account.status ? ' · ' + account.status : ''), 'vpn-muted'));
            });
            if (fx.available) {
                body.push(node('div', { class: 'vpn-actions' }, [
                    button('Connect Firefox VPN', () => {
                        self.switchProvider('firefox');
                    }, 'cbi-button-action'),
                    button('Disconnect Firefox VPN', () => {
                        void self.perform(api.firefoxPower(false), translate('Firefox VPN disconnected'));
                    }),
                ]));
            }
            body.push(field('Country / location', location));
            body.push(button('Select location', () => {
                void self.perform(api.firefoxSelectLocation(location.value), translate('Firefox VPN location updated'));
            }));
            body.push(text('p', translate('Firefox VPN integration is optional. The core runs a local SOCKS5 proxy on port 10810; this panel does not install it or expose it to WAN.'), 'vpn-muted'));
            if (fx.available && !fx.signed_in) {
                body.push(node('div', { class: 'vpn-form-grid' }, [
                    field('Firefox Account email', email),
                    field('Password', password),
                    button('Sign in', () => {
                        const secret = password.value;
                        password.value = '';
                        return signIn(self, email.value, secret);
                    }, 'cbi-button-action'),
                ]));
            }
            const signInId = this.signInId;
            if (this.signInStatus && signInId) {
                const answer = input(this.signInStatus.message || translate('Verification code'), '', 'text');
                body.push(card('Sign-in verification', [
                    text('p', this.signInStatus.message ||
                        this.signInStatus.step ||
                        translate('Complete the requested verification.')),
                    this.signInStatus.error
                        ? text('p', this.signInStatus.error, 'alert-message')
                        : '',
                    this.signInStatus.step &&
                        this.signInStatus.step !== 'done' &&
                        this.signInStatus.step !== 'failed'
                        ? field('Verification response', answer)
                        : '',
                    this.signInStatus.step &&
                        this.signInStatus.step !== 'done' &&
                        this.signInStatus.step !== 'failed'
                        ? button('Submit response', () => {
                            void self.perform(api.firefoxSignInAnswer(signInId, answer.value), translate('Verification response submitted'));
                        })
                        : '',
                ]));
                if (this.signInStatus.step === 'done' ||
                    this.signInStatus.step === 'failed' ||
                    this.signInStatus.step === 'cancelled') {
                    this.signInId = null;
                }
            }
            return node('main', { class: 'vpn-content' }, [card('Firefox VPN', body)]);
        },
        renderSettings() {
            const self = this;
            const s = this.status || {};
            const provider = select([
                ['direct', translate('Direct Internet')],
                ['xray', 'Xray'],
                ['firefox', 'Firefox VPN'],
            ], s.provider || 'direct');
            const auto = select([
                ['0', translate('Disabled')],
                ['1', translate('Enabled')],
            ], s.autoconnect ? '1' : '0');
            const toggle = (enabled) => select([
                ['0', translate('Disabled')],
                ['1', translate('Enabled')],
            ], enabled ? '1' : '0');
            const strictDns = toggle(s.strict_dns);
            const killSwitch = toggle(s.kill_switch);
            const monitor = toggle(s.monitor);
            const tunnelStats = toggle(s.tunnel_stats);
            const fallback = select([
                ['', translate('Restart only')],
                ...(this.data.servers || []).map((server) => [
                    server.id,
                    server.name,
                ]),
            ], s.fallback || '');
            const routerProxy = select([
                ['0', translate('Disabled')],
                ['1', translate('Enabled')],
            ], s.proxy_router ? '1' : '0');
            const publicIp = select([
                ['0', translate('Disabled')],
                ['1', translate('Enabled')],
            ], s.public_ip_enabled ? '1' : '0');
            const autoUpdate = select([
                ['0', translate('Disabled')],
                ['1', translate('Enabled')],
            ], s.auto_update ? '1' : '0');
            const updateHours = select([
                ['1', translate('Every hour')],
                ['3', translate('Every 3 hours')],
                ['6', translate('Every 6 hours')],
                ['12', translate('Every 12 hours')],
                ['24', translate('Daily')],
            ], String(s.refresh_hours || 6));
            const schedule = select([
                ['manual', translate('Manual only')],
                ['check', translate('Check daily')],
                ['install', translate('Install daily when disconnected')],
            ], s.app_updates || 'manual');
            const previews = toggle(s.app_prereleases);
            this.packageProgress = node('p', { 'aria-live': 'polite' }, [
                packageSummary(s),
            ]);
            return node('main', { class: 'vpn-content' }, [
                card('Vasle package', [
                    this.packageProgress,
                    field('Vasle updates', schedule),
                    field('Include GitHub prereleases', previews),
                    text('p', translate('Daily checks run at 04:37 router time. Installations require Direct mode and may reload LuCI. Xray and subscriptions are unchanged.'), 'vpn-muted'),
                    button('Save update settings', () => {
                        if (schedule.value === 'install' &&
                            !confirm(translate('Allow automatic installation of signed Vasle releases while disconnected?')))
                            return;
                        void self.perform(api.setPackageUpdates(schedule.value, previews.value === '1'), translate('Update settings saved'));
                    }),
                    button('Check for updates', () => changePackage('check-update')),
                    button('Update from GitHub', () => changePackage('update-online')),
                    button('Install staged update', () => changePackage('update')),
                    button('Roll back Vasle', () => changePackage('rollback')),
                ]),
                card('Provider and startup', [
                    field('Active provider', provider),
                    button('Apply provider', () => {
                        const value = provider.value;
                        if (value === 'direct' ||
                            value === 'xray' ||
                            value === 'firefox') {
                            self.switchProvider(value);
                        }
                    }, 'cbi-button-action'),
                    field('Connect provider on router startup', auto),
                    button('Save startup setting', () => {
                        void self.perform(api.setAutostart(auto.value === '1'), translate('Startup setting saved'));
                    }),
                    text('p', translate('Only one provider is active at a time. Selecting a provider changes the router’s LAN routing.'), 'vpn-muted'),
                ]),
                card('LAN protection and recovery', [
                    text('p', translate('Disconnect before changing these settings. Protection starts when Vasle activates routing and ends on explicit disconnect.'), 'vpn-muted'),
                    field('LAN kill switch', killSwitch),
                    text('p', translate('Blocks direct forwarding to public addresses from the configured LAN, including during Xray failures. Router traffic, private destinations and traffic before activation are outside its scope.'), 'vpn-muted'),
                    field('Strict LAN DNS', strictDns),
                    text('p', translate('Off: public DNS follows normal routing. Private DNS destinations, including most routers, use 1.1.1.1 through the proxy. On: Xray uses 1.1.1.1 through the proxy for all LAN DNS on port 53 and blocks fallback. Local names may stop resolving in either mode.'), 'vpn-muted'),
                    field('Monitor Xray and recover', monitor),
                    text('p', translate('Checks up to two HTTPS destinations through the proxy every minute. After three failed rounds Vasle tries the fallback or restarts Xray. Recovery attempts are five minutes apart.'), 'vpn-muted'),
                    field('Fallback server', fallback),
                    button('Save protection settings', () => {
                        void self.perform(api.setProtection(strictDns.value === '1', killSwitch.value === '1', monitor.value === '1', fallback.value), translate('Protection settings saved'));
                    }),
                ]),
                card('Tunnel traffic', [
                    field('Count Xray proxy traffic', tunnelStats),
                    text('p', translate('Change while disconnected. On the next connection, local processes can read Xray statistics on 127.0.0.1:19095. Counters reset when Xray restarts.'), 'vpn-muted'),
                    button('Save tunnel counters', () => self.perform(api.setTunnelStats(tunnelStats.value === '1'), translate('Tunnel counter setting saved'))),
                ]),
                card('Router traffic', [
                    field('Route router traffic through Xray', routerProxy),
                    button('Save & apply router traffic', () => {
                        void self.perform(api.setRouterProxy(routerProxy.value === '1'), translate('Router traffic setting saved.'));
                    }),
                    text('p', translate('Applies immediately when connected or at the next connection. Proxies outbound TCP and UDP from the router. Local traffic, DNS on port 53, and replies to incoming connections stay direct.'), 'vpn-muted'),
                ]),
                card('Public IP lookup', [
                    field('Display public IP', publicIp),
                    button('Save public IP setting', () => {
                        if (publicIp.value === '1' &&
                            !confirm(translate('This sends a request to checkip.amazonaws.com to read the router’s public IP. Continue?'))) {
                            return;
                        }
                        void self.perform(api.setPublicIp(publicIp.value === '1'), translate('Public IP setting saved'));
                    }),
                    text('p', translate('The lookup stays disabled until you enable it here.'), 'vpn-muted'),
                ]),
                card('Subscription update schedule', [
                    field('Refresh subscriptions automatically', autoUpdate),
                    field('Subscription refresh interval', updateHours),
                    button('Save subscription schedule', () => {
                        void self.perform(api.setAutoUpdate(autoUpdate.value === '1', Number(updateHours.value)), translate('Subscription schedule saved'));
                    }),
                    text('p', translate('When enabled, the router periodically downloads saved HTTPS subscription URLs. Local pasted feeds are not refreshed.'), 'vpn-muted'),
                ]),
                this.renderXrayOptions(),
            ]);
        },
        renderXrayOptions() {
            const self = this;
            const stored = this.data.xray_options || {
                dns: { mode: 'current', servers: [], queryStrategy: 'current' },
                routing: { domainStrategy: 'current', rules: [] },
            };
            const draft = this.xrayOptionsDraft ||
                (this.xrayOptionsDraft = {
                    dns: {
                        mode: stored.dns?.mode || 'current',
                        servers: Array.isArray(stored.dns?.servers)
                            ? stored.dns.servers.join('\n')
                            : '',
                        queryStrategy: stored.dns?.queryStrategy || 'current',
                    },
                    routing: {
                        domainStrategy: stored.routing?.domainStrategy || 'current',
                        rules: Array.isArray(stored.routing?.rules)
                            ? stored.routing.rules.map((rule) => ({ ...rule }))
                            : [],
                    },
                });
            let dnsServers;
            const dnsMode = select([
                ['current', translate('Keep current Xray DNS servers')],
                ['udp', translate('UDP DNS')],
                ['tcp', translate('TCP DNS')],
                ['tcp-local', translate('TCP DNS (direct/local)')],
                ['doh', translate('DNS over HTTPS (DoH)')],
                ['doh-local', translate('DoH (direct/local)')],
                ['doq-local', translate('DNS over QUIC (direct/local)')],
            ], draft.dns.mode, {
                change: (ev) => {
                    draft.dns.mode = ev.target.value;
                    if (dnsServers) {
                        dnsServers.disabled = ev.target.value === 'current';
                        dnsServers.placeholder =
                            ev.target.value.indexOf('doh') === 0
                                ? 'https://dns.google/dns-query'
                                : '1.1.1.1\n8.8.8.8';
                    }
                },
            });
            const dnsServerAttrs = {
                class: 'vpn-input vpn-textarea',
                rows: 4,
                placeholder: draft.dns.mode.indexOf('doh') === 0
                    ? 'https://dns.google/dns-query'
                    : '1.1.1.1\n8.8.8.8',
                input(ev) {
                    draft.dns.servers = ev.target.value;
                },
            };
            if (draft.dns.mode === 'current') {
                dnsServerAttrs.disabled = true;
            }
            dnsServers = node('textarea', dnsServerAttrs, [draft.dns.servers || '']);
            const queryStrategy = select([
                ['current', translate('Keep current strategy')],
                ['UseIP', translate('IPv4 and IPv6')],
                ['UseIPv4', translate('IPv4 only')],
                ['UseIPv6', translate('IPv6 only')],
                ['UseSystem', translate('Follow system gateways')],
            ], draft.dns.queryStrategy, {
                change: (ev) => {
                    draft.dns.queryStrategy = ev.target.value;
                },
            });
            const domainStrategy = select([
                ['current', translate('Keep current strategy')],
                ['AsIs', translate('Match domain names only')],
                ['IPIfNonMatch', translate('Resolve if no domain rule matches')],
                ['IPOnDemand', translate('Resolve when an IP rule is reached')],
            ], draft.routing.domainStrategy, {
                change: (ev) => {
                    draft.routing.domainStrategy = ev.target.value;
                },
            });
            const tags = this.data.outbound_tags || [];
            const activeRouting = this.data.active_routing || {
                domainStrategy: 'AsIs',
                rules: [],
            };
            const activeRules = Array.isArray(activeRouting.rules)
                ? activeRouting.rules
                : [];
            const activeRuleRows = activeRules.map((rule, index) => {
                const action = rule.editable && rule.baselineIndex != null
                    ? button('Edit', () => {
                        self.xrayRoutingRuleDraft = {
                            index: rule.baselineIndex ?? index,
                            domain: routingValue(rule.domain || []),
                            ip: routingValue(rule.ip || []),
                            port: routingValue(rule.port || ''),
                            network: routingValue(rule.network || ''),
                            protocol: routingValue(rule.protocol || []),
                            inboundTag: routingValue(rule.inboundTag || []),
                            outboundTag: rule.outboundTag || '',
                        };
                        self.draw();
                    }, 'cbi-button')
                    : text('span', rule.protected ? 'Protected' : 'Read-only', 'vpn-muted');
                const editor = self.xrayRoutingRuleDraft &&
                    self.xrayRoutingRuleDraft.index === rule.baselineIndex
                    ? self.renderXrayRoutingRuleEditor()
                    : null;
                return activeRoutingRule(rule, index, action, editor);
            });
            const ruleRows = draft.routing.rules.map((rule, index) => {
                let choices = tags.map((tag) => {
                    return [tag, tag];
                });
                if (rule.outboundTag && !tags.includes(rule.outboundTag)) {
                    choices.push([
                        rule.outboundTag,
                        rule.outboundTag + ' (not in current config)',
                    ]);
                }
                if (!choices.length) {
                    choices = [['', translate('No Xray outbounds found')]];
                }
                const action = select(choices, rule.outboundTag, {
                    change: (ev) => {
                        rule.outboundTag = ev.target.value;
                    },
                });
                const network = select([
                    ['', translate('Any network')],
                    ['tcp', 'TCP'],
                    ['udp', 'UDP'],
                    ['tcp,udp', translate('TCP and UDP')],
                ], rule.network || '', {
                    change: (ev) => {
                        rule.network = ev.target.value;
                    },
                });
                return node('section', { class: 'vpn-rule-row' }, [
                    node('div', { class: 'vpn-rule-title' }, [
                        text('strong', translate('Rule ') + (index + 1)),
                    ]),
                    field('Domains (comma-separated)', input('geosite:cn, domain:example.com', rule.domain || '', 'text', {
                        input: (ev) => {
                            rule.domain = ev.target.value;
                        },
                    })),
                    field('IPs / CIDRs (comma-separated)', input('geoip:ir, 192.0.2.0/24', rule.ip || '', 'text', {
                        input: (ev) => {
                            rule.ip = ev.target.value;
                        },
                    })),
                    field('Ports / ranges', input('80,443,1000-2000', rule.port || '', 'text', {
                        input: (ev) => {
                            rule.port = ev.target.value;
                        },
                    })),
                    field('Network', network),
                    field('Send matching traffic to', action),
                    node('div', { class: 'vpn-actions vpn-rule-actions' }, [
                        button('↑', () => {
                            if (index > 0) {
                                draft.routing.rules.splice(index, 1);
                                draft.routing.rules.splice(index - 1, 0, rule);
                                self.draw();
                            }
                        }, '', { title: translate('Move rule up'), disabled: index === 0 }),
                        button('↓', () => {
                            if (index < draft.routing.rules.length - 1) {
                                draft.routing.rules.splice(index, 1);
                                draft.routing.rules.splice(index + 1, 0, rule);
                                self.draw();
                            }
                        }, '', {
                            title: translate('Move rule down'),
                            disabled: index === draft.routing.rules.length - 1,
                        }),
                        button('Remove', () => {
                            draft.routing.rules.splice(index, 1);
                            self.draw();
                        }, 'cbi-button-negative'),
                    ]),
                ]);
            });
            const save = button('Apply DNS and routing settings', () => {
                if (self.status.xray?.running &&
                    !confirm(translate('Applying these settings restarts Xray. VPN connections may briefly drop. Continue?'))) {
                    return;
                }
                const options = {
                    dns: {
                        mode: dnsMode.value,
                        servers: dnsServers.value,
                        queryStrategy: queryStrategy.value,
                    },
                    routing: {
                        domainStrategy: domainStrategy.value,
                        rules: draft.routing.rules,
                    },
                };
                return saveRouting(self, options);
            }, 'cbi-button-action');
            const reset = button('Restore existing Xray DNS and routing', () => {
                if (self.status.xray?.running &&
                    !confirm(translate('Restoring the original Xray DNS and routing restarts Xray. Continue?'))) {
                    return;
                }
                const options = {
                    dns: { mode: 'current', servers: '', queryStrategy: 'current' },
                    routing: {
                        domainStrategy: 'current',
                        rules: [],
                        restoreBaseline: true,
                    },
                };
                self.xrayOptionsDraft = null;
                void self.perform(api.saveXrayOptions(options), translate('Existing Xray DNS and routing restored'));
            });
            return card('Xray DNS and routing', [
                text('p', translate('Enter one DNS server per line. UDP/TCP and DoQ accept an IP or hostname with an optional port; DoH requires an HTTPS URL. The direct/local modes bypass Xray routing and use the router’s WAN path.'), 'vpn-muted'),
                field('DNS transport', dnsMode),
                field('DNS servers', dnsServers),
                field('Address query strategy', queryStrategy),
                field('Domain matching strategy', domainStrategy),
                text('p', translate('Vasle rules are checked from top to bottom. Keep one or more match fields empty to match only the fields you enter. For domain-based IP matching, use IPIfNonMatch or IPOnDemand. DNS interception and private-network bypass rules remain protected.'), 'vpn-muted'),
                node('div', { class: 'vpn-rule-list' }, ruleRows.length
                    ? ruleRows
                    : [text('p', translate('No additional Vasle rules.'), 'vpn-muted')]),
                node('section', { class: 'vpn-active-routing' }, [
                    text('h4', translate('Active Xray rules')),
                    text('p', translate('Rules are checked in order. Edit changes the selected existing rule and restarts Xray after validation. DNS interception and private-network bypass rules are protected.'), 'vpn-muted'),
                    text('p', translate('Domain strategy: ') +
                        (activeRouting.domainStrategy || 'AsIs'), 'vpn-muted'),
                    node('div', { class: 'vpn-active-rule-list' }, activeRules.length
                        ? activeRuleRows
                        : [
                            text('p', translate('No active Xray routing rules.'), 'vpn-muted'),
                        ]),
                ]),
                button('Add routing rule', () => {
                    const target = tags.includes('proxy') ? 'proxy' : tags[0] || '';
                    draft.routing.rules.push({
                        domain: '',
                        ip: '',
                        port: '',
                        network: '',
                        outboundTag: target,
                    });
                    self.draw();
                }),
                node('div', { class: 'vpn-actions' }, [save, reset]),
                text('p', translate('Supported DNS transports: UDP, TCP, DoH, and local DoQ. DNS-over-TLS is not exposed by this Xray DNS configuration. Use the installed Xray outbounds as routing targets.'), 'vpn-muted'),
            ]);
        },
        renderXrayRoutingRuleEditor() {
            const self = this;
            const draft = this.xrayRoutingRuleDraft;
            const tags = this.data.outbound_tags || [];
            if (!draft) {
                return node('div');
            }
            let choices = tags.map((tag) => {
                return [tag, tag];
            });
            if (draft.outboundTag && !tags.includes(draft.outboundTag)) {
                choices.push([
                    draft.outboundTag,
                    draft.outboundTag + ' (not in current config)',
                ]);
            }
            const outbound = select(choices, draft.outboundTag, {
                change: (ev) => {
                    draft.outboundTag = ev.target.value;
                },
            });
            const network = select([
                ['', translate('Any network')],
                ['tcp', 'TCP'],
                ['udp', 'UDP'],
                ['tcp,udp', translate('TCP and UDP')],
            ], draft.network, {
                change: (ev) => {
                    draft.network = ev.target.value;
                },
            });
            return node('div', { class: 'vpn-active-rule-editor' }, [
                text('p', translate('Edit this existing rule. Other Xray fields are kept as they are.'), 'vpn-muted'),
                field('Domains (comma-separated)', input('domain:example.com, regexp:.*\\.ir$', draft.domain, 'text', {
                    input: (ev) => {
                        draft.domain = ev.target.value;
                    },
                })),
                field('IPs / CIDRs (comma-separated)', input('geoip:ir, 192.0.2.0/24', draft.ip, 'text', {
                    input: (ev) => {
                        draft.ip = ev.target.value;
                    },
                })),
                field('Ports / ranges', input('80,443,1000-2000', draft.port, 'text', {
                    input: (ev) => {
                        draft.port = ev.target.value;
                    },
                })),
                field('Network', network),
                field('Protocols (comma-separated)', input('bittorrent', draft.protocol, 'text', {
                    input: (ev) => {
                        draft.protocol = ev.target.value;
                    },
                })),
                field('Inbound tags (comma-separated)', input('transparent', draft.inboundTag, 'text', {
                    input: (ev) => {
                        draft.inboundTag = ev.target.value;
                    },
                })),
                field('Send matching traffic to', outbound),
                node('div', { class: 'vpn-actions' }, [
                    button('Save rule', () => {
                        if (self.status.xray?.running &&
                            !confirm(translate('Saving this rule restarts Xray. VPN connections may briefly drop. Continue?'))) {
                            return;
                        }
                        const rule = {
                            domain: draft.domain,
                            ip: draft.ip,
                            port: draft.port,
                            network: draft.network,
                            protocol: draft.protocol,
                            inboundTag: draft.inboundTag,
                            outboundTag: draft.outboundTag,
                        };
                        return saveRouting(self, { index: draft.index, rule });
                    }, 'cbi-button-action'),
                    button('Cancel', () => {
                        self.xrayRoutingRuleDraft = null;
                        self.draw();
                    }),
                ]),
            ]);
        },
        renderDiagnostics() {
            const self = this;
            const diag = this.diagnosticResult || {};
            const logText = this.logResult && this.logResult.lines
                ? this.logResult.lines.join('\n')
                : '';
            return node('main', { class: 'vpn-content' }, [
                card('Service health and connectivity', [
                    button('Run DNS and service checks', () => {
                        return diagnose(self, 'checks');
                    }, 'cbi-button-action'),
                    button('Test internet connection', () => {
                        return diagnose(self, 'internet');
                    }),
                    diag.dns
                        ? text('p', translate('DNS: ') +
                            (diag.dns.ok ? 'OK' : 'Failed') +
                            ' · ' +
                            diag.dns.summary)
                        : text('p', translate('Run checks to inspect DNS, Xray, transparent proxy, and optional Firefox VPN.')),
                    diag.dns
                        ? node('div', { class: 'vpn-stat-grid' }, [
                            this.statCard('Xray service', diag.xray ? translate('Running') : translate('Stopped')),
                            this.statCard('Traffic interception', diag.transparent_proxy
                                ? translate('Active')
                                : translate('Inactive')),
                            this.statCard('Firefox VPN core', diag.firefox
                                ? translate('Running')
                                : translate('Stopped or unavailable')),
                        ])
                        : '',
                ]),
                card('Redacted service logs', [
                    button('Load logs', () => {
                        return diagnose(self, 'logs');
                    }),
                    button('Hide displayed logs', () => {
                        self.logResult = undefined;
                        self.draw();
                    }),
                    node('pre', { class: 'vpn-log' }, [
                        logText || translate('No logs loaded.'),
                    ]),
                ]),
                card('Support information', [
                    text('p', translate('Xray, transparent proxy, and Arman VPN log entries are redacted before display. Authentication tokens, subscription URLs, and UUIDs are hidden.')),
                ]),
            ]);
        },
    };
    return view.extend(methods);
}

return exports.createView({translate: exports.translate, actions: exports.createActions, visibleServers: exports.visibleServers, components: exports.createComponents, view, ui, poll, profile, element: E, resource: (name) => L.resource(name), api: exports.createApi(rpc)});
}
