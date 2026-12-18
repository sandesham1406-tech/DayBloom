import { getIsoWeekday, isSundayDateKey } from "./sunday";

export const MORNING_SWEET_QUOTES: string[] = [
  "Good morning, Bhondhuu! 🩷 You are stronger, smarter, and more capable than you know. Have a bright, peaceful day ahead — Dhaa is cheering for you!",
  "Rise and shine, Bhondhuu 🌸 One small step at a time turns today into something wonderful. Proud of you always! — Dhaa",
  "Good morning, my favorite person 🩷 Breathe, smile, and take today gently. You've got everything it takes to shine today!",
  "Morning Bhondhuu! ☀️ Remember: progress isn't about perfection, it's about showing up for yourself with kindness. Love, Dhaa",
  "Wake up and bloom, Bhondhuu 🌷 Today is a fresh page for your goals, your classes, and your dreams. Sending you the warmest hug!",
  "Good morning! 💙🩷 No matter how busy today feels, take it block by block — Dhaa believes in you completely.",
  "Hello sunshine! ✨ May your morning walk clear your mind and your whole day feel calm, focused, and happy. — Dhaa",
  "Good morning, Bhondhuu 🩷 Even on tough study days, remember how far you've already come. Keep going, superstar!",
  "A gentle morning reminder from Dhaa: drink water, smile, and trust your pace today 🌸 You do amazing things every single day.",
  "Good morning, Bhondhuu! 💫 Focus on one good block at a time — your consistency is your superpower!",
  "Morning love! 🩷 Wishing you steady focus in class, calm energy in postings, and a joyful evening ahead.",
  "Good morning! 🌼 Be proud of the effort you put into your future every single day. Always rooting for you — Dhaa",
];

/**
 * Picks a consistent sweet morning quote for a given Monday-Saturday dateKey.
 * Returns null on Sunday (rest day has no morning nudge).
 */
export function getMorningQuoteForDate(dateKey: string): string | null {
  if (isSundayDateKey(dateKey)) return null;
  const dayNum = Number(dateKey.replace(/-/g, "")) || getIsoWeekday(dateKey);
  return MORNING_SWEET_QUOTES[dayNum % MORNING_SWEET_QUOTES.length];
}
