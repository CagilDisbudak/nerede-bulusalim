import type { Metadata } from "next";
import { Shared } from "@/components/Shared";

// WhatsApp önizlemesinde bu başlık görünür.
export const metadata: Metadata = {
  title: "Burada buluşalım mı?",
  description: "Herkesin yolunu en adil paylaştıran semt, yol süreleri ve yakındaki mekânlarla.",
  robots: { index: false, follow: false },
};

export default function SharedPage() {
  return <Shared />;
}
