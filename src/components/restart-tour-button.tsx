"use client";

import { useRouter } from "next/navigation";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { startTour } from "@/lib/tour-state";

export function RestartTourButton() {
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        startTour();
        router.push("/home");
      }}
    >
      <Compass className="size-4" />
      Revoir la visite guidée
    </Button>
  );
}
