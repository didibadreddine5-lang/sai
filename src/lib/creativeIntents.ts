export type CreativeIntent = "game" | "image" | null;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

const GAME_PATTERNS: RegExp[] = [
  /(?:^|\s)(?:اصنع|اعمل|سوي|سو|صمم|برمج|انشئ|ابني|أبني|اكتب|طور|هات|اعطيني|عطيني)\s+(?:لي\s+)?(?:لعبه|لعب|ميني جيم|جيم)\b/,
  /(?:^|\s)(?:لعبه|لعبة)\s+(?:خفيفه|بسيطه|صغيره|ثعبان|سناك|تيك تاك تو|اكس او|xo|x\s*o|قفز|ديناصور|كره|مضرب|بونج|تيتريس|فلوبي|فلابي|ذاكره|الوان|سباق|تصويب|فضاء|طائره|متاهه|ارقام|تخمين|حجر ورقه مقص|سريع)/,
  /(?:^|\s)(?:make|create|build|code|generate|design)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:[a-z0-9-]+\s+){0,3}game\b/,
];

const IMAGE_PATTERNS: RegExp[] = [
  /(?:^|\s)(?:ارسم|رسم|ولد|ولّد|تولد|اصنع|اعمل|سوي|سو|صمم|انشئ|ابني|هات|وريني|اعطيني|عطيني|اريد|عايز|بغيت)\s+(?:لي\s+)?(?:صوره|رسمه|رسم|شكل|ايقونه|لوحه|بوستر)\b/,
  /(?:^|\s)(?:ارسم|رسم)\s+(?:لي\s+)?(?!(?:خريطه طريق|خطه))\S+/,
  /(?:^|\s)(?:صوره|رسمه)\s+(?:لـ|ل)?\s*\S+/,
  /(?:^|\s)(?:generate|create|draw|make|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+)?(?:simple\s+|cute\s+)?(?:image|picture|photo|drawing|illustration|icon|sketch)\b/,
  /^(?:draw|sketch|illustrate)\s+\S+/,
];

const NEGATIVE_IMAGE_PREFIX = /(?:اقرا|اقرأ|حلل|افحص|اشرح|فهم|ما هذا|وش|شنو|ايش)\s+(?:في\s+)?(?:هذه\s+|هذي\s+)?(?:الصوره|صوره)/;

export function detectCreativeIntent(rawText: string): CreativeIntent {
  const norm = normalizeText(rawText);
  if (!norm || norm.length > 260) return null;

  // Avoid mistaking "اشرح هذه الصورة" / "افحص الصورة" for image generation
  if (NEGATIVE_IMAGE_PREFIX.test(norm)) {
    return null;
  }

  for (const re of GAME_PATTERNS) {
    if (re.test(norm)) return "game";
  }

  for (const re of IMAGE_PATTERNS) {
    if (re.test(norm)) return "image";
  }

  return null;
}

export function cleanImagePrompt(rawText: string): string {
  return rawText
    .replace(
      /^\s*(?:من فضلك\s+|لو سمحت\s+|ممكن\s+|يا\s*sia\s+|سيا\s+)?(?:ارسم|ولّد|ولد|اصنع|اعمل|سوّي|سوي|صمم|أنشئ|انشئ|هات|ورّيني|وريني|أعطني|اعطيني|عطيني|أريد|اريد|عايز|بغيت)\s+(?:لي\s+)?(?:صورة|صوره|رسمة|رسمه|رسم|شكل|لوحة|لوحه)?\s*(?:بسيطة|بسيطه|جميلة|جميله|مضحكة|مضحكه)?\s*(?:لـ|عن|من)?\s*/i,
      "",
    )
    .replace(/^\s*(?:generate|create|draw|make|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+)?(?:simple\s+|cute\s+)?(?:image|picture|drawing|illustration)?\s*(?:of)?\s*/i, "")
    .trim() || rawText.trim();
}
