import type { Metadata } from "next";
import LineageView from "@/components/LineageView";

export const metadata: Metadata = {
  title: "致谢与谱系 · Lineage — Lektio",
  description:
    "Acknowledgements, guides, LingQ, and second-language acquisition research behind Lektio.",
};

export default function LineagePage() {
  return <LineageView />;
}
