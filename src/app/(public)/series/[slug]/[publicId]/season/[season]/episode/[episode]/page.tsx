import { getAllEpisodeParams } from "@/lib/data";

export {
  default,
  generateMetadata,
} from "../../../../../season/[season]/episode/[episode]/page";

export async function generateStaticParams() {
  return getAllEpisodeParams();
}
