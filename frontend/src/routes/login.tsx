import { Github } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function LoginPage() {
  return (
    <div className="flex h-full items-center justify-center">
      <Card className="w-[380px]">
        <CardContent className="flex flex-col items-center gap-6 py-10">
          <div className="text-center">
            <h1 className="text-xl font-semibold">AI SRE</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your always-available infrastructure engineer.
            </p>
          </div>
          {/* Full-page navigation so the OAuth redirect flow works. */}
          <Button className="w-full" onClick={() => (window.location.href = "/auth/login")}>
            <Github className="h-4 w-4" /> Sign in with GitHub
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
