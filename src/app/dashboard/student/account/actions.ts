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
  const { error } = await supabase.from("student_profiles").upsert({ student_id: user.id, ...data.data });
  if (error) return { success: false, message: "Your profile could not be saved. Please try again." };
  revalidatePath("/dashboard/student/account"); revalidatePath("/dashboard/student");
  return { success: true, message: "Your profile has been saved." };
}
