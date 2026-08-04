import { getAllSeasonParams } from "@/lib/data";

export { default, generateMetadata } from "../../../season/[season]/page";

export async function generateStaticParams() {
  return getAllSeasonParams();
}
