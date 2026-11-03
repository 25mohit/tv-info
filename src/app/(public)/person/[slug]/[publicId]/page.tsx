import { getAllPersonParams } from "@/lib/data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return getAllPersonParams();
}

export { default, generateMetadata } from "../page";
