import { getAllPersonParams } from "@/lib/data";

export { default, generateMetadata } from "../page";

export async function generateStaticParams() {
  return getAllPersonParams();
}
