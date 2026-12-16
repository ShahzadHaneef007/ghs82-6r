import { redirect } from "next/navigation";
import { getCurrentUser } from "./check-admin";

export async function requireAdmin(): Promise<void> {
  const me = await getCurrentUser();
  if (!me) {
    redirect("/login");
  }
  if (me.role !== "ADMIN") {
    redirect("/dashboard");
  }
}
