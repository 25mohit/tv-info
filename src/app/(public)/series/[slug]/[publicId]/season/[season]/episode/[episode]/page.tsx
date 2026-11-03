import { getAllEpisodeParams } from "@/lib/data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return getAllEpisodeParams();
}

export {
  default,
  generateMetadata,
} from "../../../../../season/[season]/episode/[episode]/page";
