import type { Metadata } from "next";
import { Suspense } from "react";
import { Group } from "@/components/Group";

// WhatsApp önizlemesinde bu başlık görünür; arama motorları buluşmaları listelemez.
export const metadata: Metadata = {
  title: "Nerede buluşalım? Sen nereden geliyorsun?",
  description: "Geldiğin semti ekle, herkesin yolunu en adil paylaştıran yeri birlikte seçelim.",
  robots: { index: false, follow: false },
};

async function Load({ params }: Pick<PageProps<"/b/[id]">, "params">) {
  return <Group id={(await params).id} />;
}

export default function MeetingPage({ params }: PageProps<"/b/[id]">) {
  return (
    <Suspense fallback={<main />}>
      <Load params={params} />
    </Suspense>
  );
}
