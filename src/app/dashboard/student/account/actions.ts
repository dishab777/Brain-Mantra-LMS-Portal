"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  student_name: z.string().trim().min(1).max(120), guardian_name: z.string().trim().max(120),
  phone: z.string().trim().max(30).regex(/^[+\d\s().-]*$/), age_grade: z.string().trim().max(80),
  country: z.string().trim().max(100), region: z.string().trim().max(100), city: z.string().trim().max(100),
});

export type ProfileFormState = { message: string; success: boolean };

export async function saveProfile(_previous: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { user } = await requireUser(["student"]);
  const data = schema.safeParse(Object.fromEntries(["student_name", "guardian_name", "phone", "age_grade", "country", "region", "city"].map((key) => [key, formData.get(key) ?? ""])));
  if (!data.success) return { success: false, message: "Please check your name and contact details." };
  const supabase = await createClient();
  // Require the database to return the owned row before reporting success.
  // An empty result is not evidence that a profile was persisted.
  try {
    const { data: saved, error } = await supabase.from("student_profiles")
      .upsert({ student_id: user.id, ...data.data })
      .select("student_id")
      .maybeSingle();
    if (error || saved?.student_id !== user.id) {
      return { success: false, message: "Your profile could not be saved. Please try again." };
    }
  } catch {
    return { success: false, message: "Your profile could not be saved. Check your connection and try again." };
  }
  revalidatePath("/dashboard/student/account"); revalidatePath("/dashboard/student");
  return { success: true, message: "Your profile has been saved." };
}
