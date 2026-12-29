export const DEFAULT_WAKE_GREETING = "Hi, how can I help you today?";
export const LOCAL_HELPER_URL = "http://127.0.0.1:47291/launch";
export const LOCAL_HELPER_HEALTH_URL = "http://127.0.0.1:47291/health";

export const WAKE_PHRASES = [
  "hey sia",
  "sia",
  "hey sian",
  "sian chat",
  "cyan chat",
  "sean chat",
  "سيان شات",
  "ساين شات",
  "سين شات",
  "سان شات",
  "سيانشات",
  "ساينشات",
  "يا سيان",
  "يا ساين",
  "يا سيا",
  "سيان",
  "سيا",
];

export type QuickActionKind = "open" | "close" | "uninstall" | "search" | "system";

export type SystemActionId =
  | "volume_up"
  | "volume_down"
  | "volume_mute"
  | "media_play_pause"
  | "media_next"
  | "media_prev"
  | "lock_screen"
  | "screenshot"
  | "task_manager"
  | "open_downloads"
  | "open_documents"
  | "open_desktop"
  | "open_uninstall_settings"
  | "empty_recycle_bin";

export interface QuickActionResult {
  id: string;
  action: QuickActionKind;
  label: string;
  reply: string;
  type: "url" | "tab" | "desktop_only";
  helperId?: string;
  browserId?: string;
  searchQuery?: string;
  searchEngine?: string;
  systemAction?: SystemActionId;
  url?: string;
  appScheme?: string;
  appSchemeLabel?: string;
  tab?: "chat" | "vision" | "memory" | "guides" | "desktop";
}

interface CommandPattern {
  id: string;
  helperId?: string;
  keywords: string[];
  label: string;
  shortName: string;
  reply: string;
  type: "url" | "tab" | "desktop_only";
  url?: string;
  appScheme?: string;
  appSchemeLabel?: string;
  tab?: "chat" | "vision" | "memory" | "guides" | "desktop";
  closable?: boolean;
  isBrowser?: boolean;
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "") // remove Arabic diacritics
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[.,،!؟?:"'()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SAFE_COMMANDS: CommandPattern[] = [
  {
    id: "instagram",
    helperId: "instagram",
    keywords: ["انستغرام", "انستقرام", "انستا", "انستجرام", "instagram", "insta"],
    label: "Open Instagram",
    shortName: "Instagram",
    reply: "Ready — opening Instagram for you now.",
    type: "url",
    url: "https://www.instagram.com",
  },
  {
    id: "discord",
    helperId: "discord",
    keywords: ["ديسكورد", "ديسكورت", "دسكورد", "ديسكرد", "discord"],
    label: "Open Discord (Web)",
    shortName: "Discord",
    reply: "Ready — prepared Discord to open.",
    type: "url",
    url: "https://discord.com/app",
    appScheme: "discord://",
    appSchemeLabel: "Open Discord app",
    closable: true,
  },
  {
    id: "youtube",
    helperId: "youtube",
    keywords: ["يوتيوب", "يوتوب", "youtube", "yt"],
    label: "Open YouTube",
    shortName: "YouTube",
    reply: "Ready — prepared YouTube to open.",
    type: "url",
    url: "https://www.youtube.com",
  },
  {
    id: "whatsapp",
    helperId: "whatsapp",
    keywords: ["واتساب", "وتساب", "واتس", "whatsapp"],
    label: "Open WhatsApp Web",
    shortName: "WhatsApp",
    reply: "Ready — prepared WhatsApp to open.",
    type: "url",
    url: "https://web.whatsapp.com",
    appScheme: "whatsapp://",
    appSchemeLabel: "Open WhatsApp app",
    closable: true,
  },
  {
    id: "telegram",
    helperId: "telegram",
    keywords: ["تيليجرام", "تليجرام", "تلغرام", "تيليغرام", "telegram"],
    label: "Open Telegram",
    shortName: "Telegram",
    reply: "Ready — prepared Telegram to open.",
    type: "url",
    url: "https://web.telegram.org",
    appScheme: "tg://",
    appSchemeLabel: "Open Telegram app",
    closable: true,
  },
  {
    id: "spotify",
    helperId: "spotify",
    keywords: ["سبوتيفاي", "سبوتفاي", "spotify"],
    label: "Open Spotify",
    shortName: "Spotify",
    reply: "Ready — prepared Spotify to open.",
    type: "url",
    url: "https://open.spotify.com",
    appScheme: "spotify://",
    appSchemeLabel: "Open Spotify app",
    closable: true,
  },
  {
    id: "google",
    helperId: "google",
    keywords: ["جوجل", "قوقل", "كوكل", "google"],
    label: "Open Google",
    shortName: "Google",
    reply: "Ready — prepared Google to open.",
    type: "url",
    url: "https://www.google.com",
  },
  {
    id: "facebook",
    helperId: "facebook",
    keywords: ["فيسبوك", "فيس بوك", "فايسبوك", "فيس", "facebook"],
    label: "Open Facebook",
    shortName: "Facebook",
    reply: "Ready — prepared Facebook to open.",
    type: "url",
    url: "https://www.facebook.com",
  },
  {
    id: "tiktok",
    helperId: "tiktok",
    keywords: ["تيك توك", "تيكتوك", "tiktok"],
    label: "Open TikTok",
    shortName: "TikTok",
    reply: "Ready — prepared TikTok to open.",
    type: "url",
    url: "https://www.tiktok.com",
  },
  {
    id: "gmail",
    helperId: "gmail",
    keywords: ["جيميل", "بريد", "ايميل", "gmail"],
    label: "Open Gmail",
    shortName: "Gmail",
    reply: "Ready — prepared Gmail to open.",
    type: "url",
    url: "https://mail.google.com",
  },
  {
    id: "x",
    helperId: "x",
    keywords: ["تويتر", "اكس", "twitter", "x.com"],
    label: "Open X (Twitter)",
    shortName: "X (Twitter)",
    reply: "Ready — prepared X to open.",
    type: "url",
    url: "https://x.com",
  },
  {
    id: "netflix",
    helperId: "netflix",
    keywords: ["نتفليكس", "نتفلكس", "netflix"],
    label: "Open Netflix",
    shortName: "Netflix",
    reply: "Ready — prepared Netflix to open.",
    type: "url",
    url: "https://www.netflix.com",
  },
  {
    id: "twitch",
    helperId: "twitch",
    keywords: ["تويتش", "توتش", "twitch"],
    label: "Open Twitch",
    shortName: "Twitch",
    reply: "Ready — prepared Twitch to open.",
    type: "url",
    url: "https://www.twitch.tv",
  },
  {
    id: "reddit",
    helperId: "reddit",
    keywords: ["ريديت", "رديت", "reddit"],
    label: "Open Reddit",
    shortName: "Reddit",
    reply: "Ready — prepared Reddit to open.",
    type: "url",
    url: "https://www.reddit.com",
  },
  {
    id: "github",
    helperId: "github",
    keywords: ["جيت هب", "جيتهب", "قيت هب", "github"],
    label: "Open GitHub",
    shortName: "GitHub",
    reply: "Ready — prepared GitHub to open.",
    type: "url",
    url: "https://github.com",
  },
  {
    id: "maps",
    helperId: "maps",
    keywords: ["خرائط جوجل", "خرائط", "جوجل مابس", "google maps", "maps"],
    label: "Open Google Maps",
    shortName: "Google Maps",
    reply: "Ready — opening Google Maps.",
    type: "url",
    url: "https://maps.google.com",
  },
  {
    id: "wikipedia",
    helperId: "wikipedia",
    keywords: ["ويكيبيديا", "ويكي", "wikipedia", "wiki"],
    label: "Open Wikipedia",
    shortName: "Wikipedia",
    reply: "Ready — opening Wikipedia.",
    type: "url",
    url: "https://en.wikipedia.org",
  },
  {
    id: "canva",
    helperId: "canva",
    keywords: ["كانفا", "canva"],
    label: "Open Canva",
    shortName: "Canva",
    reply: "Ready — prepared Canva to open.",
    type: "url",
    url: "https://www.canva.com",
  },
  {
    id: "steam",
    helperId: "steam",
    keywords: ["ستيم", "steam"],
    label: "Open Steam",
    shortName: "Steam",
    reply: "Ready — prepared Steam to open.",
    type: "url",
    url: "https://store.steampowered.com",
    appScheme: "steam://",
    appSchemeLabel: "Open Steam app",
    closable: true,
  },
  {
    id: "zoom",
    helperId: "zoom",
    keywords: ["زوم", "zoom"],
    label: "Open Zoom",
    shortName: "Zoom",
    reply: "Ready — prepared Zoom to open.",
    type: "url",
    url: "https://zoom.us",
    appScheme: "zoommtg://",
    appSchemeLabel: "Open Zoom app",
    closable: true,
  },
  // Desktop programs (opened & closed automatically via SIA PC Helper on Windows!)
  {
    id: "chrome",
    helperId: "chrome",
    keywords: ["كروم", "كوم", "قروم", "غروم", "كرون", "جوجل كروم", "chrome", "google chrome"],
    label: "Open Google Chrome (via PC Helper)",
    shortName: "Chrome",
    reply: "To open or close Chrome automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
    isBrowser: true,
  },
  {
    id: "firefox",
    helperId: "firefox",
    keywords: ["فايرفوكس", "فاير فوكس", "فوكس", "فايربوكس", "موزيلا", "موزيلا فايرفوكس", "firefox", "mozilla", "fox"],
    label: "Open Firefox (via PC Helper)",
    shortName: "Firefox",
    reply: "To open or close Firefox automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
    isBrowser: true,
  },
  {
    id: "edge",
    helperId: "edge",
    keywords: [
      "مايكروسوفت ايدج",
      "ميكروسوفت ايدج",
      "مايكروسوفت ايج",
      "ميكروسوفت ايج",
      "ايدج",
      "ادج",
      "ايج",
      "ايتج",
      "microsoft edge",
      "msedge",
      "ms edge",
      "edge",
      "مايكروسوفت",
      "ميكروسوفت",
    ],
    label: "Open Microsoft Edge (via PC Helper)",
    shortName: "Edge",
    reply: "To open or close Microsoft Edge automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
    isBrowser: true,
  },
  {
    id: "brave",
    helperId: "brave",
    keywords: ["بريف", "برايف", "brave", "brave browser"],
    label: "Open Brave (via PC Helper)",
    shortName: "Brave",
    reply: "To open or close Brave automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
    isBrowser: true,
  },
  {
    id: "opera",
    helperId: "opera",
    keywords: ["اوبيرا", "اوبرا", "اوبرا جي اكس", "opera", "opera gx"],
    label: "Open Opera (via PC Helper)",
    shortName: "Opera",
    reply: "To open or close Opera automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
    isBrowser: true,
  },
  {
    id: "vivaldi",
    helperId: "vivaldi",
    keywords: ["فيفالدي", "vivaldi"],
    label: "Open Vivaldi (via PC Helper)",
    shortName: "Vivaldi",
    reply: "To open or close Vivaldi automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
    isBrowser: true,
  },
  {
    id: "photoshop",
    helperId: "photoshop",
    keywords: ["فوتوشوب", "فوتو شوب", "فوتشوب", "ادوبي فوتوشوب", "photoshop", "adobe photoshop"],
    label: "Open Photoshop (via PC Helper)",
    shortName: "Photoshop",
    reply: "To open or close Photoshop automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "vscode",
    helperId: "vscode",
    keywords: ["vs code", "vscode", "في اس كود", "كود"],
    label: "Open VS Code (via PC Helper)",
    shortName: "VS Code",
    reply: "To open or close VS Code automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "notepad",
    helperId: "notepad",
    keywords: ["المفكره", "مفكره", "نوتباد", "notepad"],
    label: "Open Notepad (via PC Helper)",
    shortName: "Notepad",
    reply: "To open or close Notepad automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "calculator",
    helperId: "calculator",
    keywords: ["الحاسبه", "حاسبه", "اله حاسبه", "calculator", "calc"],
    label: "Open Calculator (via PC Helper)",
    shortName: "Calculator",
    reply: "To open or close Calculator automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "explorer",
    helperId: "explorer",
    keywords: ["الملفات", "مستكشف الملفات", "ملفاتي", "explorer"],
    label: "Open File Explorer (via PC Helper)",
    shortName: "File Explorer",
    reply: "To open or close File Explorer automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "obs",
    helperId: "obs",
    keywords: ["obs", "او بي اس"],
    label: "Open OBS Studio (via PC Helper)",
    shortName: "OBS",
    reply: "To open or close OBS automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "paint",
    helperId: "paint",
    keywords: ["الرسام", "رسام", "paint"],
    label: "Open Paint (via PC Helper)",
    shortName: "Paint",
    reply: "To open or close Paint automatically on your PC, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  {
    id: "settings",
    helperId: "settings",
    keywords: ["اعدادات الويندوز", "اعدادات النظام", "اعدادات الجهاز", "windows settings"],
    label: "Open Windows Settings (via PC Helper)",
    shortName: "Windows Settings",
    reply: "To open or close Windows Settings automatically, start the updated PC Helper.",
    type: "desktop_only",
    tab: "desktop",
    closable: true,
  },
  // In-app views
  {
    id: "screen_tab",
    keywords: ["الشاشه", "شاشتي", "مشاركه الشاشه", "فحص الشاشه", "screen", "screen share"],
    label: "Open Screen Inspection",
    shortName: "Screen Inspection",
    reply: "Opened Screen & Vision for you.",
    type: "tab",
    tab: "vision",
  },
  {
    id: "memory_tab",
    keywords: ["الذاكره", "التخصيص", "اعدادات التطبيق", "memory", "settings"],
    label: "Open Memory & Settings",
    shortName: "Memory & Settings",
    reply: "Opened Memory & Settings for you.",
    type: "tab",
    tab: "memory",
  },
];

const SYSTEM_COMMANDS: Array<{
  action: SystemActionId;
  label: string;
  reply: string;
  phrases: string[];
}> = [
  {
    action: "volume_mute",
    label: "Mute / unmute volume",
    reply: "Toggled mute on your PC.",
    phrases: ["اكتم الصوت", "كتم الصوت", "صامت", "اسكت الصوت", "mute", "unmute"],
  },
  {
    action: "volume_up",
    label: "Volume up",
    reply: "Turned your PC volume up.",
    phrases: ["ارفع الصوت", "علي الصوت", "زود الصوت", "رفع الصوت", "volume up", "louder"],
  },
  {
    action: "volume_down",
    label: "Volume down",
    reply: "Turned your PC volume down.",
    phrases: ["اخفض الصوت", "وطي الصوت", "نزل الصوت", "قلل الصوت", "خفض الصوت", "volume down", "quieter"],
  },
  {
    action: "media_play_pause",
    label: "Play / pause media",
    reply: "Toggled media playback.",
    phrases: ["اوقف الموسيقي", "اوقف الفيديو", "شغل الموسيقي", "ايقاف مؤقت", "كمل الفيديو", "play pause", "pause music"],
  },
  {
    action: "media_next",
    label: "Next track",
    reply: "Skipped to the next track.",
    phrases: ["الاغنيه التاليه", "المقطع التالي", "الفيديو التالي", "اللي بعده", "next track", "next song"],
  },
  {
    action: "media_prev",
    label: "Previous track",
    reply: "Went back to the previous track.",
    phrases: ["الاغنيه السابقه", "المقطع السابق", "الفيديو السابق", "previous track", "prev song"],
  },
  {
    action: "lock_screen",
    label: "Lock screen",
    reply: "Locked your PC screen.",
    phrases: ["اقفل الشاشه", "اغلق الشاشه", "قفل الشاشه", "قفل الكمبيوتر", "قفل الجهاز", "lock screen", "lock pc"],
  },
  {
    action: "screenshot",
    label: "Take screenshot",
    reply: "Opened the screenshot tool on your PC.",
    phrases: ["لقطه شاشه", "صور الشاشه", "خذ لقطه", "سكرين شوت", "take screenshot", "screenshot"],
  },
  {
    action: "task_manager",
    label: "Open Task Manager",
    reply: "Opened Task Manager.",
    phrases: ["مدير المهام", "تاسك مانجر", "task manager", "taskmgr"],
  },
  {
    action: "open_downloads",
    label: "Open Downloads folder",
    reply: "Opened your Downloads folder.",
    phrases: ["مجلد التنزيلات", "التنزيلات", "التحميلات", "downloads folder", "open downloads"],
  },
  {
    action: "open_documents",
    label: "Open Documents folder",
    reply: "Opened your Documents folder.",
    phrases: ["مجلد المستندات", "المستندات", "documents folder", "open documents"],
  },
  {
    action: "open_desktop",
    label: "Open Desktop folder",
    reply: "Opened your Desktop folder.",
    phrases: ["سطح المكتب", "مجلد سطح المكتب", "open desktop"],
  },
  {
    action: "open_uninstall_settings",
    label: "Open Installed Apps",
    reply: "Opened Installed Apps so you can safely uninstall any app.",
    phrases: ["اداره البرامج", "البرامج المثبته", "ازاله البرامج", "قائمه التطبيقات", "installed apps", "uninstall settings"],
  },
  {
    action: "empty_recycle_bin",
    label: "Empty Recycle Bin",
    reply: "Opened Recycle Bin confirmation.",
    phrases: ["سله المحذوفات", "سله المهملات", "فرغ السله", "نظف السله", "empty recycle bin"],
  },
];

const OPEN_VERBS = [
  "افتح",
  "افتحلي",
  "افتحي",
  "افتحلنا",
  "افتحه",
  "تفتح",
  "تفتحي",
  "تفتحلي",
  "نفتح",
  "حل",
  "حلي",
  "حللي",
  "شغل",
  "شغلي",
  "تشغل",
  "تشغلي",
  "ادخل",
  "ادخلني",
  "دخلني",
  "دير",
  "ديرلي",
  "جيب",
  "جيبلي",
  "اعطيني",
  "حط",
  "حطلي",
  "وريني",
  "وريلي",
  "بغيت",
  "ابغي",
  "عايز",
  "عاوز",
  "روح علي",
  "روح ل",
  "فتح",
  "open",
  "launch",
  "start",
  "run",
  "go to",
];

const CLOSE_VERBS = [
  "اغلق",
  "اغلقي",
  "اغلقلي",
  "اقفل",
  "اقفلي",
  "اقفللي",
  "سكر",
  "سكري",
  "سكرلي",
  "قفل",
  "اوقف",
  "اوقفي",
  "انه",
  "انهي",
  "اطفئ",
  "اطفي",
  "close",
  "quit",
  "exit",
  "kill",
  "shut down",
  "stop",
];

const UNINSTALL_VERBS = [
  "ازل",
  "ازيل",
  "ازيلي",
  "تزيل",
  "تزيلي",
  "احذف",
  "احذفي",
  "امسح",
  "امسحي",
  "شيل",
  "شيلي",
  "uninstall",
  "remove app",
  "delete app",
];

const SEARCH_VERBS = [
  "ابحث",
  "ابحثي",
  "ابحثلي",
  "دور",
  "دوري",
  "دورلي",
  "فتش",
  "بحث",
  "search",
  "find",
  "look up",
];

function containsKeyword(haystack: string, kwNorm: string): boolean {
  if (!kwNorm) return false;
  if (kwNorm.length <= 3) {
    const escaped = kwNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(haystack);
  }
  return haystack.includes(kwNorm);
}

function findCommandByText(normText: string): CommandPattern | null {
  for (const cmd of SAFE_COMMANDS) {
    if (cmd.keywords.some((kw) => containsKeyword(normText, normalizeText(kw)))) {
      return cmd;
    }
  }
  return null;
}

const BROWSER_NAME_REGEX_PART =
  "(?:جوجل\\s+كروم|مايكروسوفت\\s+ايدج|ميكروسوفت\\s+ايدج|مايكروسوفت\\s+إيدج|ميكروسوفت\\s+إيدج|مايكروسوفت\\s+ايج|ميكروسوفت\\s+إيج|فاير\\s+فوكس|موزيلا\\s+فايرفوكس|فايرفوكس|فايربوكس|فوكس|موزيلا|كروم|كوم|قروم|غروم|إيدج|ايدج|إيج|ايج|ادج|بريف|برايف|اوبيرا|أوبرا|اوبرا|فيفالدي|المتصفح|microsoft\\s+edge|google\\s+chrome|brave\\s+browser|opera\\s+gx|msedge|chrome|firefox|mozilla|fox|edge|brave|opera|vivaldi)";

function findBrowserByText(normText: string): CommandPattern | null {
  for (const cmd of SAFE_COMMANDS) {
    if (cmd.isBrowser && cmd.keywords.some((kw) => containsKeyword(normText, normalizeText(kw)))) {
      return cmd;
    }
  }
  return null;
}

function cleanSearchQuery(raw: string): string {
  return raw
    .replace(/^[\s,،:;.\-و]*(?:لي|عن|علي|على|في|عبر|بال|ب|for|about|on|in|using|with)\s+/i, "")
    .replace(new RegExp(`\\s+(?:في|على|علي|عبر|ب|using|with|on|in)\\s+${BROWSER_NAME_REGEX_PART}\\s*$`, "i"), "")
    .trim();
}

export function buildSearchDestination(
  queryText: string,
  preferredEngine?: string,
): { url: string; engine: string; label: string; isDirectSite: boolean } {
  const trimmed = queryText.trim();
  const norm = normalizeText(trimmed);

  // If the user literally asks to search for a famous site (e.g. "افتح كروم وابحث عن يوتيوب")
  const bareMatch = SAFE_COMMANDS.find(
    (cmd) =>
      cmd.type === "url" &&
      cmd.url &&
      cmd.keywords.some((kw) => {
        const k = normalizeText(kw);
        return norm === k || norm === `موقع ${k}` || norm === `تطبيق ${k}` || norm === `صفحه ${k}`;
      }),
  );
  if (bareMatch?.url && !preferredEngine) {
    return {
      url: bareMatch.url,
      engine: bareMatch.id,
      label: `Open ${bareMatch.shortName}`,
      isDirectSite: true,
    };
  }

  const eng = (preferredEngine || "google").toLowerCase();
  const encoded = encodeURIComponent(trimmed || "Google");
  if (eng === "youtube") {
    return {
      url: `https://www.youtube.com/results?search_query=${encoded}`,
      engine: "youtube",
      label: `Search YouTube: ${trimmed}`,
      isDirectSite: false,
    };
  }
  if (eng === "maps") {
    return {
      url: `https://www.google.com/maps/search/${encoded}`,
      engine: "maps",
      label: `Search Google Maps: ${trimmed}`,
      isDirectSite: false,
    };
  }
  if (eng === "wikipedia") {
    return {
      url: `https://en.wikipedia.org/w/index.php?search=${encoded}`,
      engine: "wikipedia",
      label: `Search Wikipedia: ${trimmed}`,
      isDirectSite: false,
    };
  }
  if (eng === "github") {
    return {
      url: `https://github.com/search?q=${encoded}`,
      engine: "github",
      label: `Search GitHub: ${trimmed}`,
      isDirectSite: false,
    };
  }
  if (eng === "tiktok") {
    return {
      url: `https://www.tiktok.com/search?q=${encoded}`,
      engine: "tiktok",
      label: `Search TikTok: ${trimmed}`,
      isDirectSite: false,
    };
  }
  return {
    url: `https://www.google.com/search?q=${encoded}`,
    engine: "google",
    label: `Search Google: ${trimmed}`,
    isDirectSite: false,
  };
}

function detectSearchEngineInClause(norm: string): { engine: string; stripped: string } | null {
  const specs: Array<{ engine: string; regex: RegExp }> = [
    { engine: "youtube", regex: /(?:^|\s)(?:في|علي|على|on|in)\s+(?:اليوتيوب|يوتيوب|يوتوب|youtube)(?:$|\s)/i },
    { engine: "maps", regex: /(?:^|\s)(?:في|علي|على|on|in)\s+(?:خرائط جوجل|الخرائط|google maps|maps)(?:$|\s)/i },
    { engine: "wikipedia", regex: /(?:^|\s)(?:في|علي|على|on|in)\s+(?:ويكيبيديا|ويكي|wikipedia|wiki)(?:$|\s)/i },
    { engine: "github", regex: /(?:^|\s)(?:في|علي|على|on|in)\s+(?:جيت هب|جيتهب|github)(?:$|\s)/i },
    { engine: "tiktok", regex: /(?:^|\s)(?:في|علي|على|on|in)\s+(?:تيك توك|تيكتوك|tiktok)(?:$|\s)/i },
    { engine: "google", regex: /(?:^|\s)(?:في|علي|على|on|in)\s+(?:جوجل|قوقل|كوكل|google)(?:$|\s)/i },
  ];
  for (const s of specs) {
    if (s.regex.test(norm)) {
      return { engine: s.engine, stripped: norm.replace(s.regex, " ").replace(/\s+/g, " ").trim() };
    }
  }
  return null;
}

export function matchQuickCommand(
  rawText: string,
  options?: { allowBareAppName?: boolean },
): QuickActionResult | null {
  const norm = normalizeText(rawText);
  if (!norm) return null;

  // 1) System power actions (volume, mute, lock screen, screenshot, folders, task manager, recycle bin)
  for (const sys of SYSTEM_COMMANDS) {
    if (sys.phrases.some((p) => norm.includes(normalizeText(p)))) {
      return {
        id: `sys_${sys.action}`,
        action: "system",
        systemAction: sys.action,
        helperId: sys.action,
        label: sys.label,
        reply: sys.reply,
        type: "desktop_only",
        tab: "desktop",
      };
    }
  }

  // 2) Compound Open + Search or direct Search (e.g. "افتح مايكروسوفت إيدج وابحث عن ...", "افتح فوكس ثم ابحث عن ...", "ابحث في إيدج عن ...")
  const searchPattern =
    /(?:^|\s)(?:و\s*|(?:ثم|وبعدها|وبعدين|بعدها|بعدين|then)\s+)?(?:ابحث|ابحثي|ابحثلي|دور|دوري|دورلي|فتش|search|look up|find)(?:\s+لي|\s+عني|\s+بدالي)?\s+(?:عن|علي|على|في|عبر|for|about|on)?\s*(.+)$/i;
  const searchMatch = norm.match(searchPattern);
  if (searchMatch && searchMatch[1]) {
    const rawOriginalMatch = rawText.trim().match(searchPattern);
    let tailOriginal = (rawOriginalMatch?.[1] ?? searchMatch[1]).trim();
    const prefixNorm = norm.slice(0, searchMatch.index ?? 0);

    // Priority 1: Browser named before the search verb ("افتح مايكروسوفت إيدج ثم ابحث عن ...")
    let browserCmd = findBrowserByText(prefixNorm);

    // Priority 2: Leading browser right after the search verb ("ابحث في إيدج عن ...", "ابحث عبر فوكس عن ...")
    const leadingBrowserRe = new RegExp(
      `^(?:في|علي|على|عبر|ب|in|on|using|with)?\\s*(${BROWSER_NAME_REGEX_PART})\\s+(?:عن|علي|على|for|about)\\s+(.+)$`,
      "i",
    );
    const leadingBrowserMatch = tailOriginal.match(leadingBrowserRe);
    if (leadingBrowserMatch && leadingBrowserMatch[1] && leadingBrowserMatch[2]) {
      const candidate = findBrowserByText(normalizeText(leadingBrowserMatch[1]));
      if (candidate) {
        if (!browserCmd) browserCmd = candidate;
        tailOriginal = leadingBrowserMatch[2].trim();
      }
    }

    // Priority 3: Trailing browser phrase ("ابحث عن ... في إيدج", "ابحث عن ... عبر فايرفوكس")
    const trailingBrowserRe = new RegExp(
      `\\s+(?:في|علي|على|عبر|ب|using|with|on|in)\\s+(${BROWSER_NAME_REGEX_PART})\\s*$`,
      "i",
    );
    const trailingBrowserMatch = tailOriginal.match(trailingBrowserRe);
    if (trailingBrowserMatch && trailingBrowserMatch[1]) {
      const candidate = findBrowserByText(normalizeText(trailingBrowserMatch[1]));
      if (candidate) {
        if (!browserCmd) browserCmd = candidate;
        tailOriginal = tailOriginal.replace(trailingBrowserRe, "").trim();
      }
    }

    // Check if the query itself names a search engine ("في يوتيوب ..."), or the prefix did ("افتح يوتيوب وابحث عن ...")
    let engine: string | undefined;
    let cleanedQuery = cleanSearchQuery(tailOriginal);
    const tailNorm = normalizeText(tailOriginal);

    // Case A: "ابحث في يوتيوب عن قرآن كريم"
    const inEngineLeading = tailNorm.match(
      /^(?:في\s+|علي\s+|على\s+)?(اليوتيوب|يوتيوب|يوتوب|جوجل|قوقل|ويكيبيديا|خرائط جوجل|جيت هب|تيك توك|youtube|google|wikipedia|maps|github|tiktok)\s+(?:عن|علي|على|for|about)?\s*(.+)$/i,
    );
    if (inEngineLeading && inEngineLeading[2]) {
      const engWord = inEngineLeading[1];
      if (/يوت|youtube/.test(engWord)) engine = "youtube";
      else if (/ويكي|wiki/.test(engWord)) engine = "wikipedia";
      else if (/خرائط|maps/.test(engWord)) engine = "maps";
      else if (/جيت|github/.test(engWord)) engine = "github";
      else if (/تيك|tiktok/.test(engWord)) engine = "tiktok";
      else engine = "google";
      const origWithoutEngine = tailOriginal.replace(
        /^(?:في\s+|علي\s+|على\s+)?\S+(?:\s+\S+)?\s+(?:عن|علي|على|for|about)\s+/i,
        "",
      );
      cleanedQuery = cleanSearchQuery(
        origWithoutEngine !== tailOriginal ? origWithoutEngine : inEngineLeading[2],
      );
    } else {
      // Case B: "ابحث عن قرآن كريم في يوتيوب"
      const engineInTail = detectSearchEngineInClause(tailNorm);
      if (engineInTail) {
        engine = engineInTail.engine;
        cleanedQuery = cleanSearchQuery(
          tailOriginal.replace(
            /\s+(?:في|علي|على|on|in)\s+(?:اليوتيوب|يوتيوب|يوتوب|خرائط جوجل|الخرائط|ويكيبيديا|ويكي|جيت هب|جيتهب|تيك توك|تيكتوك|جوجل|قوقل|كوكل|youtube|google maps|maps|wikipedia|wiki|github|tiktok|google)\s*$/i,
            "",
          ),
        );
      } else {
        // Case C: "افتح يوتيوب وابحث عن قرآن كريم"
        if (containsKeyword(prefixNorm, "يوتيوب") || containsKeyword(prefixNorm, "youtube")) {
          engine = "youtube";
        } else if (containsKeyword(prefixNorm, "ويكيبيديا") || containsKeyword(prefixNorm, "wikipedia")) {
          engine = "wikipedia";
        } else if (containsKeyword(prefixNorm, "خرائط") || containsKeyword(prefixNorm, "maps")) {
          engine = "maps";
        } else if (containsKeyword(prefixNorm, "جيت هب") || containsKeyword(prefixNorm, "github")) {
          engine = "github";
        } else if (containsKeyword(prefixNorm, "تيك توك") || containsKeyword(prefixNorm, "tiktok")) {
          engine = "tiktok";
        }
      }
    }

    if (cleanedQuery.length >= 1) {
      const dest = buildSearchDestination(cleanedQuery, engine);
      const browserLabel = browserCmd ? ` in ${browserCmd.shortName}` : "";
      return {
        id: `search_${dest.engine}_${browserCmd?.id ?? "default"}`,
        action: "search",
        helperId: browserCmd?.helperId ?? "default",
        browserId: browserCmd?.helperId ?? "default",
        searchQuery: cleanedQuery,
        searchEngine: dest.engine,
        label: browserCmd ? `${dest.label}${browserLabel}` : dest.label,
        reply: dest.isDirectSite
          ? `Opening ${browserCmd ? browserCmd.shortName + " on " : ""}${dest.label.replace(/^Open\s*/, "")} now.`
          : `Searching for "${cleanedQuery}"${browserLabel} now.`,
        type: "url",
        url: dest.url,
      };
    }
  }

  // 3) Uninstall / Remove app ("uninstall chrome")
  const hasUninstallVerb = UNINSTALL_VERBS.some((v) => containsKeyword(norm, normalizeText(v)));
  const mentionsAppWord = /(?:تطبيق|برنامج|برامج|ابلكيشن|ابليكيشن|app|program|software)/i.test(norm);
  if (hasUninstallVerb) {
    const cmd = findCommandByText(norm);
    if (cmd || mentionsAppWord) {
      const targetName = cmd?.shortName ?? "the app";
      return {
        id: `uninstall_${cmd?.id ?? "apps"}`,
        action: "uninstall",
        helperId: cmd?.helperId ?? "apps",
        label: cmd ? `Uninstall ${targetName} (safely)` : "Open Installed Apps",
        reply: cmd
          ? `For safety, I'll open Windows Installed Apps so you can confirm removing ${targetName}.`
          : "For safety, I'll open Windows Installed Apps so you can remove any app in one click.",
        type: "desktop_only",
        tab: "desktop",
      };
    }
  }

  // 4) Close / Kill app ("close chrome")
  const hasCloseVerb = CLOSE_VERBS.some((v) => containsKeyword(norm, normalizeText(v)));
  if (hasCloseVerb) {
    const cmd = findCommandByText(norm);
    if (cmd && cmd.helperId && cmd.type !== "tab") {
      return {
        id: `close_${cmd.id}`,
        action: "close",
        helperId: cmd.helperId,
        label: `Close ${cmd.shortName}`,
        reply: `Requested to close ${cmd.shortName}.`,
        type: "desktop_only",
        tab: "desktop",
      };
    }
  }

  // 5) Standard Open app/site command
  const hasOpenVerb = OPEN_VERBS.some((verb) => norm.includes(verb));
  if (!hasOpenVerb && !options?.allowBareAppName) return null;

  const hasSearchVerbOnly = SEARCH_VERBS.some((v) => containsKeyword(norm, normalizeText(v)));
  if (hasSearchVerbOnly && !hasOpenVerb) return null;

  const cmd = findCommandByText(norm);
  if (cmd) {
    return {
      id: cmd.id,
      action: "open",
      helperId: cmd.helperId,
      label: cmd.label,
      reply: cmd.reply,
      type: cmd.type,
      url: cmd.url,
      appScheme: cmd.appScheme,
      appSchemeLabel: cmd.appSchemeLabel,
      tab: cmd.tab,
    };
  }
  return null;
}

export function getShortAppName(cmd: Pick<QuickActionResult, "label">): string {
  return cmd.label
    .replace(/^(?:Open|Close|Uninstall|فتح|إغلاق|إزالة)\s*/i, "")
    .replace(/\s*\(via PC Helper\)\s*/i, "")
    .replace(/\s*\(safely\)\s*/i, "")
    .replace(/\s*\(Web\)\s*/i, "")
    .replace(/\s*\(عبر مساعد الحاسوب\)\s*/, "")
    .replace(/\s*\(بأمان\)\s*/, "")
    .replace(/\s*\(ويب\)\s*/, "")
    .trim();
}

export interface LocalHelperHealth {
  ok: boolean;
  version: number;
  capabilities: string[];
}

export async function checkLocalHelperHealth(): Promise<LocalHelperHealth> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1100);
  try {
    const res = await fetch(LOCAL_HELPER_HEALTH_URL, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, version: 0, capabilities: [] };
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      version?: number;
      capabilities?: string[];
    } | null;
    if (!data?.ok) return { ok: false, version: 0, capabilities: [] };
    return {
      ok: true,
      version: typeof data.version === "number" ? data.version : 1,
      capabilities: Array.isArray(data.capabilities) ? data.capabilities : ["open"],
    };
  } catch {
    return { ok: false, version: 0, capabilities: [] };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkLocalHelperStatus(): Promise<boolean> {
  const health = await checkLocalHelperHealth();
  return health.ok;
}

export interface HelperLaunchResult {
  ok: boolean;
  status:
    | "desktop"
    | "web"
    | "closed"
    | "uninstall_opened"
    | "system_done"
    | "missing"
    | "offline"
    | "needs_update"
    | "error"
    | "forbidden";
  latencyMs: number;
  appId?: string;
  errorMessage?: string;
}

export interface HelperActionPayload {
  appId?: string;
  action?: QuickActionKind;
  url?: string;
  browser?: string;
  query?: string;
  systemAction?: SystemActionId;
}

export async function executeLocalHelperAction(
  payload: HelperActionPayload,
): Promise<HelperLaunchResult> {
  const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  const elapsed = () =>
    Math.max(
      1,
      Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt),
    );

  const action: QuickActionKind = payload.action ?? "open";
  if (action === "open" && !payload.appId) {
    return { ok: false, status: "missing", latencyMs: 0 };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(LOCAL_HELPER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        appId: payload.appId ?? "",
        action,
        url: payload.url ?? "",
        browser: payload.browser ?? "",
        query: payload.query ?? "",
        systemAction: payload.systemAction ?? "",
      }),
      signal: controller.signal,
    });
    const latencyMs = elapsed();
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      launched?: string;
      appId?: string;
      error?: string;
    } | null;

    if (res.ok && data?.ok) {
      const launched = data.launched ?? "";
      // Detect an older v1 helper that ignored action="close" and opened the app instead
      if (action !== "open" && (launched === "desktop" || launched === "web")) {
        if (action === "close") {
          return { ok: false, status: "needs_update", latencyMs, appId: data.appId ?? payload.appId };
        }
      }
      if (launched === "closed") {
        return { ok: true, status: "closed", latencyMs, appId: data.appId ?? payload.appId };
      }
      if (launched === "uninstall_opened") {
        return { ok: true, status: "uninstall_opened", latencyMs, appId: data.appId ?? payload.appId };
      }
      if (launched === "system_done") {
        return { ok: true, status: "system_done", latencyMs, appId: data.appId ?? payload.appId };
      }
      return {
        ok: true,
        status: launched === "web" ? "web" : "desktop",
        latencyMs,
        appId: data.appId ?? payload.appId,
      };
    }
    if (res.status === 404) {
      return { ok: false, status: "missing", latencyMs, appId: payload.appId };
    }
    if (res.status === 403) {
      return {
        ok: false,
        status: "forbidden",
        latencyMs,
        appId: payload.appId,
        errorMessage: data?.error || "Origin not allowed by local helper — re-download v3.",
      };
    }
    if (res.status >= 400) {
      return {
        ok: false,
        status: "error",
        latencyMs,
        appId: payload.appId,
        errorMessage: data?.error || `HTTP ${res.status}`,
      };
    }
    return { ok: false, status: "offline", latencyMs, appId: payload.appId };
  } catch {
    return { ok: false, status: "offline", latencyMs: elapsed(), appId: payload.appId };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function launchViaLocalHelperDetailed(
  helperId?: string,
): Promise<HelperLaunchResult> {
  return executeLocalHelperAction({ appId: helperId, action: "open" });
}

export async function launchViaLocalHelper(helperId?: string): Promise<boolean> {
  const res = await launchViaLocalHelperDetailed(helperId);
  return res.ok;
}

export function buildWindowsCompanionScript(appUrl: string): string {
  const safeUrl =
    appUrl.startsWith("https://") || appUrl.startsWith("http://")
      ? appUrl.replace(/\/$/, "")
      : "http://localhost:3000";

  const originList = new Set<string>([
    safeUrl,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);
  if (safeUrl.includes("://ais-dev-")) {
    originList.add(safeUrl.replace("://ais-dev-", "://ais-pre-"));
  } else if (safeUrl.includes("://ais-pre-")) {
    originList.add(safeUrl.replace("://ais-pre-", "://ais-dev-"));
  }
  const allowedOriginsPy = Array.from(originList)
    .map((u) => `    ${JSON.stringify(u)},`)
    .join("\n");

  return `"""
SIA PC Assistant v4 (Local PC Bridge by SAI technologie)
Fixes in v4:
- Single self-contained launcher (start_sia_pc.bat) that stops any old instance on port 47291 automatically
- Built-in self-test page at http://127.0.0.1:47291/ to verify Chrome, Edge, Firefox, and YouTube in one click
- Fixes import sys, runs even without PyAudio or microphone, and supports all major browsers
- Supports preview and share origins with detailed request logging
"""

import ctypes
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import speech_recognition as sr
    HAS_SR = True
except Exception:
    sr = None
    HAS_SR = False

try:
    import pyttsx3
    tts_engine = pyttsx3.init()
    tts_engine.setProperty("rate", 172)
    for voice in tts_engine.getVoices():
        label = f"{voice.id} {voice.name} {getattr(voice, 'languages', '')}".lower()
        if "en-us" in label or "en_us" in label or "english" in label or "zira" in label or "david" in label:
            tts_engine.setProperty("voice", voice.id)
            break
except Exception:
    tts_engine = None

SIA_APP_URL = ${JSON.stringify(safeUrl)}
SIA_VOICE_URL = f"{SIA_APP_URL}/?voice=1"
WAKE_GREETING = ${JSON.stringify(DEFAULT_WAKE_GREETING)}
HELPER_PORT = 47291
HELPER_VERSION = 4

ALLOWED_ORIGINS = {
${allowedOriginsPy}
}

WAKE_WORDS = (
    "hey sia", "sia", "hey sian", "sian chat", "cyan chat", "sean chat",
    "سيان شات", "ساين شات", "سين شات", "سان شات", "سيانشات", "ساينشات",
    "يا سيان", "يا ساين", "يا سيا", "سيان", "سيا",
)

CANCEL_WORDS = ("cancel", "stop", "nothing", "الغاء", "لا شيء", "خلاص", "توقف")

WEB_APPS = {
    "instagram": "https://www.instagram.com",
    "discord": "https://discord.com/app",
    "youtube": "https://www.youtube.com",
    "whatsapp": "https://web.whatsapp.com",
    "telegram": "https://web.telegram.org",
    "spotify": "https://open.spotify.com",
    "google": "https://www.google.com",
    "facebook": "https://www.facebook.com",
    "tiktok": "https://www.tiktok.com",
    "gmail": "https://mail.google.com",
    "x": "https://x.com",
    "netflix": "https://www.netflix.com",
    "twitch": "https://www.twitch.tv",
    "reddit": "https://www.reddit.com",
    "github": "https://github.com",
    "maps": "https://maps.google.com",
    "wikipedia": "https://en.wikipedia.org",
    "canva": "https://www.canva.com",
    "steam": "https://store.steampowered.com",
    "zoom": "https://zoom.us",
    "sia": SIA_APP_URL,
}

DESKTOP_APPS = {
    "photoshop": [
        *[[p] for p in sorted(glob.glob(r"C:\\Program Files\\Adobe\\Adobe Photoshop*\\Photoshop.exe"), reverse=True)],
        *[[p] for p in sorted(glob.glob(r"C:\\Program Files (x86)\\Adobe\\Adobe Photoshop*\\Photoshop.exe"), reverse=True)],
        ["photoshop"],
    ],
    "chrome": [
        ["chrome"],
        ["google-chrome"],
        [r"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"],
        [r"C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"],
        [os.path.expandvars(r"%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe")],
    ],
    "firefox": [
        ["firefox"],
        [r"C:\\Program Files\\Mozilla Firefox\\firefox.exe"],
        [r"C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe"],
        [os.path.expandvars(r"%LOCALAPPDATA%\\Mozilla Firefox\\firefox.exe")],
    ],
    "edge": [
        ["msedge"],
        [r"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"],
        [r"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"],
        [os.path.expandvars(r"%LOCALAPPDATA%\\Microsoft\\Edge\\Application\\msedge.exe")],
    ],
    "brave": [
        ["brave"],
        [r"C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"],
        [r"C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"],
        [os.path.expandvars(r"%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe")],
    ],
    "opera": [
        [os.path.expandvars(r"%LOCALAPPDATA%\\Programs\\Opera GX\\launcher.exe")],
        [os.path.expandvars(r"%LOCALAPPDATA%\\Programs\\Opera\\opera.exe")],
        [os.path.expandvars(r"%LOCALAPPDATA%\\Programs\\Opera\\launcher.exe")],
        [r"C:\\Program Files\\Opera\\launcher.exe"],
        ["opera"],
    ],
    "vivaldi": [
        [os.path.expandvars(r"%LOCALAPPDATA%\\Vivaldi\\Application\\vivaldi.exe")],
        [r"C:\\Program Files\\Vivaldi\\Application\\vivaldi.exe"],
        ["vivaldi"],
    ],
    "discord": [
        [os.path.expandvars(r"%LOCALAPPDATA%\\Discord\\Update.exe"), "--processStart", "Discord.exe"],
        ["discord"],
    ],
    "spotify": [[os.path.expandvars(r"%APPDATA%\\Spotify\\Spotify.exe")], ["spotify"]],
    "telegram": [[os.path.expandvars(r"%APPDATA%\\Telegram Desktop\\Telegram.exe")], ["telegram"]],
    "steam": [[r"C:\\Program Files (x86)\\Steam\\steam.exe"], ["steam"]],
    "zoom": [[os.path.expandvars(r"%APPDATA%\\Zoom\\bin\\Zoom.exe")], ["zoom"]],
    "obs": [[r"C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe"], ["obs64"]],
    "vscode": [["code"], [os.path.expandvars(r"%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe")]],
    "notepad": [["notepad.exe"]],
    "calculator": [["calc.exe"]],
    "explorer": [["explorer.exe"]],
    "paint": [["mspaint.exe"]],
}

SUPPORTED_BROWSERS = ("chrome", "firefox", "edge", "brave", "opera", "vivaldi")

BROWSER_EXES = {
    "chrome": "chrome.exe",
    "firefox": "firefox.exe",
    "edge": "msedge.exe",
    "brave": "brave.exe",
    "opera": "opera.exe",
    "vivaldi": "vivaldi.exe",
}

# Safe allow-list of desktop process names that may be closed
PROCESS_NAMES = {
    "chrome": ["chrome.exe"],
    "firefox": ["firefox.exe"],
    "edge": ["msedge.exe"],
    "brave": ["brave.exe"],
    "opera": ["opera.exe"],
    "vivaldi": ["vivaldi.exe"],
    "discord": ["Discord.exe"],
    "photoshop": ["Photoshop.exe"],
    "vscode": ["Code.exe"],
    "notepad": ["notepad.exe"],
    "calculator": ["CalculatorApp.exe", "calc.exe"],
    "spotify": ["Spotify.exe"],
    "telegram": ["Telegram.exe"],
    "whatsapp": ["WhatsApp.exe"],
    "steam": ["steam.exe"],
    "zoom": ["Zoom.exe"],
    "obs": ["obs64.exe"],
    "paint": ["mspaint.exe"],
    "settings": ["SystemSettings.exe"],
}

APP_LABELS = {
    "chrome": "Chrome", "firefox": "Firefox", "edge": "Edge",
    "brave": "Brave", "opera": "Opera", "vivaldi": "Vivaldi", "discord": "Discord",
    "instagram": "Instagram", "youtube": "YouTube", "whatsapp": "WhatsApp", "telegram": "Telegram",
    "spotify": "Spotify", "google": "Google", "facebook": "Facebook", "tiktok": "TikTok",
    "gmail": "Gmail", "x": "X", "netflix": "Netflix", "twitch": "Twitch",
    "reddit": "Reddit", "github": "GitHub", "maps": "Google Maps", "wikipedia": "Wikipedia",
    "canva": "Canva", "steam": "Steam", "zoom": "Zoom", "obs": "OBS", "vscode": "VS Code",
    "notepad": "Notepad", "calculator": "Calculator", "explorer": "File Explorer", "paint": "Paint",
    "settings": "Windows Settings", "photoshop": "Photoshop",
}

KEYWORDS_TO_ID = {
    "انستغرام": "instagram", "انستقرام": "instagram", "انستا": "instagram", "instagram": "instagram",
    "ديسكورد": "discord", "دسكورد": "discord", "discord": "discord",
    "يوتيوب": "youtube", "يوتوب": "youtube", "youtube": "youtube",
    "واتساب": "whatsapp", "واتس": "whatsapp", "whatsapp": "whatsapp",
    "تيليجرام": "telegram", "تليجرام": "telegram", "telegram": "telegram",
    "سبوتيفاي": "spotify", "spotify": "spotify",
    "جوجل": "google", "قوقل": "google", "google": "google",
    "فيسبوك": "facebook", "فيس بوك": "facebook", "facebook": "facebook",
    "تيك توك": "tiktok", "تيكتوك": "tiktok", "tiktok": "tiktok",
    "جيميل": "gmail", "بريد": "gmail", "gmail": "gmail",
    "تويتر": "x", "twitter": "x",
    "نتفليكس": "netflix", "netflix": "netflix",
    "تويتش": "twitch", "twitch": "twitch",
    "ريديت": "reddit", "reddit": "reddit",
    "جيت هب": "github", "github": "github",
    "خرائط جوجل": "maps", "خرائط": "maps", "maps": "maps",
    "ويكيبيديا": "wikipedia", "wikipedia": "wikipedia",
    "كانفا": "canva", "canva": "canva",
    "ستيم": "steam", "steam": "steam",
    "زوم": "zoom", "zoom": "zoom",
    "فوتوشوب": "photoshop", "فوتو شوب": "photoshop", "photoshop": "photoshop",
    "مايكروسوفت ايدج": "edge", "ميكروسوفت ايدج": "edge", "microsoft edge": "edge", "msedge": "edge",
    "ايدج": "edge", "ايج": "edge", "ادج": "edge", "edge": "edge",
    "فايرفوكس": "firefox", "فاير فوكس": "firefox", "فوكس": "firefox", "موزيلا": "firefox", "firefox": "firefox", "fox": "firefox",
    "بريف": "brave", "برايف": "brave", "brave": "brave",
    "اوبيرا": "opera", "اوبرا": "opera", "opera": "opera",
    "فيفالدي": "vivaldi", "vivaldi": "vivaldi",
    "كروم": "chrome", "كوم": "chrome", "قروم": "chrome", "chrome": "chrome",
    "vs code": "vscode", "vscode": "vscode", "في اس كود": "vscode",
    "المفكره": "notepad", "مفكره": "notepad", "notepad": "notepad",
    "الحاسبه": "calculator", "حاسبه": "calculator", "calculator": "calculator", "calc": "calculator",
    "الملفات": "explorer", "explorer": "explorer",
    "obs": "obs", "او بي اس": "obs",
    "الرسام": "paint", "paint": "paint",
    "اعدادات الويندوز": "settings", "اعدادات النظام": "settings",
}


def normalize_ar(text: str) -> str:
    t = text.lower()
    t = re.sub(r"[\\u064B-\\u065F\\u0670]", "", t)
    t = re.sub(r"[أإآٱ]", "ا", t)
    t = t.replace("ة", "ه").replace("ى", "ي")
    t = re.sub(r"[.,،!؟?:\\"'()\\[\\]{}]", " ", t)
    return re.sub(r"\\s+", " ", t).strip()


def speak(text: str) -> None:
    print(f"[SIA]: {text}")
    if tts_engine is not None:
        try:
            tts_engine.say(text)
            tts_engine.runAndWait()
        except Exception:
            pass


def is_safe_http_url(url: str) -> bool:
    return isinstance(url, str) and (url.startswith("https://") or url.startswith("http://")) and len(url) <= 1000


def launch_safe_executable(command_variants: list[list[str]], extra_args: list[str] | None = None) -> bool:
    for variant in command_variants:
        exe = shutil.which(variant[0]) or variant[0]
        if not os.path.isabs(exe) or os.path.exists(exe):
            try:
                args = [exe, *variant[1:], *(extra_args or [])]
                subprocess.Popen(args, shell=False)
                return True
            except Exception:
                continue
    return False


def find_app_via_registry(exe_name: str) -> str | None:
    if sys.platform != "win32":
        return None
    try:
        import winreg
        for root in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
            try:
                with winreg.OpenKey(root, rf"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\{exe_name}") as key:
                    val, _ = winreg.QueryValueEx(key, None)
                    if val and os.path.exists(val):
                        return val
            except OSError:
                continue
    except Exception:
        return None
    return None


APP_REGISTRY_EXES = {
    **BROWSER_EXES,
    "photoshop": "Photoshop.exe",
    "vscode": "Code.exe",
    "telegram": "Telegram.exe",
    "spotify": "Spotify.exe",
    "steam": "steam.exe",
    "discord": "Discord.exe",
    "zoom": "Zoom.exe",
    "obs": "obs64.exe",
}


def open_url_in_browser(url: str, browser_id: str = "") -> str:
    if not is_safe_http_url(url):
        return "missing"
    b = browser_id.strip().lower()
    if b in SUPPORTED_BROWSERS and b in DESKTOP_APPS:
        variants = list(DESKTOP_APPS[b])
        reg_exe = find_app_via_registry(BROWSER_EXES[b]) if b in BROWSER_EXES else None
        if reg_exe:
            variants.insert(0, [reg_exe])
        if launch_safe_executable(variants, [url]):
            return "desktop"
    try:
        webbrowser.open(url)
        return "web"
    except Exception:
        return "missing"


def launch_by_id_detailed(app_id: str) -> str:
    clean = str(app_id or "").strip().lower()
    if clean == "settings":
        try:
            os.startfile("ms-settings:")
            return "desktop"
        except Exception:
            return "missing"

    if clean in DESKTOP_APPS:
        variants = list(DESKTOP_APPS[clean])
        reg_name = APP_REGISTRY_EXES.get(clean)
        if reg_name:
            reg_exe = find_app_via_registry(reg_name)
            if reg_exe:
                variants.insert(0, [reg_exe])
        if launch_safe_executable(variants):
            return "desktop"

    if clean in WEB_APPS:
        try:
            webbrowser.open(WEB_APPS[clean])
            return "web"
        except Exception:
            return "missing"

    return "missing"


def close_by_id(app_id: str) -> str:
    clean = str(app_id or "").strip().lower()
    targets = PROCESS_NAMES.get(clean)
    if not targets:
        return "missing"
    closed_any = False
    for proc_name in targets:
        try:
            res = subprocess.run(
                ["taskkill", "/IM", proc_name, "/T", "/F"],
                shell=False,
                capture_output=True,
                text=True,
                timeout=6,
            )
            if res.returncode == 0:
                closed_any = True
        except Exception:
            continue
    return "closed" if closed_any else "missing"


def uninstall_by_id(app_id: str) -> str:
    # Opens Windows Installed Apps Settings safely so the user can confirm uninstalling
    try:
        os.startfile("ms-settings:appsfeatures")
        return "uninstall_opened"
    except Exception:
        try:
            subprocess.Popen(["control.exe", "appwiz.cpl"], shell=False)
            return "uninstall_opened"
        except Exception:
            return "missing"


def _send_vk(vk_code: int, times: int = 1) -> bool:
    try:
        user32 = ctypes.windll.user32
        for _ in range(times):
            user32.keybd_event(vk_code, 0, 0, 0)
            user32.keybd_event(vk_code, 0, 2, 0)
            time.sleep(0.03)
        return True
    except Exception:
        return False


def run_system_action(sys_action: str) -> str:
    act = str(sys_action or "").strip().lower()
    home = os.path.expanduser("~")
    if act == "volume_up":
        return "system_done" if _send_vk(0xAF, 5) else "missing"
    if act == "volume_down":
        return "system_done" if _send_vk(0xAE, 5) else "missing"
    if act == "volume_mute":
        return "system_done" if _send_vk(0xAD, 1) else "missing"
    if act == "media_play_pause":
        return "system_done" if _send_vk(0xB3, 1) else "missing"
    if act == "media_next":
        return "system_done" if _send_vk(0xB0, 1) else "missing"
    if act == "media_prev":
        return "system_done" if _send_vk(0xB1, 1) else "missing"
    if act == "lock_screen":
        try:
            ctypes.windll.user32.LockWorkStation()
            return "system_done"
        except Exception:
            return "missing"
    if act == "screenshot":
        try:
            os.startfile("ms-screenclip:")
            return "system_done"
        except Exception:
            return "missing"
    if act == "task_manager":
        try:
            subprocess.Popen(["taskmgr.exe"], shell=False)
            return "system_done"
        except Exception:
            return "missing"
    if act == "open_downloads":
        try:
            subprocess.Popen(["explorer.exe", os.path.join(home, "Downloads")], shell=False)
            return "system_done"
        except Exception:
            return "missing"
    if act == "open_documents":
        try:
            subprocess.Popen(["explorer.exe", os.path.join(home, "Documents")], shell=False)
            return "system_done"
        except Exception:
            return "missing"
    if act == "open_desktop":
        try:
            subprocess.Popen(["explorer.exe", os.path.join(home, "Desktop")], shell=False)
            return "system_done"
        except Exception:
            return "missing"
    if act == "open_uninstall_settings":
        return uninstall_by_id("apps")
    if act == "empty_recycle_bin":
        try:
            # Show Recycle Bin confirmation dialog in a background thread
            def _empty():
                try:
                    ctypes.windll.shell32.SHEmptyRecycleBinW(None, None, 0)
                except Exception:
                    pass
            threading.Thread(target=_empty, daemon=True).start()
            return "system_done"
        except Exception:
            return "missing"
    return "missing"


def find_app_id(text: str) -> str | None:
    norm = normalize_ar(text)
    for kw, app_id in KEYWORDS_TO_ID.items():
        kw_norm = normalize_ar(kw)
        if len(kw_norm) <= 3:
            if re.search(rf"(?:^|\\s){re.escape(kw_norm)}(?:$|\\s)", norm):
                return app_id
        elif kw_norm in norm:
            return app_id
    return None


def execute_command(text: str, allow_bare: bool = False) -> bool:
    norm = normalize_ar(text)

    # 1) Compound open + search commands
    m_search = re.search(r"(?:^|\\s)(?:و\\s*|(?:ثم|وبعدها|وبعدين|بعدها|then)\\s+)?(?:ابحث|ابحثي|دور|فتش|search)(?:\\s+لي|\\s+بدالي)?\\s+(?:عن|علي|على|في|عبر|for)?\\s*(.+)$", norm)
    if m_search:
        prefix = norm[:m_search.start()]
        q = m_search.group(1).strip()
        if q:
            def detect_browser(txt: str) -> str:
                if any(k in txt for k in ("مايكروسوفت ايدج", "ميكروسوفت ايدج", "microsoft edge", "msedge", "ايدج", "ايج", "ادج", "edge")):
                    return "edge"
                if any(k in txt for k in ("فايرفوكس", "فاير فوكس", "فوكس", "موزيلا", "firefox", "fox")):
                    return "firefox"
                if any(k in txt for k in ("بريف", "برايف", "brave")):
                    return "brave"
                if any(k in txt for k in ("اوبيرا", "اوبرا", "opera")):
                    return "opera"
                if any(k in txt for k in ("فيفالدي", "vivaldi")):
                    return "vivaldi"
                if any(k in txt for k in ("كروم", "كوم", "قروم", "chrome")):
                    return "chrome"
                return ""

            browser = detect_browser(prefix) or ""
            m_lead_b = re.match(r"^(?:في|علي|على|عبر)?\\s*(مايكروسوفت ايدج|ميكروسوفت ايدج|فاير فوكس|فايرفوكس|فوكس|ايدج|ايج|ادج|بريف|اوبرا|اوبيرا|فيفالدي|كروم|كوم|microsoft edge|firefox|fox|edge|brave|opera|vivaldi|chrome)\\s+(?:عن|علي|على)\\s+(.+)$", q)
            if m_lead_b:
                if not browser:
                    browser = detect_browser(m_lead_b.group(1))
                q = m_lead_b.group(2).strip()
            if not browser:
                browser = detect_browser(q)

            if q in ("يوتيوب", "يوتوب", "youtube"):
                url = "https://www.youtube.com"
            else:
                url = "https://www.google.com/search?q=" + urllib.parse.quote(q)
            res = open_url_in_browser(url, browser)
            b_name = APP_LABELS.get(browser, "")
            if browser and res == "desktop" and b_name:
                speak(f"Opening {b_name} and searching for {q}.")
            else:
                speak(f"Searching for {q}.")
            return True

    # 2) Safe uninstall settings shortcut
    if any(w in norm for w in ("ازل", "ازيل", "احذف", "uninstall", "remove")):
        uninstall_by_id("apps")
        speak("Opened Installed Apps so you can safely uninstall the app.")
        return True

    # 3) Close running apps
    if any(w in norm for w in ("اغلق", "اقفل", "سكر", "اوقف", "close", "quit", "kill")):
        if "الشاشه" in norm or "الكمبيوتر" in norm or "screen" in norm:
            run_system_action("lock_screen")
            speak("Screen locked.")
            return True
        app_id = find_app_id(norm)
        if app_id:
            status = close_by_id(app_id)
            name = APP_LABELS.get(app_id, app_id)
            if status == "closed":
                speak(f"Closed {name}.")
            else:
                speak(f"{name} is not currently running.")
            return True

    # 4) Volume & system commands
    if "اكتم" in norm or "صامت" in norm or "mute" in norm:
        run_system_action("volume_mute")
        speak("Toggled mute.")
        return True
    if "ارفع الصوت" in norm or "علي الصوت" in norm or "volume up" in norm:
        run_system_action("volume_up")
        speak("Turned volume up.")
        return True
    if "اخفض الصوت" in norm or "وطي الصوت" in norm or "volume down" in norm:
        run_system_action("volume_down")
        speak("Turned volume down.")
        return True
    if "لقطه شاشه" in norm or "سكرين شوت" in norm or "screenshot" in norm:
        run_system_action("screenshot")
        return True

    # 5) Standard open commands
    has_verb = any(w in norm for w in ("افتح", "افتحلي", "شغل", "شغلي", "ادخل", "وريني", "open", "launch", "start"))
    if not has_verb and not allow_bare:
        return False

    app_id = find_app_id(norm)
    if not app_id:
        return False

    if launch_by_id_detailed(app_id) != "missing":
        name = APP_LABELS.get(app_id, app_id)
        speak(f"Opened {name}.")
        return True
    return False


def do_local_self_test_html() -> bytes:
    html = f"""<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8"/>
<title>SIA PC Assistant v{HELPER_VERSION}</title>
<style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#111114;color:#f4f4f5;margin:0;padding:32px;display:flex;justify-content:center}}
.card{{max-width:540px;width:100%;background:#1b1b20;border:1px solid #2e2e36;border-radius:18px;padding:24px}}
h1{{margin:0 0 8px;font-size:20px}}
p{{color:#a1a1aa;font-size:14px;line-height:1.6}}
.row{{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}}
button,a{{background:#7c3aed;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-size:13px;font-weight:600;cursor:pointer;text-decoration:none}}
button.sec,a.sec{{background:#27272f;border:1px solid #3f3f4a}}
#out{{margin-top:16px;padding:12px;border-radius:12px;background:#121216;font-size:13px;color:#86efac;min-height:20px}}
</style>
</head>
<body>
<div class="card">
  <h1>SIA PC Assistant is running (v{HELPER_VERSION})</h1>
  <p>Port: <b>127.0.0.1:{HELPER_PORT}</b> — Microphone: <b>{"Ready" if HAS_SR else "Not installed (app bridge works fully)"}</b></p>
  <p>Click any button below to test launching apps on your PC:</p>
  <div class="row">
    <button onclick="run({{action:'open',appId:'chrome'}})">Open Chrome</button>
    <button onclick="run({{action:'open',appId:'edge'}})">Open Edge</button>
    <button onclick="run({{action:'open',appId:'firefox'}})">Open Firefox</button>
    <button onclick="run({{action:'search',browser:'edge',url:'https://www.youtube.com'}})">Edge → YouTube</button>
    <button class="sec" onclick="run({{action:'open',appId:'notepad'}})">Open Notepad</button>
    <button class="sec" onclick="run({{action:'close',appId:'notepad'}})">Close Notepad</button>
  </div>
  <div class="row">
    <a href="{SIA_APP_URL}" target="_blank" rel="noopener">Open SIA in a new tab</a>
  </div>
  <div id="out">Ready to test...</div>
</div>
<script>
async function run(body){{
  const out=document.getElementById('out');
  out.textContent='Running...';
  try{{
    const r=await fetch('/launch',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify(body)}});
    const d=await r.json();
    out.textContent=JSON.stringify(d);
  }}catch(e){{out.textContent=String(e);}}
}}
</script>
</body></html>"""
    return html.encode("utf-8")


class LocalBridgeHandler(BaseHTTPRequestHandler):
    def _set_cors(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        elif self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send_json(self, status_code: int, payload: dict) -> None:
        self.send_response(status_code)
        self._set_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._set_cors()
        self.end_headers()

    def do_GET(self) -> None:
        if self.path == "/" or self.path == "/index.html":
            body = do_local_self_test_html()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path != "/health":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return
        self._send_json(200, {
            "ok": True,
            "service": "sia-pc-helper",
            "version": HELPER_VERSION,
            "voiceReady": HAS_SR,
            "capabilities": ["open", "close", "uninstall", "search", "system"],
        })

    def do_POST(self) -> None:
        if self.path != "/launch":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        origin = self.headers.get("Origin", "")
        local_origins = (f"http://127.0.0.1:{HELPER_PORT}", f"http://localhost:{HELPER_PORT}")
        if origin and origin not in ALLOWED_ORIGINS and origin not in local_origins:
            print(f"[SIA Bridge 403]: Origin not allowed: {origin}")
            self._send_json(403, {"ok": False, "error": f"Origin not allowed: {origin}"})
            return

        try:
            t0 = time.perf_counter()
            length = min(int(self.headers.get("Content-Length", "0")), 4096)
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            action = str(body.get("action", "open")).strip().lower()
            app_id = str(body.get("appId", "")).strip().lower()
            url = str(body.get("url", "")).strip()
            browser = str(body.get("browser", "")).strip().lower()
            query = str(body.get("query", "")).strip()
            sys_action = str(body.get("systemAction", "")).strip().lower()

            if action == "close":
                result = close_by_id(app_id)
            elif action == "uninstall":
                result = uninstall_by_id(app_id)
            elif action == "search":
                if not url and query:
                    url = "https://www.google.com/search?q=" + urllib.parse.quote(query)
                result = open_url_in_browser(url, browser)
            elif action == "system":
                result = run_system_action(sys_action or app_id)
            else:
                result = launch_by_id_detailed(app_id)

            ok = result != "missing"
            ms = max(1, int((time.perf_counter() - t0) * 1000))
            print(f"[SIA Bridge]: action={action} appId={app_id} browser={browser} -> {result} ({ms}ms)")
            self._send_json(200 if ok else 404, {
                "ok": ok,
                "action": action,
                "appId": app_id,
                "launched": result,
                "version": HELPER_VERSION,
                "ms": ms,
            })
        except Exception as err:
            print(f"[SIA Bridge ERROR]: {err}")
            self._send_json(400, {"ok": False, "error": str(err)})

    def log_message(self, format: str, *args) -> None:
        return


def start_local_bridge() -> bool:
    try:
        server = ThreadingHTTPServer(("127.0.0.1", HELPER_PORT), LocalBridgeHandler)
        print(f"[SIA Bridge v{HELPER_VERSION}]: Ready on http://127.0.0.1:{HELPER_PORT}")
        server.serve_forever()
        return True
    except Exception as err:
        print(f"[SIA Bridge Warning]: {err}")
        return False


def extract_after_wake(text: str) -> tuple[bool, str]:
    norm = normalize_ar(text)
    for wake in WAKE_WORDS:
        wake_norm = normalize_ar(wake)
        idx = norm.find(wake_norm)
        if idx >= 0:
            trailing = norm[idx + len(wake_norm):].strip()
            return True, trailing
    return False, ""


def handle_follow_up(command_text: str) -> None:
    cleaned = command_text.strip()
    if not cleaned:
        return
    norm = normalize_ar(cleaned)

    if any(normalize_ar(word) in norm for word in CANCEL_WORDS):
        speak("Okay, I'm here whenever you need me.")
        return

    if execute_command(cleaned, allow_bare=True):
        return

    speak("Opening SIA live voice chat.")
    webbrowser.open(SIA_VOICE_URL)


def run_voice_listener() -> None:
    if not HAS_SR:
        print("[Notice]: Microphone libraries (SpeechRecognition/pyaudio) are not installed — the app bridge works fully!")
        return
    try:
        recognizer = sr.Recognizer()
        mic = sr.Microphone()
        speak("SIA PC Assistant v4 is ready. Say Hey SIA anytime.")
        with mic as source:
            recognizer.adjust_for_ambient_noise(source, duration=0.8)
    except Exception as err:
        print(f"[Microphone Notice]: {err} — the local PC bridge still works normally!")
        return

    while True:
        try:
            with mic as source:
                audio = recognizer.listen(source, timeout=None, phrase_time_limit=6)
            spoken = recognizer.recognize_google(audio, language="en-US").strip()
            print(f"[Heard]: {spoken}")

            woke, trailing = extract_after_wake(spoken)
            if not woke:
                continue

            if trailing:
                handle_follow_up(trailing)
                time.sleep(0.6)
                continue

            speak(WAKE_GREETING)
            time.sleep(0.35)

            try:
                with mic as source:
                    follow_audio = recognizer.listen(source, timeout=8, phrase_time_limit=8)
                follow_text = recognizer.recognize_google(follow_audio, language="en-US").strip()
                print(f"[Command]: {follow_text}")
                handle_follow_up(follow_text)
            except sr.WaitTimeoutError:
                print("[No command heard, returning to standby]")
            except sr.UnknownValueError:
                speak("I didn't catch that. Say Hey SIA whenever you're ready.")

            time.sleep(0.5)
        except sr.UnknownValueError:
            continue
        except sr.RequestError as err:
            print(f"[Network Notice]: {err}")
            time.sleep(2)
        except KeyboardInterrupt:
            break
        except Exception as err:
            print(f"[Notice]: {err}")
            time.sleep(1)


def main() -> None:
    print(f"=== SIA PC Assistant v{HELPER_VERSION} (SAI technologie) ===")
    threading.Thread(target=run_voice_listener, daemon=True).start()
    try:
        start_local_bridge()
    except KeyboardInterrupt:
        print("\\nSIA PC Assistant stopped.")


if __name__ == "__main__":
    main()
`;
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function buildWindowsLauncherBat(appUrl?: string): string {
  const targetUrl =
    appUrl && (appUrl.startsWith("https://") || appUrl.startsWith("http://"))
      ? appUrl
      : typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000";

  const pyScript = buildWindowsCompanionScript(targetUrl);
  const b64 = encodeUtf8ToBase64(pyScript);
  // Split into safe ASCII lines so cmd.exe never hits line length limits
  const lines = b64.match(/.{1,120}/g) ?? [b64];
  const b64WriterLines = lines
    .map((line, idx) => `>> "%~dp0.sia_py.b64" ${idx === 0 ? "" : ""}echo ${line}`)
    .join("\r\n");

  return `@echo off
chcp 65001 >nul
title SIA Auto Assistant v4
cd /d "%~dp0"

echo [*] Stopping any old SIA helper on port 47291...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 47291 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo [*] Writing fresh sia_pc_assistant.py (v4)...
if exist "%~dp0.sia_py.b64" del /q "%~dp0.sia_py.b64" >nul 2>&1
${b64WriterLines}
powershell -NoProfile -Command "[IO.File]::WriteAllBytes('sia_pc_assistant.py',[Convert]::FromBase64String(([IO.File]::ReadAllLines('.sia_py.b64') | ForEach-Object { $_.Trim() }) -join ''))"
if exist "%~dp0.sia_py.b64" del /q "%~dp0.sia_py.b64" >nul 2>&1

if not exist "%~dp0sia_pc_assistant.py" (
  echo [!] Failed to extract sia_pc_assistant.py. Try running as normal user in Downloads or Desktop.
  pause
  exit /b 1
)

set "PY_CMD=python"
where python >nul 2>&1
if errorlevel 1 (
  where py >nul 2>&1
  if errorlevel 1 (
    echo [!] Python 3 is not installed yet.
    echo Download it from: https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
    pause
    exit /b 1
  )
  set "PY_CMD=py -3"
)

%PY_CMD% -c "import speech_recognition, pyttsx3, pyaudio" >nul 2>&1
if errorlevel 1 (
  echo [*] Installing optional voice libraries (bridge works even if pyaudio skips)...
  %PY_CMD% -m pip install --quiet SpeechRecognition pyttsx3
  %PY_CMD% -m pip install --quiet pyaudio >nul 2>&1
)

set "STARTUP_CMD=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\SIA_Assistant.cmd"
set "SETUP_FLAG=%~dp0.sia_startup_asked"
if not exist "%SETUP_FLAG%" (
  echo.
  set /p "AUTOSTART=Start SIA automatically with Windows? (Y/N): "
  if /I "%AUTOSTART%"=="Y" (
    > "%STARTUP_CMD%" echo @echo off
    >> "%STARTUP_CMD%" echo start "SIA Assistant" /min %PY_CMD% "%~dp0sia_pc_assistant.py"
    echo [OK] SIA will now start automatically when Windows boots.
  )
  > "%SETUP_FLAG%" echo done
)

echo.
echo [OK] SIA Auto Assistant v4 is starting!
echo Test page: http://127.0.0.1:47291/
echo Keep this window open while using SIA.
echo.
%PY_CMD% "%~dp0sia_pc_assistant.py"
pause
`;
}
