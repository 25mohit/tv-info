import { getAllSeriesParams } from "@/lib/data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return getAllSeriesParams();
}

export { default, generateMetadata } from "../page";
