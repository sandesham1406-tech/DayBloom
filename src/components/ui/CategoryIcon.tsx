import React from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  Coffee,
  Footprints,
  GraduationCap,
  Heart,
  HeartHandshake,
  Moon,
  NotebookPen,
  Sparkles,
  Stethoscope,
  Sunrise,
  type LucideProps,
} from "lucide-react";

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  Sunrise,
  Footprints,
  Sparkles,
  Coffee,
  GraduationCap,
  Stethoscope,
  Heart,
  HeartHandshake,
  BookOpen,
  NotebookPen,
  Brain,
  Moon,
  CheckCircle2,
};

export const AVAILABLE_ICON_NAMES = Object.keys(ICON_MAP);

export function CategoryIcon({
  name,
  className = "w-4 h-4",
}: {
  name: string;
  className?: string;
}) {
  const IconComponent = ICON_MAP[name] ?? Sparkles;
  return <IconComponent className={className} />;
}
