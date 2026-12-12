import type { SiteCatalog, SiteProduct } from "./catalog";

/**
 * Storefront search: forgiving, but strict about what it calls a match.
 *
 * - Text is folded the way people type it: Arabic letter variants (أ إ آ ٱ → ا,
 *   ة → ه, ى ی → ي, ؤ → و, ئ → ي, گ ک → ك, چ → ج, پ → ب, ڤ → ف), no diacritics,
 *   Arabic-Indic digits, and units written together ("1 tb", "1T", "1 تيرا" → 1tb;
 *   "27 inch", 27″, "27 انج" → 27inch; "4 ميكا" → 4mp…).
 * - Every word of the search must match the product (a word may match the start
 *   of a longer word, its Arabic plural or "ال" form, a model code written with or
 *   without spaces and dashes, or a word with the same meaning in the other
 *   language — "لابتوب" finds "laptop", "هيكفيجن" finds Hikvision).
 * - Misspellings: a word nothing matches is compared with every word the
 *   catalogue uses and replaced by the closest ones (one letter wrong in short
 *   words, two in long ones). Numbers are never "corrected" (4060 is not 4070).
 * - A search typed on the wrong keyboard layout ("سشةسعىل" for "samsung") is
 *   read again on the other layout when nothing matches it as typed.
 * - When no product has every word, the closest products (all words but one)
 *   are offered, and the page says so.
 */

/* ── Folding ─────────────────────────────────────────────────────────────── */

const AR = "\\u0621-\\u064a";
/** Not followed by a letter or digit (JavaScript's \b only knows Latin letters). */
const END = `(?![a-z0-9${AR}])`;

/** Letters and digits as they are compared: lower case, one form per letter. */
export function fold(s: string): string {
  return s
    .replace(/[\u2066-\u2069\u200e\u200f\u202a-\u202e\u200b-\u200d\ufeff]/g, "")
    .replace(/[‐-―−]/g, "-")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[ىی]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[کگ]/g, "ك")
    .replace(/چ/g, "ج")
    .replace(/پ/g, "ب")
    .replace(/ڤ/g, "ف")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[،؛؟٬]/g, " ");
}

/** Unit words, joined to their number. Order matters: longer forms first. */
const UNITS: [RegExp, string][] = [
  [/wi\s*-?\s*fi/g, "wifi"],
  [new RegExp(`(?:واي\\s*فاي|وايفاي)${END}`, "g"), "wifi"],
  [/m\.2(?![0-9])/g, "m2"],
  [new RegExp(`(\\d)\\s*(?:"|″|”|''|inch(?:es)?|انش|انج|اينش|بوصه)${END}`, "g"), "$1inch"],
  [/(\d)in(?![a-z0-9])/g, "$1inch"],
  [new RegExp(`(\\d)\\s*(?:gb|giga(?:byte)?|gigabytes|جيجا\\s*بايت|جيجابايت|كيكابايت|جيكابايت|غيغابايت|جيجا|جيكا|كيكا|غيغا|كيك)${END}`, "g"), "$1gb"],
  [new RegExp(`(\\d)\\s*(?:tb|tera(?:byte)?|تيرا\\s*بايت|تيرابايت|تيرا|تيرة)${END}`, "g"), "$1tb"],
  [new RegExp(`(\\d)\\s*(?:mb|ميكابايت|ميجابايت|ميغابايت)${END}`, "g"), "$1mb"],
  [new RegExp(`(\\d)\\s*(?:mp|megapixels?|ميكا\\s*بكسل|ميجا\\s*بكسل|ميغا\\s*بكسل|ميكابكسل|ميجابكسل|ميغابكسل|ميكا|ميجا|ميغا)${END}`, "g"), "$1mp"],
  [new RegExp(`(\\d)\\s*(?:mah|ملي\\s*امبير|مللي\\s*امبير)${END}`, "g"), "$1mah"],
  [new RegExp(`(\\d)\\s*(ghz|mhz)${END}`, "g"), "$1$2"],
  [new RegExp(`(\\d)\\s*(?:hz|هيرتز|هرتز)${END}`, "g"), "$1hz"],
  [new RegExp(`(\\d)\\s*(kva|va)${END}`, "g"), "$1$2"],
  [new RegExp(`(\\d)\\s*(?:w|watts?|واط|وات)${END}`, "g"), "$1w"],
  [new RegExp(`(\\d)\\s*(?:v|volts?|فولت)${END}`, "g"), "$1v"],
  [new RegExp(`(\\d)\\s*(?:mm|ملم|مم)${END}`, "g"), "$1mm"],
  [new RegExp(`(\\d)\\s*(?:cm|سم)${END}`, "g"), "$1cm"],
  [new RegExp(`(\\d)\\s*(?:m|meters?|metres?|متر|مترات|امتار)${END}`, "g"), "$1m"],
  [new RegExp(`(\\d)\\s*-?\\s*(?:ch|channels?|قناه|قنوات)${END}`, "g"), "$1ch"],
  [new RegExp(`(\\d)\\s*-?\\s*(?:ports?|منفذ|منافذ|بورت)${END}`, "g"), "$1port"],
  [/(\d)g(?![a-z0-9])/g, "$1gb"],
  [/(\d)t(?![a-z0-9])/g, "$1tb"],
  [/(\d)\s+k(?![a-z0-9])/g, "$1k"],
  /* "ps 5", "rtx 4060", "i 7", "wifi 6", "ddr 5" → one word. */
  [/(^|[^a-z0-9])(ps|rtx|gtx|rx|i|wifi|ddr|lpddr|gen|usb|m|x|g)\s+(\d)/g, "$1$2$3"],
];

/** Folded text with units joined and Arabic kept apart from Latin letters and digits. */
export function normText(s: string): string {
  let t = fold(s)
    .replace(new RegExp(`([${AR}])([a-z0-9])`, "g"), "$1 $2")
    .replace(new RegExp(`([a-z0-9])([${AR}])`, "g"), "$1 $2");
  for (const [re, to] of UNITS) t = t.replace(re, to);
  return t;
}

const TOKEN = new RegExp(`[a-z0-9${AR}]+(?:\\.[0-9][a-z0-9]*)*`, "g");

export function tokens(normalized: string): string[] {
  return normalized.match(TOKEN) ?? [];
}

/** Letters and digits only: how model codes are compared ("DS-2CD 1043" = "ds2cd1043"). */
export function compact(normalized: string): string {
  return normalized.replace(new RegExp(`[^a-z0-9${AR}]+`, "g"), "");
}

const HAS_AR = new RegExp(`[${AR}]`);
const DIGIT = /[0-9]/;

/** Light Arabic stem: the article in front, a plural or ة/ا at the end ("الكاميرات" → "كامير"). */
export function stem(w: string): string {
  if (!HAS_AR.test(w)) return w;
  let s = w;
  const pre = /^(?:وال|بال|كال|فال|لل|ال)/.exec(s);
  if (pre && s.length - pre[0].length >= 3) s = s.slice(pre[0].length);
  if (s.length >= 5 && /(?:ات|ون|ين|يه)$/.test(s)) s = s.slice(0, -2);
  else if (s.length >= 4 && /[هاي]$/.test(s)) s = s.slice(0, -1);
  return s;
}

/* ── Words that mean the same thing ──────────────────────────────────────── */

/**
 * Each line is one meaning, in the ways people type it (Iraqi spellings
 * included). Brand lines put the catalogue's spelling first.
 */
const SYNONYMS: string[][] = [
  // product kinds
  ["laptop", "laptops", "notebook", "لابتوب", "لاب توب", "لابتوبات", "حاسبه محموله", "حاسوب محمول", "لاب"],
  ["computer", "pc", "desktop", "حاسبه", "حاسبات", "كمبيوتر", "كومبيوتر", "حاسوب", "ديسكتوب", "بي سي"],
  ["all in one", "aio", "الكل في واحد"],
  ["mouse", "mice", "ماوس", "ماوسات", "فاره", "فاره حاسبه"],
  ["keyboard", "keyboards", "كيبورد", "كيبوردات", "كيبود", "لوحه مفاتيح"],
  ["headset", "headphone", "headphones", "earphone", "earphones", "earbuds", "buds", "سماعه", "سماعات", "هيدسيت", "هيدفون", "ايربودز", "سماعه راس", "سماعه اذن"],
  ["speaker", "speakers", "سبيكر", "سماعه خارجيه", "مكبر صوت", "مكبرات صوت", "سماعات"],
  ["microphone", "mic", "mics", "مايك", "مايكروفون", "ميكروفون", "مايكرفون"],
  ["webcam", "web cam", "ويب كام", "كاميرا ويب", "كامره ويب"],
  ["monitor", "monitors", "screen", "display", "شاشه", "شاشات", "مونيتر", "مونيتور", "شاشه حاسبه"],
  ["tv", "television", "تلفزيون", "تلفاز", "تي في", "شاشه تلفزيون"],
  ["projector", "بروجكتر", "بروجيكتر", "داتا شو", "داتاشو", "عارض"],
  ["camera", "cameras", "cam", "كاميرا", "كامره", "كاميره", "كاميرات", "كامرات"],
  ["cctv", "surveillance", "مراقبه"],
  ["dash cam", "dashcam", "car camera", "داش كام", "كاميرا سياره", "كامره سياره", "كاميرا سيارات"],
  ["action camera", "gopro", "كاميرا اكشن", "جوبرو"],
  ["nvr", "dvr", "xvr", "recorder", "مسجل", "جهاز تسجيل", "ريكوردر", "دي في ار", "ان في ار"],
  ["router", "routers", "modem", "راوتر", "رواتر", "راوترات", "مودم"],
  ["switch", "switches", "سويج", "سويتش", "سويچ", "سويجات", "سويتشات", "هب"],
  ["hub", "hubs", "هب", "موزع"],
  ["access point", "اكسس بوينت", "اكسس", "نقطه وصول"],
  ["mesh", "ميش", "شبكه ميش"],
  ["poe", "بو اي", "بي او اي"],
  ["fiber", "fibre", "فايبر", "الياف", "الياف ضوئيه"],
  ["cable", "cables", "wire", "كيبل", "كيبلات", "كابل", "كابلات", "واير", "سلك", "اسلاك"],
  ["network cable", "lan cable", "ethernet", "كيبل شبكه", "كيبل انترنت", "واير شبكه"],
  ["type c", "typec", "usb c", "usbc", "تايب سي", "تايبسي"],
  ["lightning", "لايتننك", "لايتنينغ", "ايفون كيبل"],
  ["hdmi", "اتش دي ام اي", "اج دي ام اي"],
  ["charger", "chargers", "شاحن", "شواحن", "جارجر", "شارجر", "جاحن"],
  ["power bank", "powerbank", "باور بانك", "باوربانك", "شاحن متنقل", "شاحن محمول"],
  ["power station", "باور ستيشن", "محطه طاقه"],
  ["battery", "batteries", "بطاريه", "بطاريات", "بطريه", "بطري"],
  ["ups", "يو بي اس", "يوبي اس", "مزود طاقه احتياطي"],
  ["inverter", "انفرتر", "انفيرتر", "عاكسه", "عاكس"],
  ["solar", "سولار", "شمسي", "شمسيه", "طاقه شمسيه", "الواح شمسيه", "لوح شمسي"],
  ["stabilizer", "avr", "منظم", "منظم فولتيه", "ستابلايزر"],
  ["power strip", "extension", "مشترك", "مشتركات", "توصيله", "بلك"],
  ["printer", "printers", "طابعه", "طابعات", "برنتر", "برينتر"],
  ["ink", "toner", "cartridge", "حبر", "احبار", "تونر", "خرطوشه"],
  ["scanner", "سكانر", "ماسح", "ماسحه", "ماسح ضوئي"],
  ["barcode", "pos", "cashier", "باركود", "كاشير", "قارئ باركود"],
  ["hdd", "hard drive", "hard disk", "hard", "هارد", "هاردات", "قرص صلب", "هارد دسك", "هارديسك"],
  ["ssd", "اس اس دي", "اس اس دى"],
  ["external", "portable", "خارجي", "محمول"],
  ["flash", "flash drive", "usb drive", "فلاشه", "فلاش", "فلاشات", "فلاش ميموري"],
  ["memory card", "sd card", "micro sd", "microsd", "كارت ذاكره", "بطاقه ذاكره", "ميموري كارت", "ميموري"],
  ["ram", "memory", "رام", "رامات", "ذاكره", "ذواكر"],
  ["graphics card", "gpu", "vga", "geforce", "كارت شاشه", "كرت شاشه", "كروت شاشه", "بطاقه رسوميات"],
  ["processor", "cpu", "معالج", "معالجات", "بروسيسر", "بروسسر"],
  ["motherboard", "mainboard", "mobo", "مازربورد", "ماذربورد", "مذربورد", "بورد", "بورده", "لوحه ام"],
  ["power supply", "psu", "باور سبلاي", "باور سبلي", "مزود طاقه"],
  ["case", "chassis", "كيس", "كيسات", "صندوق حاسبه"],
  ["cooler", "cooling", "fan", "مبرده", "مبرد", "تبريد", "مروحه", "مراوح", "فان"],
  ["thermal paste", "معجون حراري", "معجون", "باسته"],
  ["chair", "كرسي", "كراسي", "كرسي كيمنك"],
  ["desk", "table", "ميز", "طاوله", "مكتب"],
  ["mouse pad", "mousepad", "ماوس باد", "ماوسباد", "قاعده ماوس"],
  ["bag", "backpack", "sleeve", "حقيبه", "حقائب", "جنطه", "جنطة", "شنطه", "حقيبه لابتوب"],
  ["stand", "holder", "mount", "ستاند", "حامل", "حوامل", "قاعده"],
  ["adapter", "converter", "dongle", "محول", "محولات", "ادابتر", "ادبتر", "وصله"],
  ["dock", "docking", "دوك", "قاعده توسعه"],
  ["gaming", "gamer", "كيمنك", "كيمنغ", "كيمينك", "كيمنج", "قيمنق", "جيمنج", "جيمنغ", "جيمينج", "العاب", "الالعاب"],
  ["game", "games", "video game", "لعبه", "لعبات", "العاب", "الالعاب"],
  ["playstation", "بلايستيشن", "بلاي ستيشن", "بليستيشن", "بلي ستيشن", "بلي"],
  ["ps5", "playstation 5", "بلي 5", "بلايستيشن 5", "بلي فايف"],
  ["ps4", "playstation 4", "بلي 4", "بلايستيشن 4"],
  ["xbox", "اكس بوكس", "اكسبوكس", "اكس بوكس سيريس"],
  ["nintendo", "switch 2", "نينتندو", "نينتيندو", "ننتندو"],
  ["controller", "gamepad", "joystick", "يد تحكم", "ايد تحكم", "جويستك", "جوستك", "جويستيك", "ذراع تحكم", "دراعه", "يده"],
  ["console", "consoles", "جهاز العاب", "اجهزه العاب", "كونسول"],
  ["vr", "virtual reality", "نظاره واقع افتراضي", "نظارات واقع افتراضي", "في ار"],
  ["watch", "smartwatch", "ساعه", "ساعات", "ساعه ذكيه", "سمارت واتش"],
  ["tracker", "airtag", "متتبع", "تراكر", "جهاز تتبع"],
  ["drone", "درون", "طائره مسيره"],
  ["lock", "smart lock", "قفل", "اقفال", "قفل ذكي", "كيلون"],
  ["doorbell", "intercom", "جرس", "جرس باب", "انتركم", "انتركوم"],
  ["fingerprint", "attendance", "بصمه", "جهاز بصمه", "بصمه دوام"],
  ["alarm", "انذار", "انذارات", "صافره"],
  ["fire", "smoke", "حريق", "دخان", "انذار حريق"],
  ["sensor", "sensors", "حساس", "حساسات", "سنسر", "مستشعر"],
  ["smart", "سمارت", "ذكي", "ذكيه"],
  ["light", "bulb", "lamp", "led", "مصباح", "ضوء", "لايت", "اضاءه", "ليد", "لمبه", "كلوب"],
  ["vacuum", "robot vacuum", "مكنسه", "مكنسه روبوت", "مكنسه ذكيه"],
  ["arduino", "اردوينو", "اردوينو اونو", "ارديونو"],
  ["raspberry pi", "raspberry", "راسبيري", "راسبيري باي"],
  ["esp32", "esp", "اي اس بي"],
  ["robot", "robotics", "روبوت", "روبوتات"],
  ["3d printer", "printer 3d", "طابعه ثلاثيه الابعاد", "طابعه ثري دي", "ثري دي"],
  ["filament", "فلمنت", "خيوط طباعه"],
  ["multimeter", "meter", "ملتيميتر", "افوميتر", "جهاز قياس"],
  ["tools", "tool kit", "عده", "عدد", "ادوات", "شنطه عده"],
  ["soldering", "لحام", "كاويه", "كاويه لحام"],
  ["tester", "فاحص", "جهاز فحص"],
  ["rack", "cabinet", "كابينه", "راك", "كابينات"],
  ["patch panel", "باتش بانل", "باتش"],
  ["wireless", "bluetooth", "لاسلكي", "وايرلس", "بلوتوث", "بلوتوت"],
  ["wired", "سلكي"],
  ["wifi", "واي فاي", "وايفاي"],
  ["windows", "ويندوز", "وندوز"],
  ["office", "اوفيس", "اوفس"],
  ["antivirus", "انتي فايروس", "مضاد فيروسات", "انتي فيروس"],
  ["satellite", "receiver", "ستلايت", "رسيفر", "ريسيفر", "دش"],
  ["iphone", "ايفون", "آيفون"],
  ["phone", "mobile", "موبايل", "هاتف", "تلفون", "جوال"],
  ["case cover", "cover", "كفر", "جراب", "غطاء"],
  ["screen protector", "شاشه حمايه", "لزقه شاشه", "حمايه شاشه"],
  ["tripod", "ترايبود", "حامل ثلاثي"],
  ["gimbal", "جمبل", "جيمبل", "مثبت"],
  ["ring light", "رنك لايت", "رينك لايت", "اضاءه دائريه"],
  ["drawing tablet", "pen tablet", "تابلت رسم", "لوحه رسم", "قلم رسم"],
  ["kvm", "كي في ام"],
  ["usb", "يو اس بي"],
  ["new", "جديد", "جديده"],
  ["original", "اصلي", "اوريجنال"],
  // brands
  ["hikvision", "هيكفيجن", "هيك فيجن", "هايك فيجن", "هايكفيجن", "هيكفيشن", "هيك فيشن", "هيكفيژن", "هيك"],
  ["hilook", "هايلوك", "هيلوك"],
  ["dahua", "داهوا", "دهوا", "داهو", "دهوه"],
  ["ezviz", "ايزفيز", "ايزي فيز", "ازفيز"],
  ["uniview", "يونيفيو", "يونفيو"],
  ["sunell", "سانيل", "سنيل"],
  ["tp-link", "tplink", "tp link", "تي بي لينك", "تيبي لينك", "تبلنك", "تي بي لنك"],
  ["tapo", "تابو"],
  ["mikrotik", "ميكروتك", "مايكروتك", "ميكروتيك", "مايكروتيك"],
  ["ubiquiti", "يوبيكويتي", "يوبكويتي"],
  ["unifi", "يونيفاي", "يوني فاي"],
  ["ruijie", "رويجي"],
  ["reyee", "ريي"],
  ["cudy", "كودي"],
  ["tenda", "تندا", "تيندا"],
  ["d-link", "dlink", "دي لينك"],
  ["huawei", "هواوي", "هواوى"],
  ["samsung", "سامسونج", "سامسونك", "سامسونغ", "سامسنج", "سامسون"],
  ["apple", "ابل", "آبل"],
  ["macbook", "ماك بوك", "ماكبوك", "ماك"],
  ["xiaomi", "شاومي", "شياومي", "شاوومي"],
  ["redmi", "ريدمي"],
  ["lenovo", "لينوفو", "لينوڤو", "لنوفو"],
  ["legion", "ليجن", "ليجيون"],
  ["thinkpad", "ثينك باد", "ثنك باد"],
  ["ideapad", "ايديا باد", "ايدياباد"],
  ["hp", "اتش بي", "اج بي", "اتشبي"],
  ["omen", "اومن"],
  ["victus", "فيكتس"],
  ["dell", "ديل"],
  ["alienware", "الين وير", "ايلين وير"],
  ["asus", "اسوس", "ايسوس", "ازوس"],
  ["rog", "روج"],
  ["tuf", "توف"],
  ["msi", "ام اس اي", "ام اس اى", "امسي"],
  ["acer", "ايسر", "اسير"],
  ["predator", "بريديتور"],
  ["nitro", "نايترو", "نيترو"],
  ["microsoft", "مايكروسوفت", "ميكروسوفت"],
  ["surface", "سيرفس", "سيرفيس"],
  ["intel", "انتل", "انتيل", "إنتل"],
  ["amd", "اي ام دي", "ايه ام دي"],
  ["ryzen", "رايزن", "رايزين"],
  ["radeon", "راديون"],
  ["nvidia", "انفيديا", "نفيديا"],
  ["rtx", "ار تي اكس"],
  ["logitech", "لوجيتك", "لوجيتيك", "لوجتك", "لوكيتك"],
  ["razer", "ريزر", "رايزر"],
  ["redragon", "ريدراغون", "ريد دراغون", "ريدراكون", "ريد دراكون", "ريدراجون"],
  ["hyperx", "هايبر اكس", "هايبراكس", "هايبر"],
  ["corsair", "كورسير", "كورسair", "كورسار"],
  ["steelseries", "ستيل سيريز", "ستيلسيريز"],
  ["bloody", "بلودي", "بلادي"],
  ["a4tech", "فورتك", "فور تك", "اي فور تك"],
  ["glorious", "كلوريس", "جلوريس"],
  ["gigabyte", "جيجابايت", "كيكابايت"],
  ["aorus", "اوروس"],
  ["asrock", "ازروك", "اسروك"],
  ["kingston", "كينجستون", "كنكستون", "كينكستون"],
  ["sandisk", "سانديسك", "سان ديسك"],
  ["adata", "اداتا", "ايداتا"],
  ["lexar", "ليكسار", "لكسار"],
  ["seagate", "سيجيت", "سيكيت", "سي جيت"],
  ["wd", "western digital", "ويسترن", "ويسترن ديجيتال", "دبليو دي"],
  ["canon", "كانون"],
  ["epson", "ابسون", "ايبسون"],
  ["brother", "براذر", "برذر"],
  ["xerox", "زيروكس"],
  ["sony", "سوني", "سونى"],
  ["lg", "ال جي", "الجي"],
  ["hisense", "هايسنس", "هيسنس"],
  ["tcl", "تي سي ال"],
  ["philips", "فيليبس", "فلبس"],
  ["benq", "بينكيو", "بنكيو"],
  ["aoc", "اي او سي"],
  ["baseus", "بيسوس", "باسيوس", "بيزوس"],
  ["anker", "انكر", "انكير"],
  ["ugreen", "يوكرين", "يوغرين", "يوجرين"],
  ["promate", "بروميت", "برومات"],
  ["belkin", "بيلكن", "بلكن"],
  ["unitek", "يونيتك", "يونتك"],
  ["porodo", "بورودو"],
  ["hoco", "هوكو"],
  ["jbl", "جي بي ال"],
  ["marshall", "مارشال"],
  ["anycubic", "انيكيوبك"],
  ["creality", "كرياليتي"],
  ["dji", "دي جي اي"],
  ["insta360", "انستا"],
  ["fantech", "فانتك", "فانتيك"],
  ["havit", "هافيت"],
  ["cooler master", "كولر ماستر", "كولرماستر"],
  ["deepcool", "ديب كول", "ديبكول"],
  ["nzxt", "ان زد اكس تي"],
  ["thermaltake", "ثيرمالتيك", "ثرمالتيك"],
  ["lian li", "ليان لي"],
  ["synology", "سينولوجي"],
  ["grandstream", "كراندستريم", "جراندستريم"],
  ["zkteco", "زد كي تيكو"],
  ["sonoff", "سونوف"],
  ["meta", "ميتا"],
  ["quest", "كويست"],
  ["google", "كوكل", "جوجل", "غوغل"],
  ["eufy", "يوفي"],
  ["capcom", "كابكوم"],
];

/** Wrong keyboard layout: the Latin key under each Arabic letter (standard Arabic 101). */
const AR_KEYS: Record<string, string> = {
  ض: "q", ص: "w", ث: "e", ق: "r", ف: "t", غ: "y", ع: "u", ه: "i", خ: "o", ح: "p", ج: "[", د: "]",
  ش: "a", س: "s", ي: "d", ب: "f", ل: "g", ا: "h", ت: "j", ن: "k", م: "l", ك: ";", ط: "'",
  ئ: "z", ء: "x", ؤ: "c", ر: "v", ى: "n", ة: "m", و: ",", ز: ".", ظ: "/", ذ: "`",
  أ: "h", إ: "y", آ: "n", "\u0650": "a", "\u064f": "j", "\u064d": "s", "\u064c": "r", "\u064e": "q", "\u064b": "w", "\u0651": "`", "\u0652": "x",
};
const LATIN_KEYS: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const [ar, key] of Object.entries(AR_KEYS)) if (!(key in out) && ar.length === 1 && !/[\u064b-\u0652]/.test(ar)) out[key] = ar;
  out.b = "لا";
  out.h = "ا";
  out.y = "غ";
  out.n = "ى";
  return out;
})();

/** The same keys read on the other layout ("سشةسعىل" → "samsung", "ؤشةثقش" → "camera"). */
export function swapLayout(raw: string): string | null {
  const lower = raw.toLowerCase();
  const arabic = (lower.match(new RegExp(`[\\u0600-\\u06ff]`, "g")) ?? []).length;
  const latin = (lower.match(/[a-z]/g) ?? []).length;
  if (arabic === 0 && latin === 0) return null;
  let out = "";
  if (arabic >= latin) {
    const s = lower.replace(/لا/g, "b");
    for (const ch of s) out += AR_KEYS[ch] ?? (/[؀-ۿ]/.test(ch) ? "" : ch);
    out = out.replace(/[[\]`;',./]/g, (c) => (c === " " ? " " : ""));
  } else {
    for (const ch of lower) out += LATIN_KEYS[ch] ?? ch;
  }
  out = out.trim();
  return out && out !== lower.trim() ? out : null;
}

/* ── Edit distance ───────────────────────────────────────────────────────── */

const ROWS = [new Int32Array(64), new Int32Array(64), new Int32Array(64)];

/** Optimal-string-alignment distance (swapped neighbours cost one), giving up past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (la === 0 || lb === 0) return Math.max(la, lb);
  if (lb >= 63 || la >= 63) return a === b ? 0 : max + 1;
  let [pp, p, c] = ROWS;
  for (let j = 0; j <= lb; j++) p[j] = j;
  for (let i = 1; i <= la; i++) {
    c[0] = i;
    let rowMin = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const bj = b.charCodeAt(j - 1);
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (ai === bj ? 0 : 1));
      if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === bj) v = Math.min(v, pp[j - 2] + 1);
      c[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [pp, p, c] = [p, c, pp];
  }
  return p[lb];
}

/** How many wrong letters a word may have: none up to 3 letters, 1 up to 6, then 2. */
function slack(w: string): number {
  if (DIGIT.test(w)) return 0;
  return w.length <= 3 ? 0 : w.length <= 6 ? 1 : 2;
}

/** A correction two letters away must at least start like the word typed. */
function closeEnough(w: string, v: string, d: number): boolean {
  return d <= 1 || w[0] === v[0];
}

/* ── Sounds-alike across scripts (last resort, brands only) ──────────────── */

const LATIN_SOUND: Record<string, string> = {
  b: "b", p: "b", f: "f", v: "f", c: "k", k: "k", q: "k", g: "k", j: "k", x: "k",
  s: "s", z: "s", t: "t", d: "t", l: "l", r: "r", m: "m", n: "n",
};
const ARABIC_SOUND: Record<string, string> = {
  ب: "b", ف: "f", ك: "k", ق: "k", ج: "k", غ: "k", خ: "k", س: "s", ص: "s", ز: "s", ذ: "s", ظ: "s", ث: "s", ش: "s",
  ت: "t", ط: "t", د: "t", ض: "t", ل: "l", ر: "r", م: "m", ن: "n",
};

/** Consonant outline ("logitech" → "lktk", "لوجيتك" → "lktk"), vowels and h/w/y dropped. */
export function soundOf(w: string): string {
  let out = "";
  const s = w.replace(/ch/g, "k").replace(/ph/g, "f").replace(/sh/g, "s").replace(/ck/g, "k");
  for (const ch of s) {
    const v = LATIN_SOUND[ch] ?? ARABIC_SOUND[ch] ?? "";
    if (v && out[out.length - 1] !== v) out += v;
  }
  return out;
}

/* ── The index ───────────────────────────────────────────────────────────── */

type Indexed = {
  p: SiteProduct;
  /** Every word (and its stem) with how much it counts: 5 brand/model/id … 2.5 section. */
  words: Map<string, number>;
  /** Letters and digits of the names and model, for codes typed without spaces or dashes. */
  flat: string;
  /** Normalised names, for phrases. */
  text: string;
  order: number;
};

type Synonym = { members: string[]; words: string[]; phrases: string[] };

type SearchIndex = {
  items: Indexed[];
  byId: Map<string, Indexed>;
  /** Every word the catalogue uses (and its stem) → how many products use it. */
  vocab: Map<string, number>;
  /** Words as written in the catalogue (no stems): what a corrected search may show. */
  written: Set<string>;
  /** Vocabulary words by first letter, for the misspelling scan. */
  vocabList: string[];
  syn: Synonym[];
  /** Folded single-word synonym → lines it belongs to. */
  synWord: Map<string, number[]>;
  /** Multi-word synonyms, longest first. */
  synPhrase: { phrase: string; group: number }[];
  /** Brand words → sound outline. */
  brandSounds: { word: string; sound: string }[];
  cache: Map<string, SearchResult>;
};

const INDEXES = new WeakMap<SiteCatalog, SearchIndex>();

function addTokens(map: Map<string, number>, words: string[], weight: number, written?: Set<string>) {
  for (const w of words) {
    if (!w) continue;
    written?.add(w);
    if ((map.get(w) ?? 0) < weight) map.set(w, weight);
    const s = stem(w);
    if (s !== w && (map.get(s) ?? 0) < weight * 0.95) map.set(s, weight * 0.95);
  }
}

function addWords(map: Map<string, number>, text: string, weight: number, written?: Set<string>) {
  addTokens(map, tokens(normText(text)), weight, written);
}

export function searchIndex(catalog: SiteCatalog): SearchIndex {
  const hit = INDEXES.get(catalog);
  if (hit) return hit;
  const vocab = new Map<string, number>();
  const written = new Set<string>();
  /* Section, type and kind names repeat across thousands of products: read each once. */
  const seen = new Map<string, string[]>();
  const words1 = (text: string) => {
    let w = seen.get(text);
    if (!w) seen.set(text, (w = tokens(normText(text))));
    return w;
  };
  const items: Indexed[] = catalog.products.map((p, order) => {
    const sub = catalog.subById.get(p.sub);
    const cat = catalog.catById.get(p.cat);
    const words = new Map<string, number>();
    const names = tokens(normText(`${p.nameEn} ${p.nameAr}`));
    /* The product number only as one word ("fz4597"): its digits alone would match other numbers. */
    const codes = tokens(normText(`${p.brand} ${p.model}`));
    addTokens(words, words1(`${cat?.ar ?? ""} ${cat?.en ?? ""}`), 2.5, written);
    addTokens(words, names, 3, written);
    addTokens(words, words1(`${sub?.ar ?? ""} ${sub?.en ?? ""}`), 3.5, written);
    addTokens(words, words1(`${p.kindAr} ${p.kindEn}`), 4, written);
    addTokens(words, codes, 5, written);
    for (const extra of [p.brand, p.model, p.id.replace("-", "")]) {
      const c = compact(fold(extra));
      if (c.length >= 3 && (words.get(c) ?? 0) < 5) words.set(c, 5);
    }
    for (const w of words.keys()) vocab.set(w, (vocab.get(w) ?? 0) + 1);
    return { p, words, flat: names.join("") + codes.join(""), text: ` ${names.join(" ")} ${codes.join(" ")} `, order };
  });

  const syn: Synonym[] = [];
  const synWord = new Map<string, number[]>();
  const synPhrase: { phrase: string; group: number }[] = [];
  SYNONYMS.forEach((line, g) => {
    const members = [...new Set(line.map((m) => tokens(normText(m)).join(" ")).filter(Boolean))];
    const words = members.filter((m) => !m.includes(" "));
    const phrases = members.filter((m) => m.includes(" "));
    syn.push({ members, words, phrases });
    for (const w of words) {
      for (const key of new Set([w, stem(w)])) synWord.set(key, [...(synWord.get(key) ?? []), g]);
    }
    for (const ph of phrases) synPhrase.push({ phrase: ph, group: g });
  });
  synPhrase.sort((a, b) => b.phrase.length - a.phrase.length);

  const brandSounds: { word: string; sound: string }[] = [];
  for (const b of catalog.brands) {
    const c = compact(normText(b));
    if (c.length >= 3 && !HAS_AR.test(c)) brandSounds.push({ word: c, sound: soundOf(c) });
  }

  const index: SearchIndex = {
    items,
    byId: new Map(items.map((x) => [x.p.id, x])),
    vocab,
    written,
    vocabList: [...vocab.keys()],
    syn,
    synWord,
    synPhrase,
    brandSounds,
    cache: new Map(),
  };
  INDEXES.set(catalog, index);
  return index;
}

/** Builds the index while the browser is idle, so the first letter typed answers at once. */
export function warmSearch(catalog: SiteCatalog) {
  if (INDEXES.has(catalog) || typeof window === "undefined") return;
  const run = () => searchIndex(catalog);
  const idle = (window as unknown as { requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(run, { timeout: 2500 });
  else window.setTimeout(run, 400);
}

/* ── Reading a search ────────────────────────────────────────────────────── */

const STOP = new Set(
  [
    "the", "a", "an", "and", "or", "for", "with", "of", "to", "on", "by", "from", "at", "price", "prices", "buy", "best",
    "cheap", "want", "need", "شي", "شيء", "في", "من", "الى", "على", "عن", "مع", "او", "و", "ب", "ل", "سعر", "اسعار",
    "بكم", "كم", "اريد", "اريد", "ابي", "ابغي", "عندكم", "يوجد", "هل", "شنو", "ممكن", "افضل", "رخيص", "ارخص", "نوع", "انواع",
  ].map((w) => fold(w)),
);

type Term = {
  /** As typed (normalised). */
  text: string;
  /** Vocabulary words that count as this word, with how well (1 = the word itself). */
  hits: Map<string, number>;
  /** Phrases (several words) that count as this word. */
  phrases: string[];
  /** The catalogue uses this word, or it is a word with a known meaning. */
  known: boolean;
  /** A word nothing in the catalogue resembles closely enough: matched by letters only. */
  loose: boolean;
  /** Single letters and filler words: they rank, they do not exclude. */
  soft: boolean;
  /** What the word was read as, when it was misspelt. */
  fix: string | null;
};

function prefixHits(index: SearchIndex, w: string, score: number, into: Map<string, number>) {
  const numeric = /^[0-9.]+$/.test(w);
  for (const v of index.vocabList) {
    if (v.length <= w.length || !v.startsWith(w)) continue;
    /* "16" may be "16gb" or "16inch", never "1600". */
    if (numeric && !/[a-zء-ي]/.test(v[w.length])) continue;
    if ((into.get(v) ?? 0) < score) into.set(v, score);
  }
}

/** Synonym lines a word belongs to; `guessed` when it only resembles a word of the line. */
function synonymLines(index: SearchIndex, w: string): { lines: number[]; guessed: string | null } {
  const out = new Set<number>(index.synWord.get(w) ?? []);
  for (const g of index.synWord.get(stem(w)) ?? []) out.add(g);
  let guessed: string | null = null;
  if (out.size === 0 && !DIGIT.test(w) && w.length >= 4 && !index.vocab.has(w)) {
    const k = slack(w);
    let best = k + 1;
    let found: number[] = [];
    for (const [key, groups] of index.synWord) {
      const d = editDistance(w, key, Math.min(k, best));
      if (d > k || !closeEnough(w, key, d)) continue;
      if (d < best) {
        best = d;
        found = [...groups];
      } else if (d === best) found.push(...groups);
    }
    if (best <= k) {
      for (const g of found) out.add(g);
      guessed = index.syn[found[0]].members[0];
    }
  }
  return { lines: [...out], guessed };
}

function readTerm(index: SearchIndex, raw: string, groups: number[]): Term {
  const w = raw;
  const s = stem(w);
  const hits = new Map<string, number>();
  const phrases: string[] = [];
  let fix: string | null = null;
  const soft = (w.length === 1 && !DIGIT.test(w)) || STOP.has(w);

  if (index.vocab.has(w)) hits.set(w, 1);
  if (s !== w && index.vocab.has(s)) hits.set(s, Math.max(hits.get(s) ?? 0, 0.95));
  if (w.length >= 2 || DIGIT.test(w)) prefixHits(index, w, w.length === 2 ? 0.7 : 0.85, hits);
  if (s !== w && s.length >= 3) prefixHits(index, s, 0.8, hits);

  const { lines, guessed } = groups.length ? { lines: groups, guessed: null } : synonymLines(index, w);
  for (const g of lines) {
    const line = index.syn[g];
    for (const m of line.words) {
      if (m === w) continue;
      if (index.vocab.has(m) && (hits.get(m) ?? 0) < 0.9) hits.set(m, 0.9);
      const ms = stem(m);
      if (ms !== m && index.vocab.has(ms) && (hits.get(ms) ?? 0) < 0.85) hits.set(ms, 0.85);
    }
    phrases.push(...line.phrases);
  }
  if (guessed) fix = guessed;

  const known = index.vocab.has(w) || index.vocab.has(s) || (lines.length > 0 && !guessed);
  /* A word the catalogue itself misspells now and then ("HIKVISON", "CABEL"): also its common spelling. */
  const own = index.vocab.get(w) ?? 0;
  if (own > 0 && own < 30 && w.length >= 5 && !DIGIT.test(w)) {
    for (const v of index.vocabList) {
      if (Math.abs(v.length - w.length) > 1 || v[0] !== w[0] || DIGIT.test(v)) continue;
      if ((index.vocab.get(v) ?? 0) < Math.max(10, own * 5)) continue;
      if (editDistance(w, v, 1) <= 1 && (hits.get(v) ?? 0) < 0.9) hits.set(v, 0.9);
    }
  }
  let loose = false;
  if (!known && hits.size === 0 && !soft) {
    /* Misspelt: the closest words the catalogue uses (only the closest tier). */
    const k = slack(w);
    if (k > 0) {
      let best = k + 1;
      let found: string[] = [];
      for (const v of index.vocabList) {
        if (Math.abs(v.length - w.length) > best || DIGIT.test(v)) continue;
        const d = editDistance(w, v, Math.min(k, best));
        if (d > k || !closeEnough(w, v, d)) continue;
        if (d < best) {
          best = d;
          found = [v];
        } else if (d === best) found.push(v);
      }
      /* Still typing: the start of a longer word with one letter wrong ("lojitec" → logitech). */
      if (best > k && w.length >= 5) {
        for (const v of index.vocabList) {
          if (v.length <= w.length || DIGIT.test(v) || v[0] !== w[0]) continue;
          if (editDistance(w, v.slice(0, w.length), 1) <= 1) found.push(v);
        }
        if (found.length) best = 1;
      }
      if (best <= k || found.length) {
        /* Many equally close words means the guess is weak: keep the most used few. */
        found.sort((a, b) => (index.vocab.get(b) ?? 0) - (index.vocab.get(a) ?? 0));
        found = found.slice(0, 4);
        for (const v of found) hits.set(v, best === 1 ? 0.7 : 0.55);
        fix = found.find((v) => index.written.has(v)) ?? found[0] ?? null;
      }
    }
    if (hits.size === 0 && HAS_AR.test(w) && w.length >= 3) {
      /* An Arabic spelling of a brand that has no line above ("كودي" → cudy). */
      const sound = soundOf(w);
      if (sound.length >= 3) {
        for (const b of index.brandSounds) {
          if (b.sound === sound || (sound.length >= 5 && editDistance(sound, b.sound, 1) <= 1)) {
            hits.set(b.word, 0.6);
            fix ??= b.word;
          }
        }
      }
    }
    loose = hits.size === 0;
  }
  return { text: w, hits, phrases, known, loose, soft, fix };
}

/** A word standing for a whole synonym line (from a phrase like "باور بانك"). */
function groupTerm(index: SearchIndex, g: number): Term {
  const line = index.syn[g];
  const hits = new Map<string, number>();
  for (const m of line.words) {
    if (index.vocab.has(m)) hits.set(m, Math.max(hits.get(m) ?? 0, 1));
    const ms = stem(m);
    if (ms !== m && index.vocab.has(ms) && (hits.get(ms) ?? 0) < 0.9) hits.set(ms, 0.9);
  }
  return { text: line.members[0], hits, phrases: line.phrases, known: true, loose: false, soft: false, fix: null };
}

function readQuery(index: SearchIndex, q: string): Term[] {
  /* "FZ-4597", "fz 4597", "fz4597" → the product number as it is indexed. */
  let t = ` ${tokens(normText(q)).join(" ")} `.replace(/ fz ?0*(\d{1,4}) /g, (_, d: string) => ` fz${d.padStart(3, "0")} `);
  /* Several words that mean one thing ("باور بانك", "tp link") become one word. */
  const groupsAt = new Map<string, number[]>();
  for (const { phrase, group } of index.synPhrase) {
    const at = t.indexOf(` ${phrase} `);
    if (at < 0) continue;
    const key = `zsyn${group}x`;
    t = `${t.slice(0, at)} ${key} ${t.slice(at + phrase.length + 2)}`;
    groupsAt.set(key, [group]);
  }
  let words = tokens(t);
  /* "hik vision" → "hikvision", "play station" → "playstation". */
  const joined: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const a = words[i];
    const b = words[i + 1];
    if (b && !a.startsWith("zsyn") && !b.startsWith("zsyn") && (index.vocab.get(a + b) ?? 0) >= 2 && (a + b).length >= 5) {
      joined.push(a + b);
      i++;
    } else joined.push(a);
  }
  words = joined;
  /* "rtx4060" → "rtx 4060" when the parts are words the catalogue uses and the whole is not. */
  words = words.flatMap((w) => {
    if (index.vocab.has(w) || w.startsWith("zsyn")) return [w];
    const parts = w.match(/[a-z]+|[0-9]+(?:\.[0-9]+)?[a-z]*/g);
    /* Never a bare number on its own ("rtx4070" is not "rtx" + any 4070). */
    if (parts && parts.length > 1 && parts.join("") === w && parts.every((x) => index.vocab.has(x) && !/^[0-9.]+$/.test(x))) return parts;
    return [w];
  });
  const meaningful = words.filter((w) => !STOP.has(w));
  const list = meaningful.length ? meaningful : words;
  /* One letter on its own (the first key pressed): every word that starts with it. */
  if (list.length === 1 && list[0].length === 1 && !groupsAt.has(list[0])) {
    const hits = new Map<string, number>();
    if (index.vocab.has(list[0])) hits.set(list[0], 1);
    prefixHits(index, list[0], 0.5, hits);
    return [{ text: list[0], hits, phrases: [], known: true, loose: false, soft: false, fix: null }];
  }
  return [...new Set(list)].map((w) => {
    const g = groupsAt.get(w);
    return g ? groupTerm(index, g[0]) : readTerm(index, w, []);
  });
}

/** How well one product answers one word (0 = not at all). */
function termScore(item: Indexed, term: Term): number {
  let best = 0;
  if (term.hits.size < item.words.size) {
    for (const [w, h] of term.hits) {
      const weight = item.words.get(w);
      if (weight && h * weight > best) best = h * weight;
    }
  } else {
    for (const [w, weight] of item.words) {
      const h = term.hits.get(w);
      if (h && h * weight > best) best = h * weight;
    }
  }
  if (best > 0) return best;
  for (const ph of term.phrases) {
    if (item.text.includes(` ${ph} `)) return 0.9 * 3;
    const c = ph.replace(/ /g, "");
    if (c.length >= 4 && item.flat.includes(c)) return 0.8 * 3;
  }
  /* A piece of a model code, or a word typed without its spaces. */
  const c = compact(term.text);
  if (c.length >= 3 && (DIGIT.test(c) || c.length >= 5) && item.flat.includes(c)) return 0.6 * 3;
  return 0;
}

/* ── Running a search ────────────────────────────────────────────────────── */

export type SearchMode =
  /** Every word matched as typed (or as a word with the same meaning). */
  | "exact"
  /** Some words were misspelt and read as the closest catalogue words. */
  | "fixed"
  /** Typed on the other keyboard layout. */
  | "layout"
  /** No product has every word: these have all but one. */
  | "partial"
  | "none";

export type SearchResult = {
  /** Matching products, best first. */
  products: SiteProduct[];
  score: Map<string, number>;
  mode: SearchMode;
  /** What the search was read as, when that differs from what was typed. */
  readAs: string | null;
  /** Words no shown product has (partial results). */
  missing: string[];
  /** Words to mark in product names. */
  marks: Set<string>;
  /** The words of the search as compared (for the header's suggestions). */
  terms: Term[];
};

const EMPTY: SearchResult = { products: [], score: new Map(), mode: "none", readAs: null, missing: [], marks: new Set(), terms: [] };

function score(index: SearchIndex, q: string, terms: Term[], allowPartial: boolean): Omit<SearchResult, "readAs" | "terms"> {
  const hard = terms.filter((t) => !t.soft);
  const need = hard.length ? hard : terms;
  const qFlat = compact(normText(q));
  const rows: { item: Indexed; s: number; got: number; miss: string[] }[] = [];
  for (const item of index.items) {
    let s = 0;
    let got = 0;
    const miss: string[] = [];
    for (const t of terms) {
      const v = termScore(item, t);
      if (v > 0) {
        s += v;
        if (need.includes(t)) got++;
      } else if (need.includes(t)) miss.push(t.text);
    }
    if (got === 0) continue;
    const model = compact(normText(item.p.model));
    if (qFlat.length >= 3 && model) {
      if (model === qFlat || item.p.id.toLowerCase().replace("-", "") === qFlat) s += 60;
      else if (model.startsWith(qFlat)) s += 25;
    }
    /* The words in the order typed, inside the name. */
    if (need.length > 1 && item.text.includes(` ${need.map((t) => t.text).join(" ")}`)) s += 8;
    if (item.p.flag === "out") s -= 3;
    rows.push({ item, s, got, miss });
  }
  const all = rows.filter((r) => r.got === need.length);
  let mode: SearchMode = all.length ? (terms.some((t) => t.fix) ? "fixed" : "exact") : "none";
  let pick = all;
  let missing: string[] = [];
  if (!all.length && allowPartial && need.length >= 2) {
    pick = rows.filter((r) => r.got >= need.length - 1);
    if (pick.length) {
      mode = "partial";
      const counts = new Map<string, number>();
      for (const r of pick) for (const m of r.miss) counts.set(m, (counts.get(m) ?? 0) + 1);
      missing = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 2);
    }
  }
  pick.sort((a, b) => b.s - a.s || a.item.order - b.item.order);
  const marks = new Set<string>();
  for (const t of terms) {
    if (t.soft) continue;
    marks.add(t.text);
    for (const [w, h] of t.hits) if (h >= 0.55 && w.length >= 2) marks.add(w);
  }
  return {
    products: pick.map((r) => r.item.p),
    score: new Map(pick.map((r) => [r.item.p.id, r.s])),
    mode,
    missing,
    marks,
  };
}

export function runSearch(catalog: SiteCatalog, q: string): SearchResult {
  const typed = q.trim();
  if (!typed) return EMPTY;
  const index = searchIndex(catalog);
  const cached = index.cache.get(typed);
  if (cached) return cached;
  const terms = readQuery(index, typed);
  if (!terms.length) return EMPTY;
  let result: SearchResult = { ...score(index, typed, terms, false), readAs: null, terms };
  if (result.mode === "fixed") {
    result.readAs = terms.map((t) => (t.fix && !t.soft ? t.fix : t.text)).join(" ");
  }
  const shaky = terms.filter((t) => !t.soft).every((t) => !t.known);
  if (result.products.length === 0 || shaky) {
    const other = swapLayout(typed);
    if (other) {
      const otherTerms = readQuery(index, other);
      const swapped = score(index, other, otherTerms, false);
      if (swapped.products.length && otherTerms.every((t) => t.soft || t.known)) {
        result = { ...swapped, mode: "layout", readAs: other, terms: otherTerms };
      }
    }
  }
  if (result.products.length === 0) {
    const partial = score(index, typed, terms, true);
    if (partial.products.length) result = { ...partial, readAs: null, terms };
  }
  if (index.cache.size > 60) index.cache.delete(index.cache.keys().next().value as string);
  index.cache.set(typed, result);
  return result;
}

/** Does a short label (brand, section, type) answer every word of the search? */
export function labelMatches(catalog: SiteCatalog, result: SearchResult, label: string): boolean {
  const need = result.terms.filter((t) => !t.soft);
  if (!need.length) return false;
  const words = new Map<string, number>();
  addWords(words, label, 1);
  const c = compact(normText(label));
  if (c.length >= 3) words.set(c, 1);
  const fake: Indexed = { p: catalog.products[0], words, flat: c, text: ` ${tokens(normText(label)).join(" ")} `, order: 0 };
  return need.every((t) => termScore(fake, t) > 0);
}

/** A name cut into pieces, with the pieces that answer the search marked. */
export function markParts(text: string, marks: Set<string>): { text: string; hit: boolean }[] {
  if (!marks.size) return [{ text, hit: false }];
  const out: { text: string; hit: boolean }[] = [];
  const re = /[\p{L}\p{N}][\p{L}\p{N}\p{M}.]*/gu;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const word = m[0];
    const at = m.index ?? 0;
    const norm = tokens(normText(word))[0] ?? "";
    const hit =
      norm.length > 0 &&
      [...marks].some(
        (k) =>
          norm === k ||
          stem(norm) === k ||
          (k.length >= 2 && norm.startsWith(k) && (!/^[0-9.]+$/.test(k) || /[a-z\u0621-\u064a]/.test(norm[k.length]))),
      );
    if (!hit) continue;
    if (at > last) out.push({ text: text.slice(last, at), hit: false });
    out.push({ text: word, hit: true });
    last = at + word.length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out.length ? out : [{ text, hit: false }];
}
