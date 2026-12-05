import { Construction } from "lucide-react";

import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { Card } from "@/components/ui/card";

export function ComingSoonPage({ title, description }: { title: string; description: string }) {
  return (
    <PageFrame>
      <PageHeader title={title} description={description} />

      <Card className="flex min-h-[360px] items-center justify-center p-8 text-center">
        <div className="max-w-sm">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-muted">
            <Construction className="size-6" />
          </div>
          <h2 className="mt-5 text-lg font-semibold">Disponible próximamente</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Estamos preparando esta sección para que puedas administrarla desde Flow.
          </p>
        </div>
      </Card>
    </PageFrame>
  );
}
