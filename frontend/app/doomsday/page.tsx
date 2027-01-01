import { redirect } from "next/navigation";

export default function DoomsdayRedirectPage() {
  redirect("/clock");
}
