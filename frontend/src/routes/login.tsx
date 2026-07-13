import { Github, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme";

export function LoginPage() {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden px-6">
      <ThemeToggle className="absolute right-4 top-4" />
      {/* ambient radar wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(34,211,238,0.14), transparent 65%)" }}
      />

      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="relative mb-5 flex h-14 w-14 items-center justify-center rounded-xl border border-signal/30 bg-signal/10">
            <Radar className="h-6 w-6 text-signal" />
            <span
              aria-hidden
              className="absolute inset-0 animate-radar rounded-xl"
              style={{
                background: "conic-gradient(from 0deg, transparent 300deg, var(--signal) 360deg)",
                mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 0)",
                WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 0)",
                opacity: 0.6,
              }}
            />
          </span>
          <div className="eyebrow">SRE // Console</div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">AI SRE</h1>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            Your always-available infrastructure engineer. It reads your clusters, finds what's
            failing, and shows the evidence.
          </p>
        </div>

        {/* Full-page navigation so the OAuth redirect flow works. */}
        <Button
          className="w-full"
          size="default"
          onClick={() => (window.location.href = "/auth/login")}
        >
          <Github className="h-4 w-4" /> Continue with GitHub
        </Button>

        <p className="mt-6 text-center font-mono text-xs text-dim">
          Read-only access · inspects, never mutates
        </p>
      </div>
    </div>
  );
}
