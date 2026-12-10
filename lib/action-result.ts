import { redirect } from "next/navigation";
import { InputError } from "./input";

export type Result = { error: string } | null;

export async function run(handle: () => Promise<string>): Promise<Result> {
  let location: string;
  try {
    location = await handle();
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
  redirect(location);
}
