import type { SiteLocale, SiteProduct } from "./catalog";
import { normText } from "./search";

/**
 * Filters read from what a product's name says: resolution for cameras,
 * capacity for drives, screen size and refresh rate for monitors and laptops,
 * processor and graphics for laptops… Each filter belongs to the product types
 * where buyers choose by it, and the product list shows it only when enough of
 * the products on screen carry a value (see catalog.ts › buildListView).
 *
 * A value is never guessed: a product whose name does not say it simply has
 * no value for that filter.
 */

export type SpecDef = {
  /** Address-bar name (?res=4mp,8mp). */
  key: string;
  ar: string;
  en: string;
  /** Product types this filter applies to. */
  subs: readonly string[];
  read: (text: string, p: SiteProduct) => string[];
  /** Fixed list of values, in display order (otherwise values sort by their number). */
  values?: readonly { id: string; ar: string; en: string }[];
  /** Label of a numeric value ("16gb" → "16 GB"). */
  label?: (id: string, locale: SiteLocale) => string;
};

const CAMERAS = [
  "cam-ip", "cam-ptz", "cam-analog", "cam-battery", "cam-indoor", "cam-outdoor", "cam-fixed", "cam-kit", "cam-special",
  "doorbell", "dashcam", "camera", "webcam",
] as const;
const RECORDERS = ["rec", "nvr", "cam-kit"] as const;
const SWITCHES = ["sw-poe", "sw-ind", "sw-agg", "sw-desk", "patch", "hub", "extender"] as const;
const DRIVES = ["ssd", "hdd", "ext-ssd", "ext-hdd", "flash"] as const;
const SCREENS = ["mon-gaming", "mon-office", "mon-portable", "tv", "signage"] as const;
const LAPTOPS = ["lap-gaming", "lap-office", "aio", "pc-desktop", "handheld"] as const;
const WIFI = ["router", "mesh", "ap", "extender", "net-adapter", "bridge"] as const;
const INPUT = ["mouse", "kb", "combo", "headset", "speaker", "mic", "gamepad", "game-acc"] as const;
const CONNECTED = ["cable", "charger", "hub", "av", "powerbank", "net-cable"] as const;

const num = (s: string) => Number.parseFloat(s);
const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** All values of a pattern's first group, deduplicated. */
function all(text: string, re: RegExp, map: (m: RegExpExecArray) => string | null): string[] {
  const out = new Set<string>();
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  for (let m = g.exec(text); m; m = g.exec(text)) {
    const v = map(m);
    if (v) out.add(v);
  }
  return [...out];
}

function first(text: string, re: RegExp, map: (m: RegExpExecArray) => string | null): string[] {
  const m = re.exec(text);
  const v = m ? map(m) : null;
  return v ? [v] : [];
}

/** "512gb" / "1tb" / "1000gb" → the same id ("512gb", "1tb"). */
function capacity(n: number, unit: string): string | null {
  const gb = unit === "tb" ? n * 1000 : n;
  if (!(gb > 0) || gb > 200_000) return null;
  if (gb >= 1000 && Number.isInteger(gb / 1000)) return `${gb / 1000}tb`;
  if (gb >= 1000 && gb % 1024 === 0) return `${gb / 1024}tb`;
  return Number.isInteger(gb) ? `${gb}gb` : null;
}

function capacityLabel(id: string): string {
  const m = /^([0-9.]+)(gb|tb)$/.exec(id);
  return m ? `${m[1]} ${m[2].toUpperCase()}` : id;
}

/** Sort key of a value: its leading number, GB for capacities. */
export function valueOrder(id: string): number {
  const m = /^([0-9.]+)(tb)?/.exec(id);
  if (!m) return Number.POSITIVE_INFINITY;
  return num(m[1]) * (m[2] ? 1000 : 1);
}

const has = (text: string, re: RegExp) => re.test(text);
const word = (w: string) => new RegExp(`(?:^|[^a-z0-9])(?:${w})(?![a-z0-9])`);

export const SPEC_DEFS: readonly SpecDef[] = [
  {
    key: "res",
    ar: "دقة الكاميرا",
    en: "Camera resolution",
    subs: [...CAMERAS, "rec", "nvr"],
    read: (t) => {
      const mp = all(t, /(?:^|[^a-z0-9.])(\d{1,2}(?:\.\d)?)mp(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return n >= 1 && n <= 50 ? `${n}mp` : null;
      });
      if (mp.length) return [mp.sort((a, b) => valueOrder(b) - valueOrder(a))[0]];
      if (has(t, word("4k|8mp|uhd"))) return ["8mp"];
      if (has(t, word("1080p|full hd|fhd"))) return ["2mp"];
      return [];
    },
    label: (id) => id.toUpperCase(),
  },
  {
    key: "ch",
    ar: "عدد القنوات",
    en: "Channels",
    subs: RECORDERS,
    read: (t) =>
      first(t, /(?:^|[^a-z0-9])(\d{1,2})(?:ch|port)(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return [4, 8, 16, 32, 64, 10, 24, 36, 128].includes(n) ? `${n}ch` : null;
      }),
    label: (id, l) => (l === "ar" ? `${parseInt(id, 10)} قنوات` : `${parseInt(id, 10)} channels`),
  },
  {
    key: "ports",
    ar: "عدد المنافذ",
    en: "Ports",
    subs: SWITCHES,
    read: (t) =>
      first(t, /(?:^|[^a-z0-9])(\d{1,2})port(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return n >= 2 && n <= 64 ? `${n}p` : null;
      }),
    label: (id, l) => (l === "ar" ? `${parseInt(id, 10)} منافذ` : `${parseInt(id, 10)} ports`),
  },
  {
    key: "cap",
    ar: "السعة",
    en: "Capacity",
    subs: [...DRIVES, "ram", "nas"],
    read: (t, p) => {
      if (p.sub === "nas" && !has(t, /\d(?:tb)/)) return [];
      return first(t, /(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)(gb|tb)(?![a-z0-9/])/, (m) => capacity(num(m[1]), m[2]));
    },
    label: (id) => capacityLabel(id),
  },
  {
    key: "ddr",
    ar: "نوع الذاكرة",
    en: "Memory type",
    subs: ["ram", "mobo"],
    read: (t) => all(t, /(?:^|[^a-z0-9])(?:lp)?ddr([345])(?![0-9])/, (m) => `ddr${m[1]}`),
    values: [
      { id: "ddr3", ar: "DDR3", en: "DDR3" },
      { id: "ddr4", ar: "DDR4", en: "DDR4" },
      { id: "ddr5", ar: "DDR5", en: "DDR5" },
    ],
  },
  {
    key: "iface",
    ar: "نوع الاتصال",
    en: "Interface",
    subs: ["ssd"],
    read: (t) => {
      if (has(t, /nvme|pcie|m2(?![0-9])|gen\s?[345]/)) return ["nvme"];
      if (has(t, /sata|2\.5inch|2\.5"/)) return ["sata"];
      return [];
    },
    values: [
      { id: "nvme", ar: "NVMe M.2", en: "NVMe M.2" },
      { id: "sata", ar: "SATA", en: "SATA" },
    ],
  },
  {
    key: "size",
    ar: "حجم الشاشة",
    en: "Screen size",
    subs: [...SCREENS, ...LAPTOPS, "tablet", "bag", "stand", "mon-mount", "dashcam"],
    read: (t) =>
      first(t, /(?:^|[^a-z0-9.])(\d{1,3}(?:\.\d)?)inch(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return n >= 5 && n <= 120 ? String(n) : null;
      }),
    label: (id) => `${id}″`,
  },
  {
    key: "hz",
    ar: "معدل التحديث",
    en: "Refresh rate",
    subs: [...SCREENS, ...LAPTOPS],
    read: (t) =>
      first(t, /(?:^|[^a-z0-9.])(\d{2,3})hz(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return n >= 50 && n <= 600 ? `${n}hz` : null;
      }),
    label: (id) => `${parseInt(id, 10)}Hz`,
  },
  {
    key: "scr",
    ar: "دقة الشاشة",
    en: "Screen resolution",
    subs: [...SCREENS, ...LAPTOPS, "projector"],
    read: (t) => {
      if (has(t, word("8k"))) return ["8k"];
      if (has(t, word("4k|uhd|2160p|3840x2160|3840 x 2160"))) return ["4k"];
      if (has(t, word("2k|qhd|wqhd|1440p|2560x1440|2560 x 1440|2\\.5k|2\\.8k|3k|wqxga|qhd\\+"))) return ["2k"];
      if (has(t, word("fhd|full hd|1080p|1920x1080|1920 x 1080|wuxga|fhd\\+"))) return ["fhd"];
      if (has(t, word("hd|720p|1366x768"))) return ["hd"];
      return [];
    },
    values: [
      { id: "hd", ar: "HD", en: "HD" },
      { id: "fhd", ar: "Full HD", en: "Full HD" },
      { id: "2k", ar: "2K / QHD", en: "2K / QHD" },
      { id: "4k", ar: "4K", en: "4K" },
      { id: "8k", ar: "8K", en: "8K" },
    ],
  },
  {
    key: "cpu",
    ar: "المعالج",
    en: "Processor",
    subs: [...LAPTOPS, "cpu"],
    read: (t, p) => {
      let m = /core\s?ultra\s?([579])/.exec(t);
      if (m) return [`ultra${m[1]}`];
      m = /(?:^|[^a-z0-9])(?:core\s?|cor\s?)?i([3579])(?:[^0-9]|$|\d{4,5})/.exec(t);
      if (m) return [`i${m[1]}`];
      m = /(?:^|[^a-z0-9])core\s?([357])(?:[^0-9]|$)/.exec(t);
      if (m) return [`core${m[1]}`];
      m = /ryzen\s?(?:ai\s?)?(?:max\+?\s?)?(?:z1\s?|z2\s?)?([3579])(?![0-9]{2})/.exec(t);
      if (m) return [`ryzen${m[1]}`];
      if (/ryzen/.test(t)) return ["ryzen"];
      if (p.brand === "Apple" || /macbook|imac|mac mini/.test(t)) {
        m = /(?:^|[^a-z0-9])m([1-5])(?![0-9])/.exec(t);
        if (m) return [`m${m[1]}`];
      }
      if (/snapdragon/.test(t)) return ["snapdragon"];
      if (/celeron|pentium|(?:^|[^a-z0-9])n(?:100|200|4500|5100)(?![0-9])/.test(t)) return ["celeron"];
      return [];
    },
    values: [
      { id: "celeron", ar: "Intel Celeron / N", en: "Intel Celeron / N" },
      { id: "i3", ar: "Intel Core i3", en: "Intel Core i3" },
      { id: "i5", ar: "Intel Core i5", en: "Intel Core i5" },
      { id: "i7", ar: "Intel Core i7", en: "Intel Core i7" },
      { id: "i9", ar: "Intel Core i9", en: "Intel Core i9" },
      { id: "core3", ar: "Intel Core 3", en: "Intel Core 3" },
      { id: "core5", ar: "Intel Core 5", en: "Intel Core 5" },
      { id: "core7", ar: "Intel Core 7", en: "Intel Core 7" },
      { id: "ultra5", ar: "Intel Core Ultra 5", en: "Intel Core Ultra 5" },
      { id: "ultra7", ar: "Intel Core Ultra 7", en: "Intel Core Ultra 7" },
      { id: "ultra9", ar: "Intel Core Ultra 9", en: "Intel Core Ultra 9" },
      { id: "ryzen3", ar: "AMD Ryzen 3", en: "AMD Ryzen 3" },
      { id: "ryzen5", ar: "AMD Ryzen 5", en: "AMD Ryzen 5" },
      { id: "ryzen7", ar: "AMD Ryzen 7", en: "AMD Ryzen 7" },
      { id: "ryzen9", ar: "AMD Ryzen 9", en: "AMD Ryzen 9" },
      { id: "ryzen", ar: "AMD Ryzen", en: "AMD Ryzen" },
      { id: "m1", ar: "Apple M1", en: "Apple M1" },
      { id: "m2", ar: "Apple M2", en: "Apple M2" },
      { id: "m3", ar: "Apple M3", en: "Apple M3" },
      { id: "m4", ar: "Apple M4", en: "Apple M4" },
      { id: "m5", ar: "Apple M5", en: "Apple M5" },
      { id: "snapdragon", ar: "Snapdragon X", en: "Snapdragon X" },
    ],
  },
  {
    key: "gpu",
    ar: "كارت الشاشة",
    en: "Graphics",
    subs: [...LAPTOPS, "gpu"],
    read: (t) => {
      let m = /(?:^|[^a-z0-9])(rtx|gtx)\s?(\d{4})(?:\s?(ti|super))?(?![0-9])/.exec(t);
      if (m) return [`${m[1]}${m[2]}${m[3] ?? ""}`];
      m = /(?:^|[^a-z0-9])rx\s?(\d{4})(?:\s?(xtx|xt|gre))?(?![0-9])/.exec(t);
      if (m) return [`rx${m[1]}${m[2] ?? ""}`];
      m = /(?:^|[^a-z0-9])arc\s?([ab]\d{3})(?![0-9])/.exec(t);
      if (m) return [`arc${m[1]}`];
      if (/integrated|intel graphics|iris|uhd graphics|radeon graphics|intel arc graphics|(?:^|[^a-z0-9])arc graphics/.test(t)) {
        return ["integrated"];
      }
      return [];
    },
    label: (id, l) => {
      if (id === "integrated") return l === "ar" ? "مدمج" : "Integrated";
      const m = /^(rtx|gtx|rx|arc)([a-z]?\d+)(ti|super|xtx|xt|gre)?$/.exec(id);
      if (!m) return id.toUpperCase();
      const brand = m[1] === "rx" ? "RX" : m[1] === "arc" ? "Arc" : m[1].toUpperCase();
      return `${brand} ${m[2].toUpperCase()}${m[3] ? ` ${m[3] === "super" ? "Super" : m[3] === "ti" ? "Ti" : m[3].toUpperCase()}` : ""}`;
    },
  },
  {
    key: "ram",
    ar: "الذاكرة RAM",
    en: "Memory (RAM)",
    subs: LAPTOPS,
    read: (t) => {
      const m =
        /(?:^|[^a-z0-9.])(\d{1,3})gb\s?(?:(?:lp)?ddr\dx?\s?|unified\s?|\(\d+x\d+gb\)\s?)?(?:ram|memory)(?![a-z])/.exec(t) ??
        /(?:^|[^a-z0-9])(?:ram|memory)\s?:?\s?(\d{1,3})gb(?![a-z0-9])/.exec(t) ??
        /(?:^|[^a-z0-9.])(\d{1,3})gb\s?(?:lp)?ddr\dx?(?![a-z0-9])/.exec(t);
      const n = m ? num(m[1]) : 0;
      return [4, 8, 12, 16, 18, 24, 32, 36, 48, 64, 96, 128].includes(n) ? [`${n}gb`] : [];
    },
    label: (id) => capacityLabel(id),
  },
  {
    key: "ssd",
    ar: "التخزين",
    en: "Storage",
    subs: LAPTOPS,
    read: (t) => {
      const m =
        /(?:^|[^a-z0-9.])(\d+(?:\.\d)?)(gb|tb)\s?(?:(?:pcie|nvme|m2|gen\s?\d|g\d)\s?)*ssd/.exec(t) ??
        /ssd\s?:?\s?(\d+(?:\.\d)?)(gb|tb)(?![a-z0-9])/.exec(t);
      const id = m ? capacity(num(m[1]), m[2]) : null;
      return id && valueOrder(id) >= 64 ? [id] : [];
    },
    label: (id) => capacityLabel(id),
  },
  {
    key: "vram",
    ar: "ذاكرة كارت الشاشة",
    en: "Graphics memory",
    subs: ["gpu"],
    read: (t) =>
      first(t, /(?:^|[^a-z0-9.])(\d{1,2})gb(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return n >= 2 && n <= 48 ? `${n}gb` : null;
      }),
    label: (id) => capacityLabel(id),
  },
  {
    key: "wifi",
    ar: "معيار الواي فاي",
    en: "Wi-Fi standard",
    subs: WIFI,
    read: (t) => {
      if (/wifi7|(?:^|[^a-z0-9])be\d{3,5}(?![0-9])/.test(t)) return ["wifi7"];
      if (/wifi6e|(?:^|[^a-z0-9])axe\d{3,5}(?![0-9])/.test(t)) return ["wifi6e"];
      if (/wifi6|(?:^|[^a-z0-9])ax\d{3,5}(?![0-9])/.test(t)) return ["wifi6"];
      if (/wifi5|(?:^|[^a-z0-9])ac\d{3,4}(?![0-9])|802\.11ac/.test(t)) return ["wifi5"];
      if (/wifi4|(?:^|[^a-z0-9])n\d{3}(?![0-9])|802\.11n|300mbps|150mbps/.test(t)) return ["wifi4"];
      return [];
    },
    values: [
      { id: "wifi4", ar: "Wi-Fi 4 (N)", en: "Wi-Fi 4 (N)" },
      { id: "wifi5", ar: "Wi-Fi 5 (AC)", en: "Wi-Fi 5 (AC)" },
      { id: "wifi6", ar: "Wi-Fi 6 (AX)", en: "Wi-Fi 6 (AX)" },
      { id: "wifi6e", ar: "Wi-Fi 6E", en: "Wi-Fi 6E" },
      { id: "wifi7", ar: "Wi-Fi 7 (BE)", en: "Wi-Fi 7 (BE)" },
    ],
  },
  {
    key: "watt",
    ar: "القدرة",
    en: "Power",
    subs: ["charger", "psu", "ev", "pa-amp", "powerbank", "ups"],
    read: (t, p) =>
      first(t, /(?:^|[^a-z0-9.])(\d{2,4}(?:\.\d)?)w(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        if (p.sub === "ups" && n > 100) return null;
        return n >= 5 && n <= 3000 ? `${n}w` : null;
      }),
    label: (id) => `${parseFloat(id)}W`,
  },
  {
    key: "mah",
    ar: "سعة البطارية",
    en: "Battery capacity",
    subs: ["powerbank", "battery"],
    read: (t) =>
      first(t, /(?:^|[^a-z0-9.])(\d{3,6})mah?(?![a-z0-9])/, (m) => {
        const n = num(m[1]);
        return n >= 500 && n <= 100000 ? `${n}mah` : null;
      }),
    label: (id) => `${fmt(parseInt(id, 10))}mAh`,
  },
  {
    key: "va",
    ar: "قدرة الجهاز",
    en: "Rating",
    subs: ["ups", "avr", "solar"],
    read: (t) =>
      first(t, /(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)(kva|va|kw)(?![a-z0-9])/, (m) => {
        const n = Math.round(num(m[1]) * (m[2] === "va" ? 1 : 1000));
        return n >= 300 && n <= 100000 ? `${n}va` : null;
      }),
    label: (id) => {
      const n = parseInt(id, 10);
      return n >= 1000 && n % 100 === 0 ? `${n / 1000} kVA` : `${fmt(n)} VA`;
    },
  },
  {
    key: "conn",
    ar: "طريقة الاتصال",
    en: "Connection",
    subs: INPUT,
    read: (t) => {
      const out: string[] = [];
      if (/wireless|bluetooth|لاسلكي|بلوتوث|2\.4gb|2\.4ghz|tws|earbuds|airpods|(?:^|[^a-z])buds|lightspeed|hyperspeed/.test(t)) out.push("wireless");
      if (/(?:^|[^a-z])wired|(?:^|[^ا])سلكي|usb wired|wire mouse|(?:^|[^a-z])wire(?:[^a-z]|$)/.test(t)) out.push("wired");
      return out;
    },
    values: [
      { id: "wireless", ar: "لاسلكي / بلوتوث", en: "Wireless / Bluetooth" },
      { id: "wired", ar: "سلكي", en: "Wired" },
    ],
  },
  {
    key: "style",
    ar: "الشكل",
    en: "Style",
    subs: ["headset"],
    read: (t) => {
      if (/earbuds|(?:^|[^a-z])buds|tws|in-ear|airpods|ايربودز|اذن/.test(t)) return ["earbuds"];
      if (/headset|headphone|over-ear|on-ear|راس|راسيه/.test(t)) return ["headphones"];
      return [];
    },
    values: [
      { id: "earbuds", ar: "سماعات أذن", en: "Earbuds" },
      { id: "headphones", ar: "سماعات رأس", en: "Headphones" },
    ],
  },
  {
    key: "plat",
    ar: "المنصة",
    en: "Platform",
    subs: ["console", "videogame", "game-acc", "gamepad", "handheld"],
    read: (t) => {
      const out: string[] = [];
      if (/ps5|playstation\s?5|playstation portal/.test(t)) out.push("ps5");
      if (/ps4|playstation\s?4/.test(t)) out.push("ps4");
      if (/xbox/.test(t)) out.push("xbox");
      if (/nintendo|(?:^|[^a-z])switch\s?2|(?:^|[^a-z])switch oled/.test(t)) out.push("switch");
      if (/(?:^|[^a-z])pc(?:[^a-z]|$)|windows|steam/.test(t)) out.push("pc");
      return out;
    },
    values: [
      { id: "ps5", ar: "PlayStation 5", en: "PlayStation 5" },
      { id: "ps4", ar: "PlayStation 4", en: "PlayStation 4" },
      { id: "xbox", ar: "Xbox", en: "Xbox" },
      { id: "switch", ar: "Nintendo Switch", en: "Nintendo Switch" },
      { id: "pc", ar: "PC", en: "PC" },
    ],
  },
  {
    key: "ptype",
    ar: "نوع الطابعة",
    en: "Printer type",
    subs: ["printer"],
    read: (t) => {
      if (/laser|ليزر/.test(t)) return ["laser"];
      if (/ink\s?-?\s?tank|ecotank|inkbenefit|smart tank|(?:^|[^a-z])tank|خزان/.test(t)) return ["tank"];
      if (/inkjet|deskjet|ink advantage|pixma|حبر/.test(t)) return ["inkjet"];
      if (/thermal|حراري/.test(t)) return ["thermal"];
      return [];
    },
    values: [
      { id: "laser", ar: "ليزر", en: "Laser" },
      { id: "tank", ar: "خزان حبر", en: "Ink tank" },
      { id: "inkjet", ar: "نافث للحبر", en: "Inkjet" },
      { id: "thermal", ar: "حرارية", en: "Thermal" },
    ],
  },
  {
    key: "pcolor",
    ar: "ألوان الطباعة",
    en: "Print colour",
    subs: ["printer"],
    read: (t) => {
      if (/monochrome|(?:^|[^a-z])mono|black\s?(?:&|and)?\s?white|ابيض واسود|اسود وابيض/.test(t)) return ["mono"];
      if (/colou?r|ملون|ملونه|الوان/.test(t)) return ["color"];
      return [];
    },
    values: [
      { id: "color", ar: "ملونة", en: "Colour" },
      { id: "mono", ar: "أبيض وأسود", en: "Black & white" },
    ],
  },
  {
    key: "camtype",
    ar: "شكل الكاميرا",
    en: "Camera type",
    subs: CAMERAS.filter((s) => s.startsWith("cam-")),
    read: (t) => {
      if (/ptz|speed dome|pan.{0,3}tilt|(?:^|[^a-z])pt(?:[^a-z]|$)|متحركه|360/.test(t)) return ["ptz"];
      if (/fisheye|panoramic|180°|180 degree/.test(t)) return ["panoramic"];
      if (/bullet|بوليت|اسطواني|(?:^|[^a-z])hfw/.test(t)) return ["bullet"];
      if (/turret|eyeball|(?:^|[^a-z])hdw/.test(t)) return ["turret"];
      if (/dome|قبه|(?:^|[^a-z])hdbw/.test(t)) return ["dome"];
      return [];
    },
    values: [
      { id: "bullet", ar: "أسطوانية (Bullet)", en: "Bullet" },
      { id: "dome", ar: "قبة (Dome)", en: "Dome" },
      { id: "turret", ar: "برجية (Turret)", en: "Turret" },
      { id: "ptz", ar: "متحركة (PTZ)", en: "Pan & tilt (PTZ)" },
      { id: "panoramic", ar: "بانورامية", en: "Panoramic" },
    ],
  },
  {
    key: "feat",
    ar: "مزايا الكاميرا",
    en: "Camera features",
    subs: CAMERAS.filter((s) => s.startsWith("cam-") || s === "doorbell"),
    read: (t) => {
      const out: string[] = [];
      if (/audio|two.?way|(?:^|[^a-z])mic|صوت|مايك/.test(t)) out.push("audio");
      if (/full.?colou?r|colorvu|ملون|(?:^|[^a-z])led(?:[^a-z]|$)|dual light|hybrid light|smart light|(?:^|[^a-z])wiz/.test(t)) out.push("color");
      if (/wifi|wireless|لاسلكي|(?:^|[^a-z])4g(?:[^a-z]|$)/.test(t)) out.push("wifi");
      if (/(?:^|[^a-z])poe/.test(t)) out.push("poe");
      if (/solar|شمسي|battery|بطاريه/.test(t)) out.push("battery");
      return out;
    },
    values: [
      { id: "color", ar: "رؤية ليلية ملونة", en: "Colour night vision" },
      { id: "audio", ar: "صوت / مايك", en: "Audio / microphone" },
      { id: "wifi", ar: "واي فاي / 4G", en: "Wi-Fi / 4G" },
      { id: "poe", ar: "PoE", en: "PoE" },
      { id: "battery", ar: "بطارية / شمسية", en: "Battery / solar" },
    ],
  },
  {
    key: "place",
    ar: "مكان التركيب",
    en: "Placement",
    subs: CAMERAS.filter((s) => s.startsWith("cam-")),
    read: (t) => {
      if (/outdoor|(?:^|[^a-z])out(?:[^a-z]|$)|خارجي/.test(t)) return ["outdoor"];
      if (/indoor|(?:^|[^a-z])in$|داخلي/.test(t)) return ["indoor"];
      return [];
    },
    values: [
      { id: "indoor", ar: "داخلية", en: "Indoor" },
      { id: "outdoor", ar: "خارجية", en: "Outdoor" },
    ],
  },
  {
    key: "plug",
    ar: "نوع المنفذ",
    en: "Connector",
    subs: CONNECTED,
    read: (t) => {
      const out: string[] = [];
      if (/type\s?-?c|usb\s?-?c|(?:^|[^a-z])c to|تايب سي/.test(t)) out.push("usbc");
      if (/lightning|لايتننك/.test(t)) out.push("lightning");
      if (/micro\s?-?usb|مايكرو/.test(t)) out.push("micro");
      if (/hdmi/.test(t)) out.push("hdmi");
      if (/displayport|(?:^|[^a-z])dp(?:[^a-z]|$)/.test(t)) out.push("dp");
      if (/(?:^|[^a-z])vga/.test(t)) out.push("vga");
      if (/rj45|ethernet|cat\s?[5678]|lan/.test(t)) out.push("rj45");
      if (/magsafe|wireless|qi(?:[^a-z]|$)|لاسلكي/.test(t)) out.push("wireless");
      return out;
    },
    values: [
      { id: "usbc", ar: "USB-C", en: "USB-C" },
      { id: "lightning", ar: "Lightning", en: "Lightning" },
      { id: "micro", ar: "Micro USB", en: "Micro USB" },
      { id: "hdmi", ar: "HDMI", en: "HDMI" },
      { id: "dp", ar: "DisplayPort", en: "DisplayPort" },
      { id: "vga", ar: "VGA", en: "VGA" },
      { id: "rj45", ar: "شبكة RJ45", en: "Ethernet RJ45" },
      { id: "wireless", ar: "لاسلكي / MagSafe", en: "Wireless / MagSafe" },
    ],
  },
  {
    key: "len",
    ar: "الطول",
    en: "Length",
    subs: ["cable", "net-cable", "av", "fiber"],
    read: (t) => {
      const m = /(?:^|[^a-z0-9.])(\d{1,3}(?:\.\d{1,2})?)(m|cm)(?![a-z0-9])/.exec(t);
      if (!m) return [];
      const metres = m[2] === "cm" ? num(m[1]) / 100 : num(m[1]);
      return metres > 0 && metres <= 1000 ? [`${metres}m`] : [];
    },
    label: (id, l) => (l === "ar" ? `${parseFloat(id)} م` : `${parseFloat(id)} m`),
  },
];

export const SPEC_BY_KEY = new Map(SPEC_DEFS.map((d) => [d.key, d]));
const DEFS_BY_SUB = (() => {
  const out = new Map<string, SpecDef[]>();
  for (const d of SPEC_DEFS) for (const s of d.subs) out.set(s, [...(out.get(s) ?? []), d]);
  return out;
})();

const CACHE = new Map<string, Record<string, string[]>>();

/** The filter values a product's name gives it (cached per product). */
export function productSpecs(p: SiteProduct): Record<string, string[]> {
  const hit = CACHE.get(p.id);
  if (hit) return hit;
  const out: Record<string, string[]> = {};
  const defs = DEFS_BY_SUB.get(p.sub);
  if (defs) {
    const text = ` ${normText(`${p.nameEn} ${p.nameAr} ${p.model}`)} `;
    for (const d of defs) {
      const v = d.read(text, p);
      if (v.length) out[d.key] = v;
    }
  }
  CACHE.set(p.id, out);
  return out;
}

export function specValueLabel(def: SpecDef, id: string, locale: SiteLocale): string {
  const fixed = def.values?.find((v) => v.id === id);
  if (fixed) return locale === "ar" ? fixed.ar : fixed.en;
  return def.label ? def.label(id, locale) : id;
}

/** Values in display order: the fixed list's order, or by number. */
export function sortValues(def: SpecDef, ids: string[]): string[] {
  if (def.values) {
    const at = new Map(def.values.map((v, i) => [v.id, i]));
    return [...ids].sort((a, b) => (at.get(a) ?? 99) - (at.get(b) ?? 99));
  }
  return [...ids].sort((a, b) => valueOrder(a) - valueOrder(b) || a.localeCompare(b));
}
