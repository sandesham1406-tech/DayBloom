import { redirect } from "next/navigation";

export default function WeeklyRedirectPage() {
  redirect("/analytics?period=weekly");
}
