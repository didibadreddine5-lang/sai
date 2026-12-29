import React from "react";
import { ArrowRight, BookOpen, Code2, MonitorSmartphone, Settings, ShieldAlert, Sparkles } from "lucide-react";

interface GuideTemplate {
  id: string;
  category: string;
  title: string;
  description: string;
  goal: string;
  mode: "vision" | "chat";
  icon: React.ComponentType<{ className?: string }>;
}

const GUIDE_TEMPLATES: GuideTemplate[] = [
  {
    id: "instagram-fix",
    category: "Social apps",
    title: "Fix Instagram issues live",
    description:
      "Trouble signing in, posting reels, messaging, privacy, or account settings? Open Instagram and let SIA spot the issue and show where to click.",
    goal: "Inspect my Instagram screen right now: identify the open page, detect any error or setting blocking usage, and tell me step-by-step where to click in simple English.",
    mode: "vision",
    icon: MonitorSmartphone,
  },
  {
    id: "os-settings",
    category: "System & PC",
    title: "Windows or Mac settings",
    description:
      "Not sure where sound, network, language, or update settings are? Share your screen so SIA highlights the exact button to click.",
    goal: "Look at the settings window on my screen, spot what is misconfigured or missing, and guide me to the exact button I should click.",
    mode: "vision",
    icon: Settings,
  },
  {
    id: "error-doctor",
    category: "Errors & alerts",
    title: "Understand unexpected error messages",
    description:
      "Seeing a confusing popup or technical error? No need to copy or search it — show your screen to SIA to explain and fix it.",
    goal: "Read the error message on my screen, explain what it means in plain English, and give me the safest easy steps to fix it right away.",
    mode: "vision",
    icon: ShieldAlert,
  },
  {
    id: "code-help",
    category: "Code & web",
    title: "Review code and projects",
    description:
      "Share your code editor or browser and SIA will pinpoint bugs or layout issues and give you a ready-to-copy fix.",
    goal: "Inspect the code or interface on my screen, identify the root cause of any visible issue, and give me the exact fix.",
    mode: "vision",
    icon: Code2,
  },
  {
    id: "study-companion",
    category: "Continuous learning",
    title: "Daily personal tutor",
    description:
      "Learn a language or new skill all year long. SIA remembers your progress and preferred pace in long-term memory.",
    goal: "Be my personal tutor for daily learning. Ask what I want to master this month, then break it into an easy 10-minute daily step.",
    mode: "chat",
    icon: BookOpen,
  },
  {
    id: "idea-builder",
    category: "Ideas & projects",
    title: "Build your project step by step",
    description:
      "Turn any idea into a clear action plan and keep making progress in the same thread without losing context.",
    goal: "Help me develop my project step by step without rushing. First ask about my core idea so we can build a clear plan saved to memory.",
    mode: "chat",
    icon: Sparkles,
  },
];

interface GuidesViewProps {
  onLaunchGuide: (template: { mode: "vision" | "chat"; goal: string }) => void;
}

export function GuidesView({ onLaunchGuide }: GuidesViewProps) {
  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Guided visual assistants
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Pick a task to jump straight into screen inspection or chat with the right goal pre-filled.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {GUIDE_TEMPLATES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onLaunchGuide({ mode: item.mode, goal: item.goal })}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/30 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700 dark:hover:bg-slate-800/70"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{item.category}</span>
                    <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  <span>{item.mode === "vision" ? "Start screen check" : "Start chat"}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
