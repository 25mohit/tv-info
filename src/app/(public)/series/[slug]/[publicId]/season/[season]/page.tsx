import { getAllSeasonParams } from "@/lib/data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return getAllSeasonParams();
}

export { default, generateMetadata } from "../../../season/[season]/page";
