import { redirect } from "next/navigation";

export default function MonthlyRedirectPage() {
  redirect("/analytics?period=monthly");
}
